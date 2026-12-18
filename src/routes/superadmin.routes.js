/**
 * src/routes/superadmin.routes.js
 * Live SuperAdmin Control Plane API:
 * - Real-time Node.js server telemetry (Memory, CPU, Hard Disk, DB status)
 * - Active online user sessions (MySQL sessions table) + Force Logout
 * - Runtime error/bug tracker & live activity stream
 * - Dynamic Multi-Kelurahan / RW / RT / Specific Data Visualization Analytics
 */

const express = require('express');
const path = require('path');
const pool = require('../db/pool');
const { checkDatabase } = require('../db/check');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');
const wilayahRepository = require('../repositories/wilayah.repository');
const userService = require('../services/user.service');
const userRepository = require('../repositories/user.repository');

const { RuntimeMetricsAdapter } = require('../../packages/System/src/Telemetry/RuntimeMetricsAdapter');
const { LiveActivityFeedService } = require('../../packages/System/src/Telemetry/LiveActivityFeedService');
const { ErrorTelemetryService } = require('../../packages/System/src/Telemetry/ErrorTelemetryService');
const liveOpsService = require('../services/live_ops.service');
const auditTrailService = require('../services/audit_trail.service');
const demoSandboxService = require('../services/demo_sandbox.service');

const router = express.Router();

const runtimeMetrics = new RuntimeMetricsAdapter({
  storageDir: path.resolve(__dirname, '../../storage')
});
const activityFeed = new LiveActivityFeedService({ maxEntries: 500 });
const errorTelemetry = new ErrorTelemetryService();

async function safeQuery(sql, params = [], fallback = []) {
  try {
    const [rows] = await pool.query(sql, params);
    return rows || fallback;
  } catch (_err) {
    return fallback;
  }
}

async function getLiveOnlineSessions() {
  const nowSec = Math.floor(Date.now() / 1000);
  const rows = await safeQuery(
    'SELECT session_id, expires, data FROM sessions WHERE expires > ? ORDER BY expires DESC LIMIT 200',
    [nowSec],
    []
  );

  const users = [];
  const seen = new Set();

  for (const row of rows) {
    try {
      const parsed = typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
      const u = parsed && parsed.user;
      if (!u) continue;
      const key = String(u.id || u.username || row.session_id);
      if (seen.has(key)) continue;
      seen.add(key);
      users.push({
        sessionId: row.session_id,
        userId: u.id || null,
        username: u.username || '-',
        nama: u.nama || u.username || '-',
        role: u.role || 'warga',
        kelurahan: u.kelurahan || 'Kebonjati',
        rw: u.rw || null,
        rt: u.rt || null,
        expiresAt: new Date(Number(row.expires) * 1000).toISOString()
      });
    } catch (_err) {
      // Skip malformed session rows
    }
  }

  return {
    onlineCount: users.length,
    activeSessionsCount: rows.length,
    users
  };
}

// GET /api/superadmin/overview - Real-time System Health, Online Users, Global KPIs, Errors & Feed
router.get('/overview', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const [dbHealth, onlineUsers, kelurahanList, wargaCount, kkCount, userCount, docRows, complaintRows] = await Promise.all([
      checkDatabase().catch(() => ({ connected: false })),
      getLiveOnlineSessions(),
      wilayahRepository.getAllKelurahan().catch(() => []),
      safeQuery('SELECT COUNT(*) AS total FROM warga', [], [{ total: 0 }]),
      safeQuery('SELECT COUNT(*) AS total FROM kartu_keluarga', [], [{ total: 0 }]),
      safeQuery("SELECT COUNT(*) AS total FROM users WHERE status = 'active'", [], [{ total: 0 }]),
      safeQuery('SELECT status, COUNT(*) AS cnt FROM dokumen_request GROUP BY status', [], []),
      safeQuery('SELECT status, COUNT(*) AS cnt FROM pengaduan GROUP BY status', [], [])
    ]);

    const docStats = { total: 0, success: 0, pending: 0, rejected: 0 };
    for (const r of docRows) {
      const c = Number(r.cnt || 0);
      const st = String(r.status || '').toUpperCase();
      docStats.total += c;
      if (['COMPLETED', 'ISSUED', 'SELESAI', 'DISETUJUI', 'APPROVED_KELURAHAN'].includes(st)) {
        docStats.success += c;
      } else if (['REJECTED', 'DITOLAK', 'REVOKED', 'CANCELLED', 'FAILED'].includes(st)) {
        docStats.rejected += c;
      } else {
        docStats.pending += c;
      }
    }

    const complaintStats = { total: 0, open: 0, resolved: 0 };
    for (const r of complaintRows) {
      const c = Number(r.cnt || 0);
      const st = String(r.status || '').toUpperCase();
      complaintStats.total += c;
      if (['RESOLVED', 'CLOSED', 'SELESAI'].includes(st)) {
        complaintStats.resolved += c;
      } else {
        complaintStats.open += c;
      }
    }

    res.json({
      success: true,
      data: {
        generatedAt: new Date().toISOString(),
        systemHealth: runtimeMetrics.collectSnapshot(),
        database: dbHealth,
        onlineUsers,
        globalSummary: {
          totalKelurahan: kelurahanList.length,
          totalWarga: Number(wargaCount[0]?.total || 0),
          totalKK: Number(kkCount[0]?.total || 0),
          totalActiveUsers: Number(userCount[0]?.total || 0),
          documents: docStats,
          complaints: complaintStats
        },
        errorSummary: errorTelemetry.getSummary(),
        recentErrors: errorTelemetry.listErrors().slice(0, 20),
        activityStats: activityFeed.getActivityStats(60),
        recentActivity: activityFeed.getRecent({ limit: 30 })
      }
    });
  } catch (err) {
    errorTelemetry.captureError(err, { module: 'superadmin', action: 'overview', severity: 'ERROR' });
    res.status(500).json({ success: false, message: 'Gagal memuat SuperAdmin overview.' });
  }
});

// GET /api/superadmin/kelurahan-analytics - Visualisasi Data Spesifik per Kelurahan / RW / RT
router.get('/kelurahan-analytics', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const selectedKecamatan = req.query.kecamatan && req.query.kecamatan !== 'ALL' ? String(req.query.kecamatan).trim() : 'ALL';
    const selectedKelurahan = req.query.kelurahan && req.query.kelurahan !== 'ALL' ? String(req.query.kelurahan).trim() : 'ALL';
    const selectedRw = req.query.rw && req.query.rw !== 'ALL' ? String(req.query.rw).trim() : 'ALL';
    const selectedRt = req.query.rt && req.query.rt !== 'ALL' ? String(req.query.rt).trim() : 'ALL';

    const [kecamatanList, kelurahanList] = await Promise.all([
      wilayahRepository.getAllKecamatan().catch(() => []),
      wilayahRepository.getAllKelurahan(selectedKecamatan !== 'ALL' ? selectedKecamatan : null).catch(() => [])
    ]);

    // Build dynamic WHERE clauses for warga-scoped queries
    const wargaConds = ['1=1'];
    const wargaParams = [];
    if (selectedKelurahan !== 'ALL') {
      wargaConds.push('LOWER(w.kelurahan) = LOWER(?)');
      wargaParams.push(selectedKelurahan);
    }
    if (selectedRw !== 'ALL') {
      wargaConds.push('w.rw = ?');
      wargaParams.push(selectedRw);
    }
    if (selectedRt !== 'ALL') {
      wargaConds.push('w.rt = ?');
      wargaParams.push(selectedRt);
    }
    const wargaWhere = wargaConds.join(' AND ');

    // Dynamic RW/RT dropdown options for selected kelurahan
    const rwFilterWhere = selectedKelurahan !== 'ALL' ? 'WHERE LOWER(kelurahan) = LOWER(?)' : '';
    const rwFilterParams = selectedKelurahan !== 'ALL' ? [selectedKelurahan] : [];
    const rtFilterConds = [];
    const rtFilterParams = [];
    if (selectedKelurahan !== 'ALL') {
      rtFilterConds.push('LOWER(kelurahan) = LOWER(?)');
      rtFilterParams.push(selectedKelurahan);
    }
    if (selectedRw !== 'ALL') {
      rtFilterConds.push('rw = ?');
      rtFilterParams.push(selectedRw);
    }
    const rtFilterWhere = rtFilterConds.length ? `WHERE ${rtFilterConds.join(' AND ')}` : '';

    const [
      rwRows,
      rtRows,
      wargaSummaryRows,
      genderRows,
      ageRows,
      rwDistRows,
      occRows,
      statusRows,
      docStatusRows,
      docTypeRows,
      complaintCatRows,
      complaintStatusRows,
      pbbRows,
      posyanduRows,
      userRoleRows
    ] = await Promise.all([
      safeQuery(`SELECT DISTINCT rw FROM warga ${rwFilterWhere} ORDER BY rw ASC`, rwFilterParams, []),
      safeQuery(`SELECT DISTINCT rt FROM warga ${rtFilterWhere} ORDER BY rt ASC`, rtFilterParams, []),
      safeQuery(
        `SELECT COUNT(*) AS totalWarga, COUNT(DISTINCT w.no_kk) AS totalKK FROM warga w WHERE ${wargaWhere}`,
        wargaParams,
        [{ totalWarga: 0, totalKK: 0 }]
      ),
      safeQuery(
        `SELECT w.jenis_kelamin AS kode, COUNT(*) AS value FROM warga w WHERE ${wargaWhere} GROUP BY w.jenis_kelamin`,
        wargaParams,
        []
      ),
      safeQuery(
        `SELECT
           SUM(CASE WHEN TIMESTAMPDIFF(YEAR, w.tanggal_lahir, CURDATE()) <= 5 THEN 1 ELSE 0 END) AS age_0_5,
           SUM(CASE WHEN TIMESTAMPDIFF(YEAR, w.tanggal_lahir, CURDATE()) BETWEEN 6 AND 17 THEN 1 ELSE 0 END) AS age_6_17,
           SUM(CASE WHEN TIMESTAMPDIFF(YEAR, w.tanggal_lahir, CURDATE()) BETWEEN 18 AND 35 THEN 1 ELSE 0 END) AS age_18_35,
           SUM(CASE WHEN TIMESTAMPDIFF(YEAR, w.tanggal_lahir, CURDATE()) BETWEEN 36 AND 55 THEN 1 ELSE 0 END) AS age_36_55,
           SUM(CASE WHEN TIMESTAMPDIFF(YEAR, w.tanggal_lahir, CURDATE()) >= 56 THEN 1 ELSE 0 END) AS age_56_plus
         FROM warga w WHERE ${wargaWhere}`,
        wargaParams,
        [{}]
      ),
      safeQuery(
        `SELECT CONCAT('RW ', w.rw) AS name, COUNT(*) AS value FROM warga w WHERE ${wargaWhere} GROUP BY w.rw ORDER BY w.rw ASC`,
        wargaParams,
        []
      ),
      safeQuery(
        `SELECT COALESCE(NULLIF(TRIM(w.pekerjaan), ''), 'Lainnya') AS name, COUNT(*) AS value
         FROM warga w WHERE ${wargaWhere}
         GROUP BY name ORDER BY value DESC LIMIT 8`,
        wargaParams,
        []
      ),
      safeQuery(
        `SELECT COALESCE(w.status_kependudukan, 'Tetap') AS name, COUNT(*) AS value
         FROM warga w WHERE ${wargaWhere} GROUP BY name`,
        wargaParams,
        []
      ),
      safeQuery(
        `SELECT d.status, COUNT(*) AS cnt
         FROM dokumen_request d
         LEFT JOIN warga w ON d.nik_pemohon = w.nik
         WHERE ${wargaWhere}
         GROUP BY d.status`,
        wargaParams,
        []
      ),
      safeQuery(
        `SELECT COALESCE(NULLIF(TRIM(d.jenis_surat), ''), 'Lainnya') AS name, COUNT(*) AS value
         FROM dokumen_request d
         LEFT JOIN warga w ON d.nik_pemohon = w.nik
         WHERE ${wargaWhere}
         GROUP BY name ORDER BY value DESC LIMIT 6`,
        wargaParams,
        []
      ),
      safeQuery(
        `SELECT COALESCE(NULLIF(TRIM(p.kategori), ''), 'Umum') AS name, COUNT(*) AS value
         FROM pengaduan p
         LEFT JOIN warga w ON p.nik_pelapor = w.nik
         WHERE ${wargaWhere}
         GROUP BY name ORDER BY value DESC LIMIT 6`,
        wargaParams,
        []
      ),
      safeQuery(
        `SELECT p.status, COUNT(*) AS cnt
         FROM pengaduan p
         LEFT JOIN warga w ON p.nik_pelapor = w.nik
         WHERE ${wargaWhere}
         GROUP BY p.status`,
        wargaParams,
        []
      ),
      safeQuery(
        `SELECT pb.status_pembayaran AS status, COUNT(*) AS cnt, COALESCE(SUM(pb.nominal), 0) AS totalNominal
         FROM pbb pb
         LEFT JOIN warga w ON pb.nik_warga = w.nik
         WHERE ${wargaWhere}
         GROUP BY pb.status_pembayaran`,
        wargaParams,
        []
      ),
      safeQuery(
        `SELECT COUNT(*) AS totalKunjungan, COUNT(DISTINCT ps.nik_warga) AS unikWarga
         FROM posyandu ps
         LEFT JOIN warga w ON ps.nik_warga = w.nik
         WHERE ${wargaWhere}`,
        wargaParams,
        [{ totalKunjungan: 0, unikWarga: 0 }]
      ),
      safeQuery(
        selectedKelurahan !== 'ALL'
          ? `SELECT role AS name, COUNT(*) AS value FROM users WHERE LOWER(COALESCE(kelurahan, 'Kebonjati')) = LOWER(?) GROUP BY role ORDER BY value DESC`
          : `SELECT role AS name, COUNT(*) AS value FROM users GROUP BY role ORDER BY value DESC`,
        selectedKelurahan !== 'ALL' ? [selectedKelurahan] : [],
        []
      )
    ]);

    const age = ageRows[0] || {};
    const ageDistribution = [
      { name: '0-5 Thn (Balita)', value: Number(age.age_0_5 || 0) },
      { name: '6-17 Thn (Pelajar)', value: Number(age.age_6_17 || 0) },
      { name: '18-35 Thn (Muda)', value: Number(age.age_18_35 || 0) },
      { name: '36-55 Thn (Produktif)', value: Number(age.age_36_55 || 0) },
      { name: '56+ Thn (Lansia)', value: Number(age.age_56_plus || 0) }
    ];

    const genderDistribution = genderRows.map((g) => ({
      name: g.kode === 'L' ? 'Laki-laki' : (g.kode === 'P' ? 'Perempuan' : String(g.kode || 'Lainnya')),
      value: Number(g.value || 0)
    }));

    let totalDokumen = 0;
    let dokumenBerhasil = 0;
    let dokumenPending = 0;
    let dokumenDitolak = 0;
    for (const r of docStatusRows) {
      const c = Number(r.cnt || 0);
      const st = String(r.status || '').toUpperCase();
      totalDokumen += c;
      if (['COMPLETED', 'ISSUED', 'SELESAI', 'DISETUJUI', 'APPROVED_KELURAHAN'].includes(st)) dokumenBerhasil += c;
      else if (['REJECTED', 'DITOLAK', 'REVOKED', 'CANCELLED', 'FAILED'].includes(st)) dokumenDitolak += c;
      else dokumenPending += c;
    }

    let totalPengaduan = 0;
    let pengaduanSelesai = 0;
    let pengaduanAktif = 0;
    for (const r of complaintStatusRows) {
      const c = Number(r.cnt || 0);
      const st = String(r.status || '').toUpperCase();
      totalPengaduan += c;
      if (['RESOLVED', 'CLOSED', 'SELESAI'].includes(st)) pengaduanSelesai += c;
      else pengaduanAktif += c;
    }

    let pbbLunasCount = 0;
    let pbbBelumCount = 0;
    let pbbTerkumpul = 0;
    let pbbTunggakan = 0;
    for (const r of pbbRows) {
      const st = String(r.status || '').toUpperCase();
      if (['PAID', 'LUNAS'].includes(st)) {
        pbbLunasCount += Number(r.cnt || 0);
        pbbTerkumpul += Number(r.totalNominal || 0);
      } else {
        pbbBelumCount += Number(r.cnt || 0);
        pbbTunggakan += Number(r.totalNominal || 0);
      }
    }

    const totalUserAktif = userRoleRows.reduce((s, r) => s + Number(r.value || 0), 0);

    res.json({
      success: true,
      data: {
        filters: {
          selected: {
            kecamatan: selectedKecamatan,
            kelurahan: selectedKelurahan,
            rw: selectedRw,
            rt: selectedRt
          },
          kecamatanList,
          kelurahanList,
          rwList: rwRows.map((r) => r.rw).filter(Boolean),
          rtList: rtRows.map((r) => r.rt).filter(Boolean)
        },
        kpis: {
          totalWarga: Number(wargaSummaryRows[0]?.totalWarga || 0),
          totalKK: Number(wargaSummaryRows[0]?.totalKK || 0),
          totalDokumen,
          dokumenBerhasil,
          dokumenPending,
          dokumenDitolak,
          totalPengaduan,
          pengaduanSelesai,
          pengaduanAktif,
          pbbLunasCount,
          pbbBelumCount,
          pbbTerkumpul,
          pbbTunggakan,
          totalPosyandu: Number(posyanduRows[0]?.totalKunjungan || 0),
          posyanduUnikWarga: Number(posyanduRows[0]?.unikWarga || 0),
          totalUserAktif
        },
        charts: {
          ageDistribution,
          genderDistribution,
          rwDistribution: rwDistRows.map((r) => ({ name: r.name, value: Number(r.value || 0) })),
          occupationDistribution: occRows.map((r) => ({ name: r.name, value: Number(r.value || 0) })),
          residentStatusDistribution: statusRows.map((r) => ({ name: r.name, value: Number(r.value || 0) })),
          documentStatusDistribution: [
            { name: 'Berhasil / Terbit', value: dokumenBerhasil },
            { name: 'Diproses / Pending', value: dokumenPending },
            { name: 'Ditolak / Gagal', value: dokumenDitolak }
          ],
          documentTypeDistribution: docTypeRows.map((r) => ({ name: r.name, value: Number(r.value || 0) })),
          complaintCategoryDistribution: complaintCatRows.map((r) => ({ name: r.name, value: Number(r.value || 0) })),
          pbbStatusDistribution: [
            { name: 'Lunas', value: pbbLunasCount },
            { name: 'Belum Lunas', value: pbbBelumCount }
          ],
          userRoleDistribution: userRoleRows.map((r) => ({ name: r.name, value: Number(r.value || 0) }))
        }
      }
    });
  } catch (err) {
    errorTelemetry.captureError(err, { module: 'superadmin', action: 'kelurahan-analytics', severity: 'ERROR' });
    res.status(500).json({ success: false, message: 'Gagal memuat visualisasi data per kelurahan.' });
  }
});

// POST /api/superadmin/sessions/:sessionId/revoke - Force Logout user online
router.post('/sessions/:sessionId/revoke', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const { sessionId } = req.params;
    await pool.query('DELETE FROM sessions WHERE session_id = ?', [sessionId]);
    activityFeed.record({
      module: 'superadmin',
      action: 'FORCE_LOGOUT',
      userId: req.session.user?.id || null,
      role: 'superadmin',
      summary: `SuperAdmin memutus sesi aktif ${sessionId.slice(0, 12)}...`
    });
    res.json({ success: true, message: 'Sesi pengguna berhasil diputus.' });
  } catch (err) {
    errorTelemetry.captureError(err, { module: 'superadmin', action: 'revoke-session', severity: 'ERROR' });
    res.status(500).json({ success: false, message: 'Gagal memutus sesi pengguna.' });
  }
});

// POST /api/superadmin/errors/status - Update status bug di Error Telemetry
router.post('/errors/status', requireAuth, requireRole('superadmin'), (req, res) => {
  const { fingerprint, status, note } = req.body || {};
  if (!fingerprint || !['OPEN', 'INVESTIGATING', 'RESOLVED'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Fingerprint atau status tidak valid.' });
  }
  const updated = errorTelemetry.updateStatus(fingerprint, status, note || '');
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Error record tidak ditemukan.' });
  }
  return res.json({ success: true, data: updated });
});

// ==========================================
// LIVE OPERATIONS CENTER (SSE, APM, SLA WATCHDOG, MAINTENANCE)
// ==========================================
async function getSlaWatchdog() {
  const [overdueDocs, overdueComplaints] = await Promise.all([
    safeQuery(
      `SELECT d.id, d.nomor_registrasi, d.jenis_surat, d.status, d.approval_step,
              COALESCE(w.kelurahan, 'Kebonjati') AS kelurahan,
              TIMESTAMPDIFF(HOUR, d.created_at, NOW()) AS hours_waiting
       FROM dokumen_request d
       LEFT JOIN warga w ON d.nik_pemohon = w.nik
       WHERE d.status NOT IN ('COMPLETED', 'ISSUED', 'SELESAI', 'DISETUJUI', 'APPROVED_KELURAHAN', 'REJECTED', 'DITOLAK', 'CANCELLED', 'REVOKED')
         AND d.created_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)
       ORDER BY d.created_at ASC
       LIMIT 15`,
      [],
      []
    ),
    safeQuery(
      `SELECT p.id, p.judul, p.kategori, p.status,
              COALESCE(w.kelurahan, 'Kebonjati') AS kelurahan,
              TIMESTAMPDIFF(HOUR, p.created_at, NOW()) AS hours_waiting
       FROM pengaduan p
       LEFT JOIN warga w ON p.nik_pelapor = w.nik
       WHERE p.status NOT IN ('RESOLVED', 'CLOSED', 'SELESAI')
         AND p.created_at < DATE_SUB(NOW(), INTERVAL 48 HOUR)
       ORDER BY p.created_at ASC
       LIMIT 15`,
      [],
      []
    )
  ]);

  return {
    overdueDocumentsCount: overdueDocs.length,
    overdueComplaintsCount: overdueComplaints.length,
    totalBreaches: overdueDocs.length + overdueComplaints.length,
    overdueDocuments: overdueDocs,
    overdueComplaints
  };
}

function getPoolStats() {
  try {
    const internal = pool && pool.pool;
    return {
      connectionLimit: internal?.config?.connectionLimit || 5,
      allConnections: internal?._allConnections?.length || 0,
      freeConnections: internal?._freeConnections?.length || 0,
      queuedRequests: internal?._connectionQueue?.length || 0
    };
  } catch (_err) {
    return { connectionLimit: 5, allConnections: 0, freeConnections: 0, queuedRequests: 0 };
  }
}

// GET /api/superadmin/live-ops/snapshot - Snapshot Live Operations (APM, Watchdog, Maintenance, Events)
router.get('/live-ops/snapshot', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const [onlineUsers, slaWatchdog] = await Promise.all([
      getLiveOnlineSessions(),
      getSlaWatchdog()
    ]);

    res.json({
      success: true,
      data: {
        timestamp: new Date().toISOString(),
        systemHealth: runtimeMetrics.collectSnapshot(),
        apm: liveOpsService.getApmSummary(),
        dbPool: getPoolStats(),
        onlineCount: onlineUsers.onlineCount,
        maintenance: liveOpsService.getMaintenanceState(),
        slaWatchdog,
        recentEvents: liveOpsService.getRecentEvents(80)
      }
    });
  } catch (err) {
    errorTelemetry.captureError(err, { module: 'superadmin', action: 'live-ops-snapshot', severity: 'ERROR' });
    res.status(500).json({ success: false, message: 'Gagal memuat snapshot Live Operations.' });
  }
});

// GET /api/superadmin/live-stream - Server-Sent Events (SSE) Real-Time Stream
router.get('/live-stream', requireAuth, requireRole('superadmin'), async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable Nginx/Hostinger proxy buffering
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  liveOpsService.addSseClient(res);

  const sendFrame = (eventName, payload) => {
    try {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch (_err) {
      liveOpsService.removeSseClient(res);
    }
  };

  // Initial sync frame
  const initialHealth = runtimeMetrics.collectSnapshot();
  sendFrame('init', {
    timestamp: new Date().toISOString(),
    systemHealth: initialHealth,
    apm: liveOpsService.getApmSummary(),
    dbPool: getPoolStats(),
    maintenance: liveOpsService.getMaintenanceState(),
    recentEvents: liveOpsService.getRecentEvents(60)
  });

  // Periodic lightweight 5-second heartbeat
  const timer = setInterval(async () => {
    try {
      const online = await getLiveOnlineSessions();
      sendFrame('heartbeat', {
        timestamp: new Date().toISOString(),
        systemHealth: runtimeMetrics.collectSnapshot(),
        apm: liveOpsService.getApmSummary(),
        dbPool: getPoolStats(),
        onlineCount: online.onlineCount,
        maintenance: liveOpsService.getMaintenanceState()
      });
    } catch (_err) {
      // Keep SSE stream resilient
    }
  }, 5000);

  req.on('close', () => {
    clearInterval(timer);
    liveOpsService.removeSseClient(res);
  });
});

// POST /api/superadmin/live-ops/maintenance - Toggle Global or Per-Kelurahan Maintenance Mode
router.post('/live-ops/maintenance', requireAuth, requireRole('superadmin'), (req, res) => {
  const { scope = 'global', targetKelurahan = null, enabled = false, message = null } = req.body || {};
  const state = liveOpsService.setMaintenance({
    scope,
    targetKelurahan,
    enabled: Boolean(enabled),
    message,
    actor: req.session.user?.username || 'superadmin'
  });
  auditTrailService.record({
    actor: req.session.user,
    action: enabled ? 'ENABLE_MAINTENANCE' : 'DISABLE_MAINTENANCE',
    module: 'live_ops',
    targetId: targetKelurahan || 'global',
    kodeKelurahan: scope === 'kelurahan' ? targetKelurahan : null,
    summary: `Maintenance ${scope}${targetKelurahan ? ` (${targetKelurahan})` : ''} ${enabled ? 'DIAKTIFKAN' : 'DINONAKTIFKAN'}`,
    ipAddress: req.ip
  }).catch(() => {});
  return res.json({ success: true, data: state });
});

// POST /api/superadmin/live-ops/cleanup-sessions - Hapus sesi kedaluwarsa di MySQL
router.post('/live-ops/cleanup-sessions', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const [result] = await pool.query('DELETE FROM sessions WHERE expires <= ?', [nowSec]);
    const deleted = Number(result?.affectedRows || 0);
    liveOpsService.emitEvent({
      severity: 'SUCCESS',
      module: 'sessions',
      actor: req.session.user?.username || 'superadmin',
      role: 'superadmin',
      action: 'CLEANUP_SESSIONS',
      summary: `Pembersihan sesi kedaluwarsa selesai (${deleted} sesi dihapus)`
    });
    return res.json({ success: true, data: { deleted } });
  } catch (err) {
    errorTelemetry.captureError(err, { module: 'superadmin', action: 'cleanup-sessions', severity: 'ERROR' });
    return res.status(500).json({ success: false, message: 'Gagal membersihkan sesi kedaluwarsa.' });
  }
});

// POST /api/superadmin/live-ops/probe - Live Health Probe (MySQL Latency + Server Snapshot)
router.post('/live-ops/probe', requireAuth, requireRole('superadmin'), async (req, res) => {
  const t0 = Date.now();
  let dbOk = false;
  let dbLatencyMs = 0;
  try {
    await pool.query('SELECT 1 AS ok');
    dbOk = true;
    dbLatencyMs = Date.now() - t0;
  } catch (_err) {
    dbOk = false;
    dbLatencyMs = Date.now() - t0;
  }
  const snapshot = runtimeMetrics.collectSnapshot();
  liveOpsService.emitEvent({
    severity: dbOk ? 'INFO' : 'CRITICAL',
    module: 'health_probe',
    actor: req.session.user?.username || 'superadmin',
    role: 'superadmin',
    action: 'LIVE_PROBE',
    latencyMs: dbLatencyMs,
    summary: `Live Health Probe: MySQL ${dbOk ? 'OK' : 'DOWN'} (${dbLatencyMs}ms) • RAM ${snapshot.memory.hostUsedPercent}% • Disk ${snapshot.disk.diskUsedPercent}%`
  });
  return res.json({
    success: true,
    data: {
      dbOk,
      dbLatencyMs,
      dbPool: getPoolStats(),
      systemHealth: snapshot,
      probedAt: new Date().toISOString()
    }
  });
});

// ============================================================================
// TENANT & WILAYAH REGISTRY (LIVE MULTI-TENANT AGGREGATION & ONBOARDING)
// ============================================================================

async function countByTenant(tableName, extraWhere = '') {
  const map = new Map();
  try {
    const whereClause = extraWhere ? `WHERE ${extraWhere}` : '';
    const [rows] = await pool.query(
      `SELECT kode_kelurahan, COUNT(*) AS cnt FROM \`${tableName}\` ${whereClause} GROUP BY kode_kelurahan`
    );
    for (const r of rows || []) {
      if (r.kode_kelurahan) map.set(String(r.kode_kelurahan), Number(r.cnt || 0));
    }
  } catch (_err) {
    // Table or kode_kelurahan column may not exist yet — fallback gracefully
  }
  return map;
}

// GET /api/superadmin/tenants - Live Multi-Tenant Registry for all Kelurahan
router.get('/tenants', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const selectedKec = req.query.kode_kecamatan && req.query.kode_kecamatan !== 'ALL'
      ? String(req.query.kode_kecamatan).trim()
      : null;

    const [
      kecamatanList,
      kelurahanList,
      onlineInfo,
      usersByKel,
      activeUsersByKel,
      wargaByKel,
      kkByKel,
      docTotalByKel,
      docPendingByKel,
      adminRows
    ] = await Promise.all([
      wilayahRepository.getAllKecamatan().catch(() => []),
      wilayahRepository.getAllKelurahan(selectedKec).catch(() => []),
      getLiveOnlineSessions(),
      countByTenant('users'),
      countByTenant('users', "status = 'active'"),
      countByTenant('warga'),
      countByTenant('kartu_keluarga'),
      countByTenant('dokumen_request'),
      countByTenant('dokumen_request', "UPPER(status) NOT IN ('COMPLETED','ISSUED','SELESAI','DISETUJUI','APPROVED_KELURAHAN','REJECTED','DITOLAK','REVOKED','CANCELLED','FAILED')"),
      safeQuery(
        "SELECT id, username, nama, role, status, kode_kelurahan FROM users WHERE role IN ('admin_kelurahan','admin','lurah') ORDER BY id ASC",
        [],
        []
      )
    ]);

    const maint = liveOpsService.getMaintenanceState();
    const maintSet = new Set((maint.kelurahan || []).map(k => String(k).toLowerCase()));

    // Map admin accounts by kode_kelurahan
    const adminsByKel = new Map();
    for (const a of adminRows) {
      const k = String(a.kode_kelurahan || '32.72.03.1004');
      if (!adminsByKel.has(k)) adminsByKel.set(k, []);
      adminsByKel.get(k).push({
        id: a.id,
        username: a.username,
        nama: a.nama,
        role: a.role,
        status: a.status
      });
    }

    // Count online sessions per kelurahan name
    const onlineByKelName = new Map();
    for (const u of onlineInfo.users || []) {
      const key = String(u.kelurahan || 'Kebonjati').toLowerCase();
      onlineByKelName.set(key, (onlineByKelName.get(key) || 0) + 1);
    }

    let liveCount = 0;
    let onboardingCount = 0;
    let inactiveCount = 0;
    let maintenanceCount = 0;

    const tenants = kelurahanList.map((kel) => {
      const code = String(kel.kode_kelurahan);
      const usersCount = usersByKel.get(code) || 0;
      const activeUsers = activeUsersByKel.get(code) || 0;
      const wargaCount = wargaByKel.get(code) || 0;
      const kkCount = kkByKel.get(code) || 0;
      const docTotal = docTotalByKel.get(code) || 0;
      const docPending = docPendingByKel.get(code) || 0;
      const adminAccounts = adminsByKel.get(code) || [];
      const onlineCount = onlineByKelName.get(String(kel.nama_kelurahan || '').toLowerCase()) || 0;
      const isMaintenance = Boolean(
        maint.global ||
        maintSet.has(code.toLowerCase()) ||
        maintSet.has(String(kel.nama_kelurahan || '').toLowerCase())
      );

      let lifecycleStatus = 'BELUM_AKTIF';
      if (wargaCount > 0 && (adminAccounts.length > 0 || usersCount > 0)) {
        lifecycleStatus = code === '32.72.03.1004' ? 'LIVE' : 'LIVE';
        liveCount += 1;
      } else if (adminAccounts.length > 0 || usersCount > 0) {
        lifecycleStatus = 'ONBOARDING';
        onboardingCount += 1;
      } else {
        inactiveCount += 1;
      }

      if (isMaintenance) maintenanceCount += 1;

      return {
        kode_kelurahan: code,
        kode_kecamatan: kel.kode_kecamatan,
        nama_kelurahan: kel.nama_kelurahan,
        nama_kecamatan: kel.nama_kecamatan || '-',
        jumlah_rw: Number(kel.jumlah_rw || 0),
        jumlah_rt: Number(kel.jumlah_rt || 0),
        nama_lurah: kel.nama_lurah || '',
        kontak_kelurahan: kel.kontak_kelurahan || '',
        luas_wilayah_km2: kel.luas_wilayah_km2 || null,
        lifecycleStatus,
        isMaintenance,
        metrics: {
          users: usersCount,
          activeUsers,
          warga: wargaCount,
          kk: kkCount,
          docTotal,
          docPending,
          onlineCount
        },
        adminAccounts
      };
    });

    return res.json({
      success: true,
      data: {
        summary: {
          totalKelurahan: tenants.length,
          liveCount,
          onboardingCount,
          inactiveCount,
          maintenanceCount,
          globalMaintenance: Boolean(maint.global)
        },
        kecamatanList,
        tenants,
        activeTenant: req.session.user?.active_tenant || null
      }
    });
  } catch (err) {
    errorTelemetry.captureError(err, { module: 'superadmin', action: 'tenants', severity: 'ERROR' });
    return res.status(500).json({ success: false, message: 'Gagal memuat Tenant & Wilayah Registry.' });
  }
});

// PUT /api/superadmin/tenants/:kodeKelurahan - Update Profil Kelurahan di MySQL (pengganti localStorage)
router.put('/tenants/:kodeKelurahan', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const kodeKelurahan = String(req.params.kodeKelurahan || '').trim();
    const existing = await wilayahRepository.getKelurahanByKode(kodeKelurahan);
    if (!existing) {
      return res.status(404).json({ success: false, message: `Kelurahan ${kodeKelurahan} tidak ditemukan.` });
    }

    const { nama_lurah, jumlah_rw, jumlah_rt, kontak_kelurahan } = req.body || {};
    const nextLurah = nama_lurah !== undefined ? String(nama_lurah).trim() : (existing.nama_lurah || '');
    const nextRw = jumlah_rw !== undefined && jumlah_rw !== '' ? Number(jumlah_rw) : Number(existing.jumlah_rw || 10);
    const nextRt = jumlah_rt !== undefined && jumlah_rt !== '' ? Number(jumlah_rt) : Number(existing.jumlah_rt || 40);
    const nextKontak = kontak_kelurahan !== undefined ? String(kontak_kelurahan).trim() : (existing.kontak_kelurahan || '');

    await pool.execute(
      `INSERT INTO wilayah_kelurahan (kode_kelurahan, kode_kecamatan, nama_kelurahan, jumlah_rw, jumlah_rt, nama_lurah, kontak_kelurahan)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         jumlah_rw = VALUES(jumlah_rw),
         jumlah_rt = VALUES(jumlah_rt),
         nama_lurah = VALUES(nama_lurah),
         kontak_kelurahan = VALUES(kontak_kelurahan)`,
      [kodeKelurahan, existing.kode_kecamatan, existing.nama_kelurahan, nextRw, nextRt, nextLurah, nextKontak]
    );

    liveOpsService.emitEvent({
      severity: 'INFO',
      module: 'tenant_registry',
      actor: req.session.user?.username || 'superadmin',
      role: 'superadmin',
      kelurahan: existing.nama_kelurahan,
      action: 'UPDATE_KELURAHAN_PROFILE',
      summary: `Profil Kelurahan ${existing.nama_kelurahan} (${kodeKelurahan}) diperbarui di database`
    });

    return res.json({
      success: true,
      message: `Profil Kelurahan ${existing.nama_kelurahan} berhasil disimpan ke database.`,
      data: {
        kode_kelurahan: kodeKelurahan,
        nama_kelurahan: existing.nama_kelurahan,
        nama_lurah: nextLurah,
        jumlah_rw: nextRw,
        jumlah_rt: nextRt,
        kontak_kelurahan: nextKontak
      }
    });
  } catch (err) {
    errorTelemetry.captureError(err, { module: 'superadmin', action: 'update-tenant', severity: 'ERROR' });
    return res.status(500).json({ success: false, message: err.message || 'Gagal menyimpan profil kelurahan.' });
  }
});

// POST /api/superadmin/tenants/:kodeKelurahan/bootstrap-admin - 1-Klik Aktivasi & Bootstrap 1 Admin Kelurahan
router.post('/tenants/:kodeKelurahan/bootstrap-admin', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const kodeKelurahan = String(req.params.kodeKelurahan || '').trim();
    const kelurahan = await wilayahRepository.getKelurahanByKode(kodeKelurahan);
    if (!kelurahan) {
      return res.status(404).json({ success: false, message: `Kelurahan ${kodeKelurahan} tidak ditemukan.` });
    }

    const { nama, username, password, jabatan } = req.body || {};
    const slug = String(kelurahan.nama_kelurahan || 'kelurahan')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 18);

    const finalUsername = username && String(username).trim()
      ? String(username).trim()
      : `admin.${slug}`;
    const finalNama = nama && String(nama).trim()
      ? String(nama).trim()
      : `Admin Kelurahan ${kelurahan.nama_kelurahan}`;
    const finalPassword = password && String(password).trim().length >= 6
      ? String(password).trim()
      : userService.generateTemporaryPassword(kelurahan.nama_kelurahan);

    const created = await userService.createUser(req.session.user, {
      username: finalUsername,
      password: finalPassword,
      nama: finalNama,
      role: 'admin_kelurahan',
      jabatan: jabatan ? String(jabatan).trim() : `Administrator Kelurahan ${kelurahan.nama_kelurahan}`,
      kode_kecamatan: kelurahan.kode_kecamatan,
      kode_kelurahan: kelurahan.kode_kelurahan,
      must_change_password: true
    });

    liveOpsService.emitEvent({
      severity: 'SUCCESS',
      module: 'tenant_onboarding',
      actor: req.session.user?.username || 'superadmin',
      role: 'superadmin',
      kelurahan: kelurahan.nama_kelurahan,
      action: 'BOOTSTRAP_ADMIN',
      summary: `Bootstrap Admin Kelurahan ${kelurahan.nama_kelurahan} (${finalUsername}) berhasil dibuat`
    });
    auditTrailService.record({
      actor: req.session.user,
      action: 'BOOTSTRAP_ADMIN',
      module: 'tenant_onboarding',
      targetId: created.id || finalUsername,
      kodeKelurahan: kelurahan.kode_kelurahan,
      summary: `Bootstrap Admin Kelurahan ${kelurahan.nama_kelurahan} (${finalUsername})`,
      ipAddress: req.ip
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: `Akun Bootstrap Admin Kelurahan ${kelurahan.nama_kelurahan} berhasil dibuat.`,
      data: {
        user: created,
        temporaryPassword: finalPassword,
        kelurahan: {
          kode_kelurahan: kelurahan.kode_kelurahan,
          nama_kelurahan: kelurahan.nama_kelurahan,
          nama_kecamatan: kelurahan.nama_kecamatan
        }
      }
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal membuat akun bootstrap admin.' });
  }
});

// ============================================================================
// SUPERADMIN IAM SECURITY CONTROLS (REVOKE SESSION & SECURE TEMP RESET)
// ============================================================================

async function revokeUserSessionsById(targetUserId) {
  const nowSec = Math.floor(Date.now() / 1000);
  const rows = await safeQuery('SELECT session_id, data FROM sessions WHERE expires > ?', [nowSec], []);
  const toDelete = [];
  for (const row of rows) {
    try {
      const parsed = typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
      if (parsed?.user && String(parsed.user.id) === String(targetUserId)) {
        toDelete.push(row.session_id);
      }
    } catch (_err) {
      // ignore malformed session
    }
  }
  for (const sid of toDelete) {
    await pool.query('DELETE FROM sessions WHERE session_id = ?', [sid]);
  }
  return toDelete.length;
}

// POST /api/superadmin/users/:id/revoke-session - Force Logout semua sesi aktif milik user
router.post('/users/:id/revoke-session', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const target = await userRepository.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }
    const revokedCount = await revokeUserSessionsById(target.id);
    liveOpsService.emitEvent({
      severity: 'WARN',
      module: 'iam_security',
      actor: req.session.user?.username || 'superadmin',
      role: 'superadmin',
      action: 'REVOKE_SESSION',
      summary: `Force Logout ${target.username} (${revokedCount} sesi aktif diputus)`
    });
    auditTrailService.record({
      actor: req.session.user,
      action: 'REVOKE_SESSION',
      module: 'iam_security',
      targetId: target.id,
      kodeKelurahan: target.kode_kelurahan || null,
      summary: `Force Logout '${target.username}' (${revokedCount} sesi diputus)`,
      ipAddress: req.ip
    }).catch(() => {});
    return res.json({
      success: true,
      message: `${revokedCount} sesi aktif untuk '${target.username}' berhasil diputus.`,
      data: { userId: target.id, revokedCount }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Gagal memutus sesi pengguna.' });
  }
});

// POST /api/superadmin/users/:id/generate-reset-password - Auto-generate password sementara + Force Logout
router.post('/users/:id/generate-reset-password', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const target = await userRepository.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }
    const customPassword = req.body?.new_password && String(req.body.new_password).trim().length >= 6
      ? String(req.body.new_password).trim()
      : null;
    const tempPassword = customPassword || userService.generateTemporaryPassword(target.nama || 'BW');

    await userService.resetPassword(req.session.user, target.id, tempPassword);
    const revokedCount = await revokeUserSessionsById(target.id);

    liveOpsService.emitEvent({
      severity: 'WARN',
      module: 'iam_security',
      actor: req.session.user?.username || 'superadmin',
      role: 'superadmin',
      action: 'RESET_PASSWORD',
      summary: `Password '${target.username}' direset & ${revokedCount} sesi diputus`
    });
    auditTrailService.record({
      actor: req.session.user,
      action: 'RESET_PASSWORD',
      module: 'iam_security',
      targetId: target.id,
      kodeKelurahan: target.kode_kelurahan || null,
      summary: `Reset password '${target.username}' & ${revokedCount} sesi diputus`,
      ipAddress: req.ip
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Password sementara untuk '${target.username}' berhasil dibuat.`,
      data: {
        userId: target.id,
        username: target.username,
        temporaryPassword: tempPassword,
        revokedCount
      }
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal mereset password.' });
  }
});

// GET /api/superadmin/audit-logs - Daftar Audit Trail Persisten MySQL (UU PDP & SPBE)
router.get('/audit-logs', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const { kode_kelurahan, module: mod, action, limit = 50, offset = 0 } = req.query;
    const logs = await auditTrailService.list({
      kodeKelurahan: kode_kelurahan || null,
      module: mod || null,
      action: action || null,
      limit,
      offset
    });
    return res.json({ success: true, data: logs });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Gagal memuat audit logs.' });
  }
});

// GET /api/superadmin/tenants/:kode/demo-seed - Status data Demo Sandbox per Kelurahan
router.get('/tenants/:kode/demo-seed', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const status = await demoSandboxService.getDemoStatus(req.params.kode);
    return res.json({ success: true, data: status });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal membaca status demo sandbox.' });
  }
});

// POST /api/superadmin/tenants/:kode/demo-seed - Injeksi Manual Paket Demo Sandbox per Kelurahan
router.post('/tenants/:kode/demo-seed', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const result = await demoSandboxService.injectDemoData(req.params.kode);
    liveOpsService.emitEvent({
      severity: 'INFO',
      module: 'demo_sandbox',
      actor: req.session.user?.username || 'superadmin',
      role: 'superadmin',
      action: 'DEMO_SEED_INJECTED',
      summary: `Injeksi Demo Sandbox Kel. ${result.nama_kelurahan} (+${result.inserted.warga} warga, +${result.inserted.dokumen} surat)`
    });
    auditTrailService.record({
      actor: req.session.user,
      action: 'DEMO_SEED_INJECTED',
      module: 'demo_sandbox',
      targetId: result.kode_kelurahan,
      kodeKelurahan: result.kode_kelurahan,
      summary: `Injeksi data demo manual Kel. ${result.nama_kelurahan} (${result.totalRecords} total record demo aktif)`,
      ipAddress: req.ip
    }).catch(() => {});
    return res.json({
      success: true,
      message: `Data Demo Sandbox berhasil diinjeksi untuk Kel. ${result.nama_kelurahan}.`,
      data: result
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menginjeksi data demo.' });
  }
});

// DELETE /api/superadmin/tenants/:kode/demo-seed - Bersihkan HANYA Data Demo Sandbox per Kelurahan (100% Aman untuk Data Riil)
router.delete('/tenants/:kode/demo-seed', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const result = await demoSandboxService.purgeDemoData(req.params.kode);
    liveOpsService.emitEvent({
      severity: 'WARN',
      module: 'demo_sandbox',
      actor: req.session.user?.username || 'superadmin',
      role: 'superadmin',
      action: 'DEMO_SEED_PURGED',
      summary: `Pembersihan Demo Sandbox Kel. ${result.nama_kelurahan} (${result.totalDeleted} record demo dihapus, data riil aman)`
    });
    auditTrailService.record({
      actor: req.session.user,
      action: 'DEMO_SEED_PURGED',
      module: 'demo_sandbox',
      targetId: result.kode_kelurahan,
      kodeKelurahan: result.kode_kelurahan,
      summary: `Purge data demo Kel. ${result.nama_kelurahan} (${result.totalDeleted} record demo dihapus)`,
      ipAddress: req.ip
    }).catch(() => {});
    return res.json({
      success: true,
      message: `${result.totalDeleted} record Data Demo Kel. ${result.nama_kelurahan} berhasil dibersihkan. Data warga riil 100% aman.`,
      data: result
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal membersihkan data demo.' });
  }
});

module.exports = router;
module.exports.activityFeed = activityFeed;
module.exports.errorTelemetry = errorTelemetry;
module.exports.liveOpsService = liveOpsService;
