/**
 * src/routes/integrasi.routes.js
 * API Endpoints for Ecosystem Integration: DUKCAPIL Kemendagri & SAPAWARGA / SATU DATA JABAR
 * Jabar Pintar Digital
 */

const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');
const pool = require('../db/pool');
const dukcapilService = require('../services/dukcapil.service');
const sapawargaService = require('../services/sapawarga.service');
const auditTrailService = require('../services/audit_trail.service');
const integrasiDemoService = require('../services/integrasi_demo.service');

const router = express.Router();

/**
 * Middleware untuk Partner API Gateway yang diamankan dengan API Key JDS
 */
const requirePartnerApiKey = (requiredScope = null) => {
  return async (req, res, next) => {
    const authHeader = req.headers.authorization || req.headers['x-api-key'];
    if (!authHeader) {
      return res.status(401).json({
        success: false,
        error: 'UNAUTHORIZED_PARTNER',
        message: 'Header Authorization (Bearer API_KEY) atau X-API-Key wajib disertakan untuk mengakses API Mitra Pemda'
      });
    }

    const validation = await sapawargaService.validateApiKey(authHeader, requiredScope);
    if (!validation.isValid) {
      return res.status(403).json({
        success: false,
        error: 'FORBIDDEN_SCOPE',
        message: validation.reason,
        partner: validation.partnerName
      });
    }

    req.partner = {
      name: validation.partnerName,
      scopes: validation.scopes
    };
    next();
  };
};

// =======================================================================
// 1. DUKCAPIL KEMENDAGRI ADAPTER ENDPOINTS (Kepatuhan Permendagri 102/2019 & UU PDP)
// =======================================================================

// POST /api/integrasi/dukcapil/verify-nik - NIK Matching Web Service
router.post('/dukcapil/verify-nik', requireAuth, async (req, res) => {
  try {
    const { nik, nama, tanggal_lahir } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress || '127.0.0.1';
    const result = await dukcapilService.verifyNikMatching({ nik, nama, tanggal_lahir }, req.user, ipAddress);
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Error Dukcapil verify-nik:', err);
    res.status(400).json({ success: false, message: err.message });
  }
});

// POST /api/integrasi/dukcapil/verify-biometric - Biometric Face Recognition (Zero Data Hoarding)
router.post('/dukcapil/verify-biometric', requireAuth, async (req, res) => {
  try {
    const { nik, face_image_base64 } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress || '127.0.0.1';
    const result = await dukcapilService.verifyBiometricFace({ nik, face_image_base64 }, req.user, ipAddress);
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Error Dukcapil verify-biometric:', err);
    res.status(400).json({ success: false, message: err.message });
  }
});

// POST /api/integrasi/dukcapil/check-kematian - Registry Cek Kematian
router.post('/dukcapil/check-kematian', requireAuth, async (req, res) => {
  try {
    const { nik } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress || '127.0.0.1';
    const result = await dukcapilService.checkStatusKematian({ nik }, req.user, ipAddress);
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Error Dukcapil check-kematian:', err);
    res.status(400).json({ success: false, message: err.message });
  }
});

// GET /api/integrasi/dukcapil/logs - Audit Trail Log Verifikasi UU PDP
router.get('/dukcapil/logs', requireAuth, async (req, res) => {
  try {
    const { limit, nik } = req.query;
    const logs = await dukcapilService.getAuditLogs({ limit, nik });
    res.json({ success: true, data: logs });
  } catch (err) {
    console.error('Error fetching Dukcapil logs:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat log audit Dukcapil' });
  }
});

// =======================================================================
// 2. SAPAWARGA & SATU DATA JABAR INTERNAL MANAGEMENT ENDPOINTS
// =======================================================================

// POST /api/integrasi/sapawarga/sso - Exchange SSO Token dari Sapawarga Mobile
router.post('/sapawarga/sso', async (req, res) => {
  try {
    const { sso_token } = req.body;
    const result = await sapawargaService.handleSapawargaSSO(sso_token);
    if (req.session && result.user) {
      req.session.user = result.user;
    }
    res.json(result);
  } catch (err) {
    console.error('Error Sapawarga SSO:', err);
    res.status(400).json({ success: false, message: err.message });
  }
});

// GET /api/integrasi/partner/keys - Daftar Kredensial API Mitra (Admin Only)
router.get('/partner/keys', requireAuth, requireRole('superadmin', 'admin_kelurahan'), async (req, res) => {
  try {
    const keys = await sapawargaService.getPartnerKeys();
    res.json({ success: true, data: keys });
  } catch (err) {
    console.error('Error fetching partner keys:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat daftar kunci partner' });
  }
});

// POST /api/integrasi/partner/webhook/test - Trigger Test Webhook Dispatch
router.post('/partner/webhook/test', requireAuth, requireRole('superadmin', 'admin_kelurahan'), async (req, res) => {
  try {
    const { event_type, payload, target_partner } = req.body;
    const result = await sapawargaService.dispatchWebhookEvent(
      event_type || 'SURAT_APPROVED',
      payload || { test: true, timestamp: new Date().toISOString() },
      target_partner || 'SAPAWARGA_JABAR'
    );
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Error dispatching test webhook:', err);
    res.status(500).json({ success: false, message: 'Gagal mengirim webhook' });
  }
});

// GET /api/integrasi/partner/webhook/logs - Log Webhook Dispatcher
router.get('/partner/webhook/logs', requireAuth, async (req, res) => {
  try {
    const { limit } = req.query;
    const logs = await sapawargaService.getWebhookLogs(limit);
    res.json({ success: true, data: logs });
  } catch (err) {
    console.error('Error fetching webhook logs:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat log webhook' });
  }
});

// GET /api/integrasi/satudata/export - Export Satu Data Jabar Aggregated JSON (SDI Perpres 39/2019)
router.get('/satudata/export', requireAuth, async (req, res) => {
  try {
    const { kode_kota, download } = req.query;
    const payload = await sapawargaService.exportSatuDataJabarPayload(kode_kota || '32.72');

    // Perkaya dengan ringkasan cakupan IKD & metadata standar Satu Data Indonesia (Perpres 39/2019)
    let ikdAgg = { total_warga: 0, teraktivasi: 0, persentase: 0 };
    try {
      const [ikdRows] = await pool.query(`
        SELECT COUNT(*) AS total_warga,
               SUM(CASE WHEN status_ikd = 'TERAKTIVASI' THEN 1 ELSE 0 END) AS teraktivasi
        FROM warga
        WHERE status_kependudukan = 'Tetap'
      `);
      const tot = Number(ikdRows?.[0]?.total_warga || 0);
      const akt = Number(ikdRows?.[0]?.teraktivasi || 0);
      ikdAgg = {
        total_warga: tot,
        teraktivasi: akt,
        persentase: tot > 0 ? Number(((akt / tot) * 100).toFixed(1)) : 0
      };
    } catch (_err) {}

    const enriched = {
      ...payload,
      standar_sdi: {
        regulasi: 'Perpres No. 39 Tahun 2019 (Satu Data Indonesia)',
        portal_tujuan: 'SADA Jabar / Open Data Jabar (opendata.jabarprov.go.id)',
        walidata: 'Diskominfo Kota Sukabumi',
        kode_wilayah_kemendagri: kode_kota || '32.72',
        bebas_pii: true,
        exported_at: new Date().toISOString()
      },
      cakupan_ikd_agregat: ikdAgg
    };

    if (String(download) === '1') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="SADA_Jabar_SDI_Sukabumi_${new Date().toISOString().slice(0, 10)}.json"`);
      return res.send(JSON.stringify(enriched, null, 2));
    }

    res.json({ success: true, data: enriched });
  } catch (err) {
    console.error('Error generating Satu Data Jabar export:', err);
    res.status(500).json({ success: false, message: 'Gagal mengekspor data Satu Data Jabar' });
  }
});

// =======================================================================
// 2B. FASE 1: TRACKING CAKUPAN IKD (PERMENDAGRI 72/2022) & EKSPOR SIKS-NG / DTSEN
// =======================================================================

function resolveIntegrasiScope(user, query = {}) {
  const role = user?.role || 'warga';
  if (['superadmin', 'walikota'].includes(role)) {
    return { kelurahan: query.kelurahan || null, rw: query.rw || null, rt: query.rt || null };
  }
  if (role === 'camat') {
    return { kecamatan: user.kecamatan || null, kelurahan: query.kelurahan || null };
  }
  if (['lurah', 'admin_kelurahan', 'admin'].includes(role)) {
    return { kelurahan: user.kelurahan || 'Kebonjati', rw: query.rw || null, rt: query.rt || null };
  }
  if (['ketua_rw', 'admin_rw'].includes(role)) {
    return { kelurahan: user.kelurahan || 'Kebonjati', rw: user.rw || '001', rt: query.rt || null };
  }
  if (role === 'ketua_rt') {
    return { kelurahan: user.kelurahan || 'Kebonjati', rw: user.rw || '001', rt: user.rt || '001' };
  }
  return { kelurahan: user?.kelurahan || 'Kebonjati' };
}

// GET /api/integrasi/ikd/coverage - Cakupan Aktivasi IKD per RT/RW & Daftar Prioritas Jemput Bola
router.get('/ikd/coverage', requireAuth, async (req, res) => {
  try {
    const scope = resolveIntegrasiScope(req.session.user, req.query);
    let where = "WHERE status_kependudukan = 'Tetap' AND TIMESTAMPDIFF(YEAR, tanggal_lahir, CURDATE()) >= 17";
    const params = [];
    if (scope.kelurahan) {
      where += ' AND kelurahan = ?';
      params.push(scope.kelurahan);
    }
    if (scope.kecamatan) {
      where += ' AND kecamatan = ?';
      params.push(scope.kecamatan);
    }
    if (scope.rw) {
      where += ' AND rw = ?';
      params.push(scope.rw);
    }
    if (scope.rt) {
      where += ' AND rt = ?';
      params.push(scope.rt);
    }

    let summaryRow = { total_wajib_ktp: 0, teraktivasi: 0, belum: 0, terkendala: 0 };
    let perRtRows = [];
    let wargaList = [];

    try {
      const [sRows] = await pool.query(`
        SELECT
          COUNT(*) AS total_wajib_ktp,
          SUM(CASE WHEN COALESCE(status_ikd, 'BELUM') = 'TERAKTIVASI' THEN 1 ELSE 0 END) AS teraktivasi,
          SUM(CASE WHEN COALESCE(status_ikd, 'BELUM') = 'BELUM' THEN 1 ELSE 0 END) AS belum,
          SUM(CASE WHEN COALESCE(status_ikd, 'BELUM') = 'TERKENDALA' THEN 1 ELSE 0 END) AS terkendala
        FROM warga
        ${where}
      `, params);
      if (sRows && sRows[0]) summaryRow = sRows[0];

      const [rtRows] = await pool.query(`
        SELECT
          rw, rt,
          COUNT(*) AS total,
          SUM(CASE WHEN COALESCE(status_ikd, 'BELUM') = 'TERAKTIVASI' THEN 1 ELSE 0 END) AS teraktivasi,
          SUM(CASE WHEN COALESCE(status_ikd, 'BELUM') = 'BELUM' THEN 1 ELSE 0 END) AS belum,
          SUM(CASE WHEN COALESCE(status_ikd, 'BELUM') = 'TERKENDALA' THEN 1 ELSE 0 END) AS terkendala
        FROM warga
        ${where}
        GROUP BY rw, rt
        ORDER BY rw ASC, rt ASC
        LIMIT 30
      `, params);
      perRtRows = (rtRows || []).map(r => {
        const tot = Number(r.total || 0);
        const akt = Number(r.teraktivasi || 0);
        return {
          rw: r.rw,
          rt: r.rt,
          total: tot,
          teraktivasi: akt,
          belum: Number(r.belum || 0),
          terkendala: Number(r.terkendala || 0),
          persentase: tot > 0 ? Number(((akt / tot) * 100).toFixed(1)) : 0
        };
      });

      const [wRows] = await pool.query(`
        SELECT nik, nama, rt, rw, kelurahan,
               COALESCE(status_ikd, 'BELUM') AS status_ikd,
               ikd_verified_at
        FROM warga
        ${where}
        ORDER BY FIELD(COALESCE(status_ikd, 'BELUM'), 'TERKENDALA', 'BELUM', 'TERAKTIVASI'), rw ASC, rt ASC, nama ASC
        LIMIT 25
      `, params);
      wargaList = wRows || [];
    } catch (sqlErr) {
      console.warn('[Integrasi IKD] Query fallback note:', sqlErr.code || sqlErr.message);
    }

    const total = Number(summaryRow.total_wajib_ktp || 0);
    const teraktivasi = Number(summaryRow.teraktivasi || 0);
    const belum = Number(summaryRow.belum || 0);
    const terkendala = Number(summaryRow.terkendala || 0);

    return res.json({
      success: true,
      data: {
        scope,
        target_nasional_persen: 30,
        summary: {
          total_wajib_ktp: total,
          teraktivasi,
          belum,
          terkendala,
          persentase_cakupan: total > 0 ? Number(((teraktivasi / total) * 100).toFixed(1)) : 0
        },
        per_rt: perRtRows,
        warga_list: wargaList
      }
    });
  } catch (err) {
    console.error('Error fetching IKD coverage:', err);
    return res.status(500).json({ success: false, message: 'Gagal memuat data cakupan IKD.' });
  }
});

// PATCH /api/integrasi/ikd/warga/:nik - Perbarui Status Aktivasi IKD Warga (Admin/Lurah/RT/RW)
router.patch(
  '/ikd/warga/:nik',
  requireAuth,
  requireRole('superadmin', 'admin_kelurahan', 'admin', 'lurah', 'ketua_rw', 'admin_rw', 'ketua_rt'),
  async (req, res) => {
    try {
      const { nik } = req.params;
      const statusIkd = String(req.body?.status_ikd || '').toUpperCase();
      if (!['BELUM', 'TERAKTIVASI', 'TERKENDALA'].includes(statusIkd)) {
        return res.status(400).json({ success: false, message: 'Status IKD harus BELUM, TERAKTIVASI, atau TERKENDALA.' });
      }

      const verifiedExpr = statusIkd === 'TERAKTIVASI' ? 'NOW()' : 'NULL';
      const [result] = await pool.execute(
        `UPDATE warga SET status_ikd = ?, ikd_verified_at = ${verifiedExpr} WHERE nik = ?`,
        [statusIkd, nik]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({ success: false, message: 'Data warga dengan NIK tersebut tidak ditemukan.' });
      }

      auditTrailService.record({
        actor: req.session.user,
        action: 'UPDATE_STATUS_IKD',
        module: 'integrasi_ikd',
        targetId: nik,
        kodeKelurahan: req.session.user?.kode_kelurahan || null,
        summary: `Status IKD warga diperbarui menjadi ${statusIkd}`,
        ipAddress: req.ip
      }).catch(() => {});

      return res.json({
        success: true,
        message: `Status IKD berhasil diperbarui menjadi ${statusIkd}.`,
        data: { nik, status_ikd: statusIkd }
      });
    } catch (err) {
      console.error('Error updating IKD status:', err);
      return res.status(500).json({ success: false, message: 'Gagal memperbarui status IKD warga.' });
    }
  }
);

// GET /api/integrasi/perlinsos/siks-ng-export - Ekspor Format Siap-Unggah SIKS-NG / DTSEN (Perlinsos Kemensos)
router.get('/perlinsos/siks-ng-export', requireAuth, async (req, res) => {
  try {
    const scope = resolveIntegrasiScope(req.session.user, req.query);
    const format = String(req.query.format || 'json').toLowerCase();

    let where = 'WHERE COALESCE(dk.desil_saat_ini, dk.desil_usulan, 10) <= 4';
    const params = [];
    if (scope.kelurahan) {
      where += ' AND kk.kelurahan = ?';
      params.push(scope.kelurahan);
    }
    if (scope.kecamatan) {
      where += ' AND kk.kecamatan = ?';
      params.push(scope.kecamatan);
    }
    if (scope.rw) {
      where += ' AND kk.rw = ?';
      params.push(scope.rw);
    }
    if (scope.rt) {
      where += ' AND kk.rt = ?';
      params.push(scope.rt);
    }

    let rows = [];
    try {
      const [dbRows] = await pool.query(`
        SELECT
          kk.no_kk,
          COALESCE(w.nik, '-') AS nik_kepala_keluarga,
          kk.kepala_keluarga AS nama_kepala_keluarga,
          kk.kelurahan,
          kk.kecamatan,
          kk.rt,
          kk.rw,
          COALESCE(dk.desil_saat_ini, dk.desil_usulan) AS desil_dtsen,
          dk.status_verifikasi,
          COALESCE(bp.jenis_bansos, CASE WHEN COALESCE(dk.desil_saat_ini, dk.desil_usulan) <= 2 THEN 'PKH/BPNT' ELSE 'PBI-JK' END) AS jenis_bansos_usulan,
          COALESCE(w.status_ikd, 'BELUM') AS status_ikd,
          COALESCE(dk.sumber_air, '-') AS sumber_air,
          COALESCE(dk.jenis_sanitasi, '-') AS jenis_sanitasi,
          COALESCE(dk.pembuangan_limbah, '-') AS pembuangan_limbah
        FROM desil_keluarga dk
        JOIN kartu_keluarga kk ON dk.no_kk = kk.no_kk
        LEFT JOIN warga w ON w.no_kk = kk.no_kk AND w.status_hubungan_keluarga = 'Kepala Keluarga'
        LEFT JOIN bansos_pengajuan bp ON bp.no_kk = kk.no_kk
        ${where}
        GROUP BY kk.no_kk
        ORDER BY desil_dtsen ASC, kk.rw ASC, kk.rt ASC
        LIMIT 500
      `, params);
      rows = dbRows || [];
    } catch (sqlErr) {
      console.warn('[Perlinsos SIKS-NG Export] Query fallback note:', sqlErr.code || sqlErr.message);
    }

    if (format === 'csv') {
      const headers = [
        'NO_KK', 'NIK_KEPALA_KELUARGA', 'NAMA_KEPALA_KELUARGA', 'KELURAHAN', 'KECAMATAN',
        'RT', 'RW', 'DESIL_DTSEN', 'STATUS_VERIFIKASI', 'JENIS_BANSOS_USULAN',
        'STATUS_IKD', 'SUMBER_AIR', 'JENIS_SANITASI', 'PEMBUANGAN_LIMBAH'
      ];
      const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csvLines = [
        headers.join(','),
        ...rows.map(r => [
          r.no_kk, r.nik_kepala_keluarga, r.nama_kepala_keluarga, r.kelurahan, r.kecamatan,
          r.rt, r.rw, r.desil_dtsen, r.status_verifikasi, r.jenis_bansos_usulan,
          r.status_ikd, r.sumber_air, r.jenis_sanitasi, r.pembuangan_limbah
        ].map(escapeCsv).join(','))
      ];
      const slug = (scope.kelurahan || 'Kota_Sukabumi').replace(/\s+/g, '_');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="SIKS_NG_DTSEN_${slug}_${new Date().toISOString().slice(0, 10)}.csv"`);
      return res.send('\uFEFF' + csvLines.join('\r\n'));
    }

    return res.json({
      success: true,
      data: {
        scope,
        standar: 'DTSEN / SIKS-NG Kemensos RI (Desil 1-4)',
        total_kk_prioritas: rows.length,
        records: rows
      }
    });
  } catch (err) {
    console.error('Error exporting SIKS-NG DTSEN:', err);
    return res.status(500).json({ success: false, message: 'Gagal mengekspor data SIKS-NG / DTSEN.' });
  }
});

// =======================================================================
// 2C. DEMO SANDBOX INTEGRASI SISTEM (IKD · SIKS-NG · SADA JABAR · DUKCAPIL)
// =======================================================================

router.get('/demo-sandbox/status', requireAuth, async (req, res) => {
  try {
    const status = await integrasiDemoService.getIntegrasiDemoStatus();
    return res.json({ success: true, data: status });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Gagal memeriksa status Demo Integrasi.' });
  }
});

router.post(
  '/demo-sandbox/inject',
  requireAuth,
  requireRole('superadmin', 'admin_kelurahan', 'admin', 'lurah', 'camat', 'walikota'),
  async (req, res) => {
    try {
      const result = await integrasiDemoService.injectIntegrasiDemo(req.session.user);
      auditTrailService.record({
        actor: req.session.user,
        action: 'INTEGRASI_DEMO_INJECTED',
        module: 'integrasi_demo',
        targetId: req.session.user?.kode_kelurahan || 'platform',
        kodeKelurahan: req.session.user?.kode_kelurahan || null,
        summary: `Injeksi Demo Integrasi (${result.totalRecords} record aktif: IKD, SIKS-NG, SADA Jabar)`,
        ipAddress: req.ip
      }).catch(() => {});
      return res.json({
        success: true,
        message: `Percobaan Injeksi Demo Integrasi Selesai! (${result.totalRecords} record demo aktif)`,
        data: result
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'Gagal menginjeksi Demo Integrasi.' });
    }
  }
);

router.delete(
  '/demo-sandbox/purge',
  requireAuth,
  requireRole('superadmin', 'admin_kelurahan', 'admin', 'lurah', 'camat', 'walikota'),
  async (req, res) => {
    try {
      const result = await integrasiDemoService.purgeIntegrasiDemo();
      auditTrailService.record({
        actor: req.session.user,
        action: 'INTEGRASI_DEMO_PURGED',
        module: 'integrasi_demo',
        targetId: req.session.user?.kode_kelurahan || 'platform',
        kodeKelurahan: req.session.user?.kode_kelurahan || null,
        summary: `Pembersihan Demo Integrasi (${result.totalDeleted} record bertag [INTEGRASI_DEMO] dihapus)`,
        ipAddress: req.ip
      }).catch(() => {});
      return res.json({
        success: true,
        message: `Hapus Data Demo Integrasi Selesai! ${result.totalDeleted} record demo dibersihkan, data warga riil 100% aman.`,
        data: result
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'Gagal membersihkan Demo Integrasi.' });
    }
  }
);

// =======================================================================
// 3. PARTNER GATEWAY (Protected by Bearer API Key & Scopes)
// =======================================================================
const partnerRouter = express.Router();

// GET /sapawarga/surat/status/:nik
partnerRouter.get('/sapawarga/surat/status/:nik', requirePartnerApiKey('read:surat'), async (req, res) => {
  try {
    const { nik } = req.params;
    const records = await sapawargaService.getSuratStatusForSapawarga(nik);
    res.json({
      success: true,
      partner: req.partner.name,
      nik,
      data: records
    });
  } catch (err) {
    console.error('Partner gateway error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /sapawarga/bansos/status/:nik
partnerRouter.get('/sapawarga/bansos/status/:nik', requirePartnerApiKey('read:bansos'), async (req, res) => {
  try {
    const { nik } = req.params;
    const records = await sapawargaService.getBansosStatusForSapawarga(nik);
    res.json({
      success: true,
      partner: req.partner.name,
      nik,
      data: records
    });
  } catch (err) {
    console.error('Partner gateway error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /satudata/demography-aggregate
partnerRouter.get('/satudata/demography-aggregate', requirePartnerApiKey('read:demography_aggregate'), async (req, res) => {
  try {
    const { kode_kota } = req.query;
    const payload = await sapawargaService.exportSatuDataJabarPayload(kode_kota || '32.72');
    res.json({
      success: true,
      partner: req.partner.name,
      data: payload
    });
  } catch (err) {
    console.error('Partner gateway error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /satudata/push
partnerRouter.post('/satudata/push', requirePartnerApiKey('push:satudata'), async (req, res) => {
  try {
    const payload = await sapawargaService.exportSatuDataJabarPayload('32.72');
    const webhookLog = await sapawargaService.dispatchWebhookEvent('DESIL_UPDATED', {
      source: 'PORTAL_SATUDATA_PUSH',
      checksum: payload.metadata.checksum,
      total_kelurahan: payload.ringkasan_kota.total_kelurahan
    }, 'SATU_DATA_JABAR');

    res.json({
      success: true,
      message: 'Sinkronisasi paket data Satu Data Jabar berhasil dieksekusi',
      batch_id: webhookLog.id,
      timestamp: webhookLog.created_at,
      metadata: payload.metadata
    });
  } catch (err) {
    console.error('Partner gateway error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Mount partnerRouter under /v1/partner on main router
router.use('/v1/partner', partnerRouter);

module.exports = router;
module.exports.partnerRouter = partnerRouter;
module.exports.requirePartnerApiKey = requirePartnerApiKey;
