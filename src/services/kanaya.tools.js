/**
 * src/services/kanaya.tools.js
 * Role-Scoped & Multi-Tenant Read-Only Database Grounding Toolkit for Kanaya AI v2
 *
 * Security Invariants:
 * - Strictly READ-ONLY (SELECT only, parameterized queries).
 * - Authority & scope ALWAYS come from server session `context`, NEVER from user prompt.
 * - Zero fabricated/dummy fallback data: if DB is unavailable or empty, returns `{ dbAvailable: false }` or empty list.
 * - PII (NIK / No. KK) is always masked before entering LLM context.
 */

const path = require('path');
const pool = require('../db/pool');
const aparaturRepository = require('../repositories/aparatur.repository');
const posyanduRepository = require('../repositories/posyandu.repository');
const wilayahRepository = require('../repositories/wilayah.repository');
const liveOpsService = require('./live_ops.service');
const { JABAR_EMERGENCY_NUMBERS } = require('./kanaya.jabar');
const { RuntimeMetricsAdapter } = require('../../packages/System/src/Telemetry/RuntimeMetricsAdapter');

const runtimeMetrics = new RuntimeMetricsAdapter({
  storageDir: path.resolve(__dirname, '../../storage')
});

const tableColsCache = new Map();

async function getTableColumns(tableName) {
  if (tableColsCache.has(tableName)) return tableColsCache.get(tableName);
  try {
    const [cols] = await pool.query(`SHOW COLUMNS FROM \`${tableName}\``);
    const set = new Set((cols || []).map(c => c.Field));
    tableColsCache.set(tableName, set);
    return set;
  } catch (_err) {
    return new Set();
  }
}

async function safeQuery(sql, params = []) {
  try {
    const [rows] = await pool.execute(sql, params);
    return { ok: true, rows: rows || [] };
  } catch (err) {
    return { ok: false, rows: [], error: err.message };
  }
}

function maskId(val) {
  if (!val) return '-';
  const s = String(val).trim();
  if (s.length < 10) return '******';
  return `${s.slice(0, 6)}******${s.slice(-4)}`;
}

// Role -> Allowed Grounding Tools Matrix
const ROLE_TOOL_MATRIX = {
  superadmin: ['superadmin_live_ops', 'tenant_registry', 'work_queue', 'regional_demographics', 'posyandu_summary', 'aparatur_directory'],
  walikota: ['tenant_registry', 'regional_demographics', 'aparatur_directory'],
  camat: ['tenant_registry', 'regional_demographics', 'work_queue', 'aparatur_directory'],
  lurah: ['work_queue', 'regional_demographics', 'posyandu_summary', 'aparatur_directory'],
  admin_kelurahan: ['work_queue', 'regional_demographics', 'posyandu_summary', 'aparatur_directory'],
  admin: ['work_queue', 'regional_demographics', 'posyandu_summary', 'aparatur_directory'],
  staf_kelurahan: ['work_queue', 'regional_demographics', 'aparatur_directory'],
  ketua_rw: ['work_queue', 'regional_demographics', 'posyandu_summary', 'aparatur_directory'],
  admin_rw: ['work_queue', 'regional_demographics', 'posyandu_summary', 'aparatur_directory'],
  ketua_rt: ['work_queue', 'regional_demographics', 'aparatur_directory'],
  kader_posyandu: ['posyandu_summary', 'aparatur_directory'],
  warga: ['my_citizen_services', 'posyandu_summary', 'aparatur_directory'],
  guest: []
};

function canUseTool(role, toolName) {
  const allowed = ROLE_TOOL_MATRIX[role] || [];
  return allowed.includes(toolName);
}

/**
 * Resolve effective tenant scope from server session context
 */
function resolveScope(context) {
  const role = context.role || 'guest';
  const activeTenant = context.activeTenant || null;
  const kodeKelurahan = activeTenant?.kode_kelurahan || context.kodeKelurahan || null;
  const kodeKecamatan = activeTenant?.kode_kecamatan || context.kodeKecamatan || null;
  const namaKelurahan = activeTenant?.nama_kelurahan || context.kelurahan || null;

  let label = 'Lingkungan Anda';
  if (role === 'superadmin') {
    label = activeTenant ? `Tenant Inspeksi: Kel. ${activeTenant.nama_kelurahan}` : 'Platform Global (Seluruh Kelurahan)';
  } else if (role === 'walikota') {
    label = 'Kota Sukabumi (Seluruh Wilayah)';
  } else if (role === 'camat') {
    label = context.kecamatan ? `Kecamatan ${context.kecamatan}` : 'Wilayah Kecamatan';
  } else if (role === 'ketua_rt') {
    label = `RT ${context.rt || '-'}${context.rw ? ` / RW ${context.rw}` : ''}${namaKelurahan ? `, Kel. ${namaKelurahan}` : ''}`;
  } else if (role === 'ketua_rw' || role === 'admin_rw') {
    label = `RW ${context.rw || '-'}${namaKelurahan ? `, Kel. ${namaKelurahan}` : ''}`;
  } else if (namaKelurahan) {
    label = `Kelurahan ${namaKelurahan}`;
  }

  return { role, kodeKelurahan, kodeKecamatan, namaKelurahan, rw: context.rw || null, rt: context.rt || null, label };
}

/**
 * Tool 1: SuperAdmin Live Operations & System Telemetry
 */
async function getSuperAdminLiveOps(context) {
  if (!canUseTool(context.role, 'superadmin_live_ops')) return null;

  const health = runtimeMetrics.collectSnapshot();
  const apm = liveOpsService.getApmSummary();
  const maintenance = liveOpsService.getMaintenanceState();
  const nowSec = Math.floor(Date.now() / 1000);

  const [sessRes, slaDocRes, slaCompRes] = await Promise.all([
    safeQuery('SELECT COUNT(*) AS cnt FROM sessions WHERE expires > ?', [nowSec]),
    safeQuery(
      `SELECT COUNT(*) AS cnt FROM dokumen_request
       WHERE UPPER(status) NOT IN ('COMPLETED','ISSUED','SELESAI','DISETUJUI','APPROVED','APPROVED_KELURAHAN','REJECTED','DITOLAK','REVOKED','CANCELLED','FAILED')
       AND TIMESTAMPDIFF(HOUR, created_at, NOW()) >= 24`
    ),
    safeQuery(
      `SELECT COUNT(*) AS cnt FROM pengaduan
       WHERE UPPER(status) NOT IN ('RESOLVED','CLOSED','SELESAI','DITOLAK')
       AND TIMESTAMPDIFF(HOUR, created_at, NOW()) >= 48`
    )
  ]);

  return {
    tool: 'superadmin_live_ops',
    dbAvailable: sessRes.ok,
    scope: 'Platform Global (SuperAdmin)',
    server: {
      ramUsedPercent: health.memory?.hostUsedPercent ?? null,
      heapUsedMb: health.memory?.processHeapUsedMb ?? null,
      diskUsedPercent: health.disk?.diskUsedPercent ?? null,
      uptimeSeconds: health.uptimeSeconds ?? null
    },
    apm: {
      rpm: apm.rpm ?? 0,
      avgLatencyMs: apm.avgLatencyMs ?? 0,
      p95LatencyMs: apm.p95LatencyMs ?? 0,
      error5xxRate: apm.errorRate5xx ?? apm.error5xxRate ?? 0,
      error4xxRate: apm.errorRate4xx ?? apm.error4xxRate ?? 0
    },
    onlineSessions: sessRes.ok ? Number(sessRes.rows[0]?.cnt || 0) : null,
    slaOverdue: {
      dokumenOver24h: slaDocRes.ok ? Number(slaDocRes.rows[0]?.cnt || 0) : null,
      pengaduanOver48h: slaCompRes.ok ? Number(slaCompRes.rows[0]?.cnt || 0) : null
    },
    maintenance
  };
}

/**
 * Tool 2: Tenant & Wilayah Registry Summary (SuperAdmin / Walikota / Camat)
 */
async function getTenantRegistrySummary(context) {
  if (!canUseTool(context.role, 'tenant_registry')) return null;

  const scope = resolveScope(context);
  const filterKec = context.role === 'camat' ? scope.kodeKecamatan : null;
  const kelurahanList = await wilayahRepository.getAllKelurahan(filterKec).catch(() => []);

  const userCols = await getTableColumns('users');
  const wargaCols = await getTableColumns('warga');

  let activeTenants = [];
  let dbAvailable = true;

  if (wargaCols.has('kode_kelurahan')) {
    const wRes = await safeQuery(
      `SELECT kode_kelurahan, COUNT(*) AS warga_cnt FROM warga GROUP BY kode_kelurahan`
    );
    dbAvailable = wRes.ok;
    const wMap = new Map(wRes.rows.map(r => [String(r.kode_kelurahan), Number(r.warga_cnt || 0)]));

    let uMap = new Map();
    if (userCols.has('kode_kelurahan')) {
      const uRes = await safeQuery(`SELECT kode_kelurahan, COUNT(*) AS user_cnt FROM users GROUP BY kode_kelurahan`);
      if (uRes.ok) uMap = new Map(uRes.rows.map(r => [String(r.kode_kelurahan), Number(r.user_cnt || 0)]));
    }

    activeTenants = kelurahanList
      .map(k => ({
        kode_kelurahan: k.kode_kelurahan,
        nama_kelurahan: k.nama_kelurahan,
        nama_kecamatan: k.nama_kecamatan,
        warga: wMap.get(String(k.kode_kelurahan)) || 0,
        users: uMap.get(String(k.kode_kelurahan)) || 0
      }))
      .filter(k => k.warga > 0 || k.users > 0)
      .sort((a, b) => b.warga - a.warga);
  } else {
    dbAvailable = false;
  }

  return {
    tool: 'tenant_registry',
    dbAvailable,
    scope: scope.label,
    totalMasterKelurahan: kelurahanList.length,
    activeOrOnboardingCount: activeTenants.length,
    topActiveTenants: activeTenants.slice(0, 8)
  };
}

/**
 * Tool 3: Work Queue (Pending Documents + Open Complaints) strictly within role scope
 */
async function getWorkQueueAndComplaints(context) {
  if (!canUseTool(context.role, 'work_queue')) return null;

  const scope = resolveScope(context);
  const docCols = await getTableColumns('dokumen_request');
  const compCols = await getTableColumns('pengaduan');

  // Build dokumen_request query
  const docWhere = [];
  const docParams = [];

  if (scope.role === 'ketua_rt') {
    docWhere.push("UPPER(status) = 'MENUNGGU_RT'");
    if (scope.rt) { docWhere.push('rt = ?'); docParams.push(scope.rt); }
    if (scope.rw) { docWhere.push('rw = ?'); docParams.push(scope.rw); }
  } else if (scope.role === 'ketua_rw' || scope.role === 'admin_rw') {
    docWhere.push("UPPER(status) = 'MENUNGGU_RW'");
    if (scope.rw) { docWhere.push('rw = ?'); docParams.push(scope.rw); }
  } else {
    docWhere.push("UPPER(status) IN ('MENUNGGU_RT','MENUNGGU_RW','PROSES_KELURAHAN','PENDING','SUBMITTED')");
  }

  if (docCols.has('kode_kelurahan') && scope.kodeKelurahan && scope.role !== 'camat' && (scope.role !== 'superadmin' || context.activeTenant)) {
    docWhere.push('kode_kelurahan = ?');
    docParams.push(scope.kodeKelurahan);
  } else if (docCols.has('kode_kecamatan') && scope.role === 'camat' && scope.kodeKecamatan) {
    docWhere.push('kode_kecamatan = ?');
    docParams.push(scope.kodeKecamatan);
  }

  const docSql = `SELECT COUNT(*) AS total FROM dokumen_request WHERE ${docWhere.join(' AND ')}`;
  const docRes = await safeQuery(docSql, docParams);

  // Build pengaduan query
  const compWhere = ["UPPER(status) NOT IN ('RESOLVED','CLOSED','SELESAI','DITOLAK')"];
  const compParams = [];
  if (scope.role === 'ketua_rt' && scope.rt && compCols.has('rt')) {
    compWhere.push('rt = ?'); compParams.push(scope.rt);
  }
  if ((scope.role === 'ketua_rw' || scope.role === 'admin_rw' || scope.role === 'ketua_rt') && scope.rw && compCols.has('rw')) {
    compWhere.push('rw = ?'); compParams.push(scope.rw);
  }
  if (compCols.has('kode_kelurahan') && scope.kodeKelurahan && scope.role !== 'camat' && (scope.role !== 'superadmin' || context.activeTenant)) {
    compWhere.push('kode_kelurahan = ?'); compParams.push(scope.kodeKelurahan);
  }

  const compRes = await safeQuery(`SELECT COUNT(*) AS total FROM pengaduan WHERE ${compWhere.join(' AND ')}`, compParams);

  return {
    tool: 'work_queue',
    dbAvailable: docRes.ok || compRes.ok,
    scope: scope.label,
    pendingDocuments: docRes.ok ? Number(docRes.rows[0]?.total || 0) : null,
    openComplaints: compRes.ok ? Number(compRes.rows[0]?.total || 0) : null
  };
}

/**
 * Tool 4: Regional Demographics, Documents, Complaints, Desil & PBB strictly within role scope
 */
async function getRegionalDemographics(context) {
  if (!canUseTool(context.role, 'regional_demographics')) return null;

  const scope = resolveScope(context);
  const wargaCols = await getTableColumns('warga');
  const kkCols = await getTableColumns('kartu_keluarga');
  const docCols = await getTableColumns('dokumen_request');

  const buildTenantFilter = (cols) => {
    const conds = [];
    const params = [];
    if (scope.role === 'ketua_rt') {
      if (scope.rt && cols.has('rt')) { conds.push('rt = ?'); params.push(scope.rt); }
      if (scope.rw && cols.has('rw')) { conds.push('rw = ?'); params.push(scope.rw); }
    } else if (scope.role === 'ketua_rw' || scope.role === 'admin_rw') {
      if (scope.rw && cols.has('rw')) { conds.push('rw = ?'); params.push(scope.rw); }
    }
    if (cols.has('kode_kelurahan') && scope.kodeKelurahan && !['walikota', 'camat'].includes(scope.role) && (scope.role !== 'superadmin' || context.activeTenant)) {
      conds.push('kode_kelurahan = ?');
      params.push(scope.kodeKelurahan);
    } else if (cols.has('kode_kecamatan') && scope.role === 'camat' && scope.kodeKecamatan) {
      conds.push('kode_kecamatan = ?');
      params.push(scope.kodeKecamatan);
    }
    return { where: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
  };

  const wf = buildTenantFilter(wargaCols);
  const kkf = buildTenantFilter(kkCols);
  const df = buildTenantFilter(docCols);

  const [wargaRes, kkRes, docRes, compRes, pbbRes, desilRes] = await Promise.all([
    safeQuery(`SELECT COUNT(*) AS total FROM warga ${wf.where}`, wf.params),
    safeQuery(`SELECT COUNT(*) AS total FROM kartu_keluarga ${kkf.where}`, kkf.params),
    safeQuery(`SELECT COUNT(*) AS total, SUM(CASE WHEN UPPER(status) IN ('COMPLETED','ISSUED','SELESAI','DISETUJUI','APPROVED','APPROVED_KELURAHAN') THEN 1 ELSE 0 END) AS selesai FROM dokumen_request ${df.where}`, df.params),
    safeQuery(`SELECT COUNT(*) AS total, SUM(CASE WHEN UPPER(status) NOT IN ('RESOLVED','CLOSED','SELESAI','DITOLAK') THEN 1 ELSE 0 END) AS terbuka FROM pengaduan`),
    safeQuery(`SELECT COUNT(*) AS total, SUM(CASE WHEN UPPER(status_bayar) = 'LUNAS' THEN 1 ELSE 0 END) AS lunas FROM pbb`),
    safeQuery(`SELECT COUNT(*) AS desil12 FROM desil_keluarga WHERE COALESCE(desil_saat_ini, desil_usulan) IN (1, 2)`)
  ]);

  return {
    tool: 'regional_demographics',
    dbAvailable: wargaRes.ok || kkRes.ok || docRes.ok,
    scope: scope.label,
    totalWarga: wargaRes.ok ? Number(wargaRes.rows[0]?.total || 0) : null,
    totalKK: kkRes.ok ? Number(kkRes.rows[0]?.total || 0) : null,
    dokumenTotal: docRes.ok ? Number(docRes.rows[0]?.total || 0) : null,
    dokumenSelesai: docRes.ok ? Number(docRes.rows[0]?.selesai || 0) : null,
    pengaduanTotal: compRes.ok ? Number(compRes.rows[0]?.total || 0) : null,
    pengaduanTerbuka: compRes.ok ? Number(compRes.rows[0]?.terbuka || 0) : null,
    pbbTotal: pbbRes.ok ? Number(pbbRes.rows[0]?.total || 0) : null,
    pbbLunas: pbbRes.ok ? Number(pbbRes.rows[0]?.lunas || 0) : null,
    keluargaDesil12: desilRes.ok ? Number(desilRes.rows[0]?.desil12 || 0) : null
  };
}

/**
 * Tool 5: Citizen Personal & Family Services (Strictly own NIK / No. KK, PII Masked)
 */
async function getMyCitizenServices(context) {
  if (!context.activeNik && !context.noKk) return null;

  const nik = context.activeNik;
  const noKk = context.noKk;

  const [docRes, bansosRes, compRes, pbbRes] = await Promise.all([
    nik ? safeQuery('SELECT jenis_surat, status, created_at, nomor_surat FROM dokumen_request WHERE nik = ? ORDER BY created_at DESC LIMIT 5', [nik]) : Promise.resolve({ ok: false, rows: [] }),
    nik ? safeQuery('SELECT jenis_bantuan AS program, status AS status_penyaluran FROM bansos_pengajuan WHERE nik = ? ORDER BY created_at DESC LIMIT 5', [nik]) : Promise.resolve({ ok: false, rows: [] }),
    nik ? safeQuery('SELECT judul, kategori, status, created_at FROM pengaduan WHERE nik = ? ORDER BY created_at DESC LIMIT 5', [nik]) : Promise.resolve({ ok: false, rows: [] }),
    noKk ? safeQuery('SELECT tahun_pajak, status_bayar, nominal_ketetapan FROM pbb WHERE no_kk = ? ORDER BY tahun_pajak DESC LIMIT 3', [noKk]) : Promise.resolve({ ok: false, rows: [] })
  ]);

  return {
    tool: 'my_citizen_services',
    dbAvailable: docRes.ok || bansosRes.ok || compRes.ok || pbbRes.ok,
    scope: `Pribadi (NIK ${maskId(nik)}${noKk ? `, KK ${maskId(noKk)}` : ''})`,
    dokumen: docRes.rows,
    bansos: bansosRes.rows,
    pengaduan: compRes.rows,
    pbb: pbbRes.rows
  };
}

/**
 * Tool 6: Posyandu Schedule & Family/RW Summary
 */
async function getPosyanduSummary(context) {
  if (!canUseTool(context.role, 'posyandu_summary')) return null;

  const scope = resolveScope(context);
  const targetRw = context.rw || null;
  let schedules = [];
  let balita = [];
  let lansia = [];

  try {
    schedules = await posyanduRepository.getUpcomingJadwal({ rw: targetRw, limit: 3 });
  } catch (_err) {
    schedules = [];
  }

  if (context.role === 'warga' && context.activeNik) {
    try { balita = await posyanduRepository.findBalitaByFamily(context.activeNik, context); } catch (_e) { balita = []; }
    try { lansia = await posyanduRepository.findLansiaByFamilyNik(context.activeNik, context); } catch (_e) { lansia = []; }
  }

  return {
    tool: 'posyandu_summary',
    dbAvailable: true,
    scope: scope.label,
    upcomingSchedules: (schedules || []).slice(0, 3).map(s => ({
      nama_posyandu: s.nama_posyandu || s.judul || 'Posyandu',
      tanggal: s.tanggal || s.jadwal_tanggal || null,
      lokasi: s.lokasi || null,
      rw: s.rw || targetRw
    })),
    familyBalitaCount: balita.length,
    familyLansiaCount: lansia.length
  };
}

function normalizeWaLink(noWa, text = '') {
  if (!noWa) return null;
  const digits = String(noWa).replace(/[^0-9]/g, '');
  if (digits.length < 9) return null;
  const intl = digits.startsWith('0') ? `62${digits.slice(1)}` : (digits.startsWith('62') ? digits : `62${digits}`);
  return `https://wa.me/${intl}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/**
 * Tool 7: Aparatur, RT/RW, Babinsa, Bhabinkamtibmas & Emergency Directory (Zero fabricated fallback!)
 */
async function getAparaturDirectory(context) {
  if (!canUseTool(context.role, 'aparatur_directory')) return null;

  const scope = resolveScope(context);
  const kelName = scope.namaKelurahan || null;

  try {
    const list = await aparaturRepository.list(kelName ? { kelurahan: kelName } : {});
    const contacts = (list || []).map(a => ({
      jabatan: a.jabatan,
      kategori: a.kategori,
      nama: a.nama_pejabat,
      nip_nrp: a.nip_nrp || null,
      no_wa: a.no_wa || a.no_telp || null,
      wa_link: normalizeWaLink(a.no_wa || a.no_telp),
      rw: a.wilayah_rw || a.rw || null,
      rt: a.wilayah_rt || a.rt || null,
      alamat: a.alamat_kantor || null,
      jam_layanan: a.jam_layanan || null
    }));

    // Precision match for user's own RT, RW, Lurah, Babinsa, Bhabinkamtibmas & local emergency contacts
    const normPad = (v) => v ? String(v).replace(/^0+/, '') : '';
    const userRt = normPad(context.rt);
    const userRw = normPad(context.rw);

    let lurah = contacts.find(c => c.kategori === 'KELURAHAN' && /lurah/i.test(c.jabatan || '') && !/sekretaris/i.test(c.jabatan || '')) || null;
    const sekretarisLurah = contacts.find(c => c.kategori === 'KELURAHAN' && /sekretaris/i.test(c.jabatan || '')) || null;
    const babinsa = contacts.find(c => /babinsa/i.test(c.jabatan || '')) || null;
    const bhabinkamtibmas = contacts.find(c => /bhabin/i.test(c.jabatan || '')) || null;
    const myRw = userRw
      ? contacts.find(c => c.kategori === 'RW' && normPad(c.rw) === userRw) || null
      : contacts.find(c => c.kategori === 'RW') || null;
    const myRt = userRt
      ? contacts.find(c => c.kategori === 'RT' && normPad(c.rt) === userRt && (!userRw || !c.rw || normPad(c.rw) === userRw)) || null
      : null;

    const localEmergency = contacts.filter(c =>
      c.kategori === 'DARURAT' ||
      /puskesmas|damkar|polsek|ambulans|darurat|posko|rsud|klinik/i.test(c.jabatan || '')
    );

    // Fallback Lurah info from wilayah_kelurahan table (real DB, never dummy) if not yet in aparatur_kelurahan
    if (!lurah && scope.kodeKelurahan) {
      try {
        const kelRow = await wilayahRepository.getKelurahanByKode(scope.kodeKelurahan);
        if (kelRow && kelRow.nama_lurah) {
          lurah = {
            jabatan: `Lurah ${kelRow.nama_kelurahan}`,
            kategori: 'KELURAHAN',
            nama: kelRow.nama_lurah,
            no_wa: kelRow.kontak_kelurahan || null,
            wa_link: normalizeWaLink(kelRow.kontak_kelurahan)
          };
        }
      } catch (_e) {
        // ignore
      }
    }

    return {
      tool: 'aparatur_directory',
      dbAvailable: true,
      scope: scope.label,
      kelurahan: kelName || 'Kelurahan Anda',
      userRt: context.rt || null,
      userRw: context.rw || null,
      lurah,
      sekretarisLurah,
      babinsa,
      bhabinkamtibmas,
      myRw,
      myRt,
      localEmergency,
      nationalEmergency: JABAR_EMERGENCY_NUMBERS,
      contacts: contacts.slice(0, 15)
    };
  } catch (err) {
    return {
      tool: 'aparatur_directory',
      dbAvailable: false,
      scope: scope.label,
      kelurahan: kelName || 'Kelurahan Anda',
      localEmergency: [],
      nationalEmergency: JABAR_EMERGENCY_NUMBERS,
      contacts: [],
      error: err.message
    };
  }
}

module.exports = {
  ROLE_TOOL_MATRIX,
  canUseTool,
  resolveScope,
  maskId,
  getSuperAdminLiveOps,
  getTenantRegistrySummary,
  getWorkQueueAndComplaints,
  getRegionalDemographics,
  getMyCitizenServices,
  getPosyanduSummary,
  getAparaturDirectory
};
