/**
 * src/services/integrasi_demo.service.js
 * Demo Sandbox Khusus Integrasi Sistem (IKD · Perlinsos/SIKS-NG · SADA Jabar · Dukcapil)
 *
 * Prinsip Keamanan:
 * - Seluruh record demo integrasi ditandai deterministik dengan:
 *     - no_kk prefix: 980001... (16 digit, terpisah dari warga riil 3272... & demo kelurahan 99...)
 *     - nik prefix  : 980001... (16 digit)
 *     - tag teks    : [INTEGRASI_DEMO]
 * - Operasi PURGE hanya menghapus data bertag 980001% / [INTEGRASI_DEMO],
 *   sehingga 100% AMAN dan tidak menyentuh data warga riil maupun akun pejabat.
 */

const pool = require('../db/pool');
const dukcapilService = require('./dukcapil.service');
const sapawargaService = require('./sapawarga.service');

const KK_PREFIX = '980001';
const NIK_PREFIX = '980001';
const TAG = '[INTEGRASI_DEMO]';

async function safeCount(sql, params) {
  try {
    const [rows] = await pool.query(sql, params);
    return Number(rows?.[0]?.total || 0);
  } catch (_err) {
    return 0;
  }
}

async function getIntegrasiDemoStatus() {
  const [kk, warga, ikdAktif, desil, bansos] = await Promise.all([
    safeCount('SELECT COUNT(*) AS total FROM kartu_keluarga WHERE no_kk LIKE ?', [`${KK_PREFIX}%`]),
    safeCount('SELECT COUNT(*) AS total FROM warga WHERE nik LIKE ?', [`${NIK_PREFIX}%`]),
    safeCount("SELECT COUNT(*) AS total FROM warga WHERE nik LIKE ? AND status_ikd = 'TERAKTIVASI'", [`${NIK_PREFIX}%`]),
    safeCount('SELECT COUNT(*) AS total FROM desil_keluarga WHERE no_kk LIKE ?', [`${KK_PREFIX}%`]),
    safeCount('SELECT COUNT(*) AS total FROM bansos_pengajuan WHERE nik_penerima LIKE ?', [`${NIK_PREFIX}%`])
  ]);

  const totalRecords = kk + warga + desil + bansos;
  return {
    hasDemoData: totalRecords > 0,
    totalRecords,
    markerTag: TAG,
    counts: { kk, warga, ikdAktif, desil, bansos }
  };
}

async function injectIntegrasiDemo(user = {}) {
  const kel = user?.kelurahan || 'Kebonjati';
  const kec = user?.kecamatan || 'Cikole';
  const warnings = [];

  const families = [
    { idx: '01', rt: '001', rw: '001', head: 'Dadan Supriadi', wife: 'Neng Yeti', desil: 1, bansos: 'PKH', ikdHead: 'TERAKTIVASI', ikdWife: 'TERAKTIVASI' },
    { idx: '02', rt: '001', rw: '001', head: 'Wawan Setiawan', wife: 'Tati Rohaeti', desil: 2, bansos: 'BPNT', ikdHead: 'TERAKTIVASI', ikdWife: 'BELUM' },
    { idx: '03', rt: '002', rw: '001', head: 'Cecep Hermawan', wife: 'Ema Suryani', desil: 3, bansos: 'BPNT', ikdHead: 'TERKENDALA', ikdWife: 'TERAKTIVASI' },
    { idx: '04', rt: '002', rw: '002', head: 'H. Ending Sutisna', wife: 'Hj. Kokom Komariah', desil: 4, bansos: null, ikdHead: 'TERAKTIVASI', ikdWife: 'TERAKTIVASI' }
  ];

  let kkInserted = 0;
  let wargaInserted = 0;
  let desilInserted = 0;
  let bansosInserted = 0;

  for (const f of families) {
    const noKk = `${KK_PREFIX}00000000${f.idx}`;
    const nikHead = `${NIK_PREFIX}00000100${f.idx}`;
    const nikWife = `${NIK_PREFIX}00000200${f.idx}`;
    const alamat = `Jl. Integrasi ${kel} No. ${Number(f.idx) * 11} RT ${f.rt}/RW ${f.rw} ${TAG}`;

    // 1. Kartu Keluarga
    try {
      const [resKk] = await pool.execute(
        `INSERT IGNORE INTO kartu_keluarga
          (no_kk, kepala_keluarga, alamat, rt, rw, kelurahan, kecamatan, kota, provinsi)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Kota Sukabumi', 'Jawa Barat')`,
        [noKk, f.head, alamat, f.rt, f.rw, kel, kec]
      );
      if (resKk.affectedRows > 0) kkInserted += 1;
    } catch (err) {
      warnings.push(`kk:${err.code || err.message}`);
    }

    // 2. Warga Wajib KTP + Status IKD
    const members = [
      { nik: nikHead, nama: f.head, jk: 'L', dob: '1983-04-12', hub: 'Kepala Keluarga', job: 'Wiraswasta', ikd: f.ikdHead },
      { nik: nikWife, nama: f.wife, jk: 'P', dob: '1986-08-21', hub: 'Istri', job: 'Mengurus Rumah Tangga', ikd: f.ikdWife }
    ];

    for (const m of members) {
      try {
        const [resW] = await pool.execute(
          `INSERT IGNORE INTO warga
            (nik, no_kk, nama, jenis_kelamin, tempat_lahir, tanggal_lahir, agama, pendidikan_terakhir,
             pekerjaan, status_perkawinan, status_hubungan_keluarga, golongan_darah, alamat, rt, rw,
             kelurahan, kecamatan, kota, status_kependudukan)
           VALUES (?, ?, ?, ?, 'Sukabumi', ?, 'Islam', 'SMA/SMK', ?, 'Kawin', ?, 'O', ?, ?, ?, ?, ?, 'Kota Sukabumi', 'Tetap')`,
          [m.nik, noKk, m.nama, m.jk, m.dob, m.job, m.hub, alamat, f.rt, f.rw, kel, kec]
        );
        if (resW.affectedRows > 0) wargaInserted += 1;

        // Set status_ikd secara eksplisit (aman jika kolom sudah ada)
        try {
          const verifiedExpr = m.ikd === 'TERAKTIVASI' ? 'NOW()' : 'NULL';
          await pool.execute(
            `UPDATE warga SET status_ikd = ?, ikd_verified_at = ${verifiedExpr} WHERE nik = ?`,
            [m.ikd, m.nik]
          );
        } catch (_ikdErr) {}
      } catch (err) {
        warnings.push(`warga:${err.code || err.message}`);
      }
    }

    // 3. Desil 1-4 (SIKS-NG / DTSEN)
    try {
      const [resD] = await pool.execute(
        `INSERT IGNORE INTO desil_keluarga
          (no_kk, desil_usulan, desil_saat_ini, status_verifikasi, sumber_air, jenis_sanitasi, pembuangan_limbah)
         VALUES (?, ?, ?, 'VERIFIED_KELURAHAN', 'PDAM/Leding', 'Jamban Pribadi Leher Angsa', 'Septic Tank Standar')`,
        [noKk, f.desil, f.desil]
      );
      if (resD.affectedRows > 0) desilInserted += 1;
    } catch (err) {
      warnings.push(`desil:${err.code || err.message}`);
    }

    // 4. Bansos Usulan (Desil 1-3)
    if (f.bansos) {
      const noPengajuan = `BNS-INTG-${f.idx}`;
      try {
        const [resB] = await pool.execute(
          `INSERT IGNORE INTO bansos_pengajuan
            (nomor_pengajuan, no_kk, nik_penerima, nama_penerima, jenis_bansos, alasan_pengajuan, status, approval_step, rt, rw)
           VALUES (?, ?, ?, ?, ?, ?, 'PENDING_KELURAHAN', 'KELURAHAN', ?, ?)`,
          [noPengajuan, noKk, nikHead, f.head, f.bansos, `${TAG} Usulan DTSEN Desil ${f.desil} siap ekspor SIKS-NG`, f.rt, f.rw]
        );
        if (resB.affectedRows > 0) bansosInserted += 1;
      } catch (err) {
        warnings.push(`bansos:${err.code || err.message}`);
      }
    }
  }

  // 5. Simulasi Log Dukcapil & Webhook Sapawarga/SADA Jabar (agar seluruh panel Integrasi langsung hidup saat paparan OPD)
  try {
    await dukcapilService.verifyNik({
      nik: '3273010203850003',
      nama: 'Budi Santoso',
      tanggal_lahir: '1985-03-02',
      userId: user?.id || null
    });
  } catch (_e) {}

  try {
    await sapawargaService.dispatchWebhookEvent(
      'DESIL_UPDATED',
      { source: 'INTEGRASI_DEMO_SANDBOX', kelurahan: kel, desil_1_4_ready: 4, tag: TAG },
      'SATU_DATA_JABAR'
    );
    await sapawargaService.dispatchWebhookEvent(
      'SURAT_APPROVED',
      { source: 'INTEGRASI_DEMO_SANDBOX', kelurahan: kel, status: 'SELESAI', tag: TAG },
      'SAPAWARGA_JABAR'
    );
  } catch (_e) {}

  const statusAfter = await getIntegrasiDemoStatus();
  return {
    ...statusAfter,
    kelurahan: kel,
    warnings: [...new Set(warnings)].slice(0, 5),
    inserted: {
      kk: kkInserted,
      warga: wargaInserted,
      desil: desilInserted,
      bansos: bansosInserted
    }
  };
}

async function purgeIntegrasiDemo() {
  const safeDelete = async (sql, params) => {
    try {
      const [res] = await pool.execute(sql, params);
      return Number(res?.affectedRows || 0);
    } catch (_err) {
      return 0;
    }
  };

  const bansos = await safeDelete('DELETE FROM bansos_pengajuan WHERE nik_penerima LIKE ?', [`${NIK_PREFIX}%`]);
  const desil = await safeDelete('DELETE FROM desil_keluarga WHERE no_kk LIKE ?', [`${KK_PREFIX}%`]);
  const warga = await safeDelete('DELETE FROM warga WHERE nik LIKE ?', [`${NIK_PREFIX}%`]);
  const kk = await safeDelete('DELETE FROM kartu_keluarga WHERE no_kk LIKE ?', [`${KK_PREFIX}%`]);

  return {
    deleted: { kk, warga, desil, bansos },
    totalDeleted: kk + warga + desil + bansos
  };
}

module.exports = {
  getIntegrasiDemoStatus,
  injectIntegrasiDemo,
  purgeIntegrasiDemo
};
