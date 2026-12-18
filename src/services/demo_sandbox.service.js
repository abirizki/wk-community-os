/**
 * src/services/demo_sandbox.service.js
 * SuperAdmin Manual Demo Sandbox Seeder & Purger per Kelurahan
 *
 * Prinsip Keamanan Produksi:
 * - Seluruh record demo ditandai secara deterministik dengan:
 *     - no_kk prefix: 9900<4-digit-kode-kelurahan>... (16 digit)
 *     - nik prefix  : 9900<4-digit-kode-kelurahan>... (16 digit)
 *     - tag teks    : [DEMO_SANDBOX:<kode_kelurahan>]
 * - Operasi PURGE hanya menghapus data yang memiliki penanda demo tersebut,
 *   sehingga 100% AMAN dan TIDAK PERNAH menyentuh data warga riil (NIK 3272...),
 *   akun pejabat, profil kelurahan, maupun log audit.
 */

const pool = require('../db/pool');
const { DATA_KECAMATAN, DATA_KELURAHAN } = require('../../database/migrate_multitenancy_sukabumi');

function extractSuffix6(kodeKelurahan) {
  const digits = String(kodeKelurahan || '').replace(/\D/g, '');
  // Ambil 6 digit terakhir (kode kecamatan 2 digit + kode kelurahan 4 digit) agar unik untuk semua 33 kelurahan
  return (digits.slice(-6) || '000000').padStart(6, '0');
}

function buildPrefixes(kodeKelurahan) {
  const suffix = extractSuffix6(kodeKelurahan);
  return {
    suffix,
    kkPrefix: `99${suffix}`,
    nikPrefix: `99${suffix}`,
    tag: `[DEMO_SANDBOX:${kodeKelurahan}]`
  };
}

async function resolveTenantInfo(kodeKelurahan) {
  // 1. Coba dari tabel MySQL wilayah_kelurahan terlebih dahulu
  try {
    const [rows] = await pool.query(
      `SELECT wk.kode_kelurahan, wk.nama_kelurahan, wk.kode_kecamatan,
              COALESCE(wc.nama_kecamatan, 'Cikole') AS nama_kecamatan
       FROM wilayah_kelurahan wk
       LEFT JOIN wilayah_kecamatan wc ON wk.kode_kecamatan = wc.kode_kecamatan
       WHERE wk.kode_kelurahan = ?
       LIMIT 1`,
      [kodeKelurahan]
    );
    if (rows && rows.length > 0) return rows[0];
  } catch (_err) {
    // Lanjut ke katalog master wilayahRepository
  }

  // 2. Fallback pasti ke konstanta resmi 33 Kelurahan Kota Sukabumi (DATA_KELURAHAN)
  const match = (DATA_KELURAHAN || []).find(k => String(k.kode_kelurahan) === String(kodeKelurahan));
  if (match) {
    const parentKec = (DATA_KECAMATAN || []).find(c => String(c.kode_kecamatan) === String(match.kode_kecamatan));
    return {
      kode_kelurahan: match.kode_kelurahan,
      nama_kelurahan: match.nama_kelurahan,
      kode_kecamatan: match.kode_kecamatan,
      nama_kecamatan: parentKec?.nama_kecamatan || 'Cikole'
    };
  }

  throw new Error(`Kelurahan dengan kode '${kodeKelurahan}' tidak ditemukan di master wilayah.`);
}

async function safeCount(sql, params) {
  try {
    const [rows] = await pool.query(sql, params);
    return Number(rows?.[0]?.total || 0);
  } catch (_err) {
    return 0;
  }
}

async function getDemoStatus(kodeKelurahan) {
  const tenant = await resolveTenantInfo(kodeKelurahan);
  const { kkPrefix, nikPrefix, tag } = buildPrefixes(kodeKelurahan);

  const [kk, warga, dokumen, pengaduan, posyandu, bansos] = await Promise.all([
    safeCount('SELECT COUNT(*) AS total FROM kartu_keluarga WHERE no_kk LIKE ?', [`${kkPrefix}%`]),
    safeCount('SELECT COUNT(*) AS total FROM warga WHERE nik LIKE ?', [`${nikPrefix}%`]),
    safeCount('SELECT COUNT(*) AS total FROM dokumen_request WHERE nik_pemohon LIKE ?', [`${nikPrefix}%`]),
    safeCount('SELECT COUNT(*) AS total FROM pengaduan WHERE deskripsi LIKE ?', [`%${tag}%`]),
    safeCount('SELECT COUNT(*) AS total FROM posyandu WHERE nik_warga LIKE ?', [`${nikPrefix}%`]),
    safeCount('SELECT COUNT(*) AS total FROM bansos_pengajuan WHERE nik_penerima LIKE ?', [`${nikPrefix}%`])
  ]);

  const totalRecords = kk + warga + dokumen + pengaduan + posyandu + bansos;
  return {
    kode_kelurahan: tenant.kode_kelurahan,
    nama_kelurahan: tenant.nama_kelurahan,
    nama_kecamatan: tenant.nama_kecamatan,
    hasDemoData: totalRecords > 0,
    totalRecords,
    counts: { kk, warga, dokumen, pengaduan, posyandu, bansos },
    markerTag: tag,
    nikPrefix
  };
}

async function injectDemoData(kodeKelurahan) {
  const tenant = await resolveTenantInfo(kodeKelurahan);
  const { kkPrefix, nikPrefix, tag } = buildPrefixes(kodeKelurahan);
  const kel = tenant.nama_kelurahan;
  const kec = tenant.nama_kecamatan;

  const families = [
    { idx: '01', rt: '001', rw: '001', kkHead: 'Asep Suryana', wife: 'Siti Aminah', child: 'Rafka Suryana', childDob: '2023-06-12', isStunting: true, desil: 1 },
    { idx: '02', rt: '001', rw: '001', kkHead: 'Dedi Kurniawan', wife: 'Lilis Suryani', child: 'Nayla Kurniawan', childDob: '2024-01-18', isStunting: false, desil: 2 },
    { idx: '03', rt: '002', rw: '001', kkHead: 'Hendra Wijaya', wife: 'Rina Marlina', child: 'Fajar Wijaya', childDob: '2019-09-05', isStunting: false, desil: 4 },
    { idx: '04', rt: '002', rw: '001', kkHead: 'Ujang Rohman', wife: 'Ai Kartini', child: 'Zahra Rohman', childDob: '2022-11-22', isStunting: false, desil: 2 },
    { idx: '05', rt: '003', rw: '001', kkHead: 'Bambang Hermawan', wife: 'Yanti Susanti', child: 'Rizky Hermawan', childDob: '2014-04-10', isStunting: false, desil: 5 },
    { idx: '06', rt: '001', rw: '002', kkHead: 'Tatang Supriatna', wife: 'Euis Komalasari', child: 'Salsa Supriatna', childDob: '2023-08-03', isStunting: false, desil: 1 },
    { idx: '07', rt: '002', rw: '002', kkHead: 'Agus Salim', wife: 'Neni Nuraeni', child: 'Dimas Salim', childDob: '2010-02-17', isStunting: false, desil: 6 },
    { idx: '08', rt: '003', rw: '002', kkHead: 'H. Maman Abdurahman', wife: 'Hj. Imas Masitoh', child: 'Gina Abdurahman', childDob: '2007-07-25', isStunting: false, desil: 7 }
  ];

  let kkInserted = 0;
  let wargaInserted = 0;
  let posyanduInserted = 0;
  let dokumenInserted = 0;
  let pengaduanInserted = 0;
  let bansosInserted = 0;

  for (const fam of families) {
    const noKk = `${kkPrefix}000000${fam.idx}`;
    const nikHead = `${nikPrefix}000100${fam.idx}`;
    const nikWife = `${nikPrefix}000200${fam.idx}`;
    const nikChild = `${nikPrefix}000300${fam.idx}`;
    const alamat = `Jl. Raya ${kel} No. ${Number(fam.idx) * 7} RT ${fam.rt}/RW ${fam.rw} ${tag}`;

    // 1. Kartu Keluarga
    try {
      const [resKk] = await pool.execute(
        `INSERT IGNORE INTO kartu_keluarga
          (no_kk, kepala_keluarga, alamat, rt, rw, kelurahan, kecamatan, kota, provinsi, kode_pos)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Kota Sukabumi', 'Jawa Barat', '43111')`,
        [noKk, fam.kkHead, alamat, fam.rt, fam.rw, kel, kec]
      );
      if (resKk.affectedRows > 0) kkInserted += 1;
    } catch (_err) {}

    // 2. Anggota Warga (3 orang per KK = 24 warga)
    const members = [
      {
        nik: nikHead,
        nama: fam.kkHead,
        jk: 'L',
        dob: Number(fam.idx) === 8 ? '1958-05-11' : '1984-04-15',
        edu: 'SMA/SMK',
        job: fam.desil <= 2 ? 'Buruh Harian Lepas' : 'Wiraswasta',
        hub: 'Kepala Keluarga'
      },
      {
        nik: nikWife,
        nama: fam.wife,
        jk: 'P',
        dob: Number(fam.idx) === 8 ? '1961-08-20' : '1987-09-10',
        edu: 'SMA/SMK',
        job: 'Mengurus Rumah Tangga',
        hub: 'Istri'
      },
      {
        nik: nikChild,
        nama: fam.child,
        jk: Number(fam.idx) % 2 === 0 ? 'P' : 'L',
        dob: fam.childDob,
        edu: Number(fam.idx) <= 4 || Number(fam.idx) === 6 ? 'Belum Sekolah' : 'Pelajar',
        job: 'Belum/Tidak Bekerja',
        hub: 'Anak'
      }
    ];

    for (const m of members) {
      try {
        const [resW] = await pool.execute(
          `INSERT IGNORE INTO warga
            (nik, no_kk, nama, jenis_kelamin, tempat_lahir, tanggal_lahir, agama, pendidikan_terakhir,
             pekerjaan, status_perkawinan, status_hubungan_keluarga, golongan_darah, alamat, rt, rw,
             kelurahan, kecamatan, kota, status_kependudukan)
           VALUES (?, ?, ?, ?, 'Sukabumi', ?, 'Islam', ?, ?, ?, ?, 'O', ?, ?, ?, ?, ?, 'Kota Sukabumi', 'Tetap')`,
          [
            m.nik,
            noKk,
            m.nama,
            m.jk,
            m.dob,
            m.edu,
            m.job,
            m.hub === 'Anak' ? 'Belum Kawin' : 'Kawin',
            m.hub,
            alamat,
            fam.rt,
            fam.rw,
            kel,
            kec
          ]
        );
        if (resW.affectedRows > 0) wargaInserted += 1;
      } catch (_err) {}
    }

    // 3. Desil Keluarga
    try {
      await pool.execute(
        `INSERT IGNORE INTO desil_keluarga
          (no_kk, desil_usulan, desil_saat_ini, status_verifikasi, sumber_air, jenis_sanitasi, pembuangan_limbah)
         VALUES (?, ?, ?, 'VERIFIED_KELURAHAN', 'PDAM/Leding', 'Jamban Pribadi Leher Angsa', 'Septic Tank Standar')`,
        [noKk, fam.desil, fam.desil]
      );
    } catch (_err) {}

    // 4. Posyandu untuk 4 balita pertama
    if (['01', '02', '04', '06'].includes(fam.idx)) {
      try {
        const [existsPos] = await pool.query(
          'SELECT id FROM posyandu WHERE nik_warga = ? LIMIT 1',
          [nikChild]
        );
        if (existsPos.length === 0) {
          await pool.execute(
            `INSERT INTO posyandu
              (nik_warga, nama_anak, tanggal_lahir_anak, jenis_kelamin_anak, umur_bulan,
               berat_badan_kg, tinggi_badan_cm, lingkar_kepala_cm, status_gizi, imunisasi,
               tanggal_pemeriksaan, petugas, catatan_kesehatan)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Lengkap', CURDATE(), ?, ?)`,
            [
              nikChild,
              fam.child,
              fam.childDob,
              Number(fam.idx) % 2 === 0 ? 'P' : 'L',
              fam.isStunting ? 30 : 24,
              fam.isStunting ? 9.8 : 12.1,
              fam.isStunting ? 81.5 : 87.0,
              46.5,
              fam.isStunting ? 'Gizi Kurang' : 'Gizi Baik',
              `Kader Posyandu ${kel}`,
              `${tag} Pemantauan tumbuh kembang demo`
            ]
          );
          posyanduInserted += 1;
        }
      } catch (_err) {}
    }
  }

  // 5. Permohonan Surat (5 berkas lintas status agar antrean Lurah & Admin langsung hidup)
  const sampleDocs = [
    { idx: '01', jenis: 'Surat Keterangan Domisili', status: 'READY_TTE', step: 'KELURAHAN', keperluan: `Pengurusan rekening & administrasi ${tag}` },
    { idx: '02', jenis: 'Surat Keterangan Tidak Mampu (SKTM)', status: 'READY_TTE', step: 'KELURAHAN', keperluan: `Keringanan biaya pendidikan anak ${tag}` },
    { idx: '03', jenis: 'Surat Keterangan Usaha (SKU)', status: 'PENDING_RT', step: 'RT', keperluan: `Pengajuan KUR UMKM lokal ${tag}` },
    { idx: '04', jenis: 'Surat Pengantar SKCK', status: 'APPROVED', step: 'COMPLETED', keperluan: `Lamaran pekerjaan ${tag}` },
    { idx: '05', jenis: 'Surat Keterangan Domisili', status: 'APPROVED', step: 'COMPLETED', keperluan: `Mutasi sekolah ${tag}` }
  ];

  for (const d of sampleDocs) {
    const nikPemohon = `${nikPrefix}000100${d.idx}`;
    const fam = families.find(f => f.idx === d.idx) || families[0];
    try {
      const [existsDoc] = await pool.query(
        'SELECT id FROM dokumen_request WHERE nik_pemohon = ? AND jenis_dokumen = ? LIMIT 1',
        [nikPemohon, d.jenis]
      );
      if (existsDoc.length === 0) {
        await pool.execute(
          `INSERT INTO dokumen_request
            (nik_pemohon, nama_pemohon, jenis_dokumen, keperluan, status, approval_step, rt, rw, kelurahan)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [nikPemohon, fam.kkHead, d.jenis, d.keperluan, d.status, d.step, fam.rt, fam.rw, kel]
        );
        dokumenInserted += 1;
      }
    } catch (_err) {}
  }

  // 6. Pengaduan Warga (3 tiket)
  const sampleComplaints = [
    { idx: '01', judul: `Lampu PJU Padam di Gang RT 001 ${kel}`, kategori: 'Infrastruktur', status: 'OPEN' },
    { idx: '03', judul: `Saluran Drainase Tersumbat RW 001 ${kel}`, kategori: 'Lingkungan', status: 'IN_PROGRESS' },
    { idx: '05', judul: `Jadwal Fogging Demam Berdarah RT 003 ${kel}`, kategori: 'Kesehatan', status: 'RESOLVED' }
  ];

  for (const c of sampleComplaints) {
    const nikPelapor = `${nikPrefix}000100${c.idx}`;
    try {
      const [existsComp] = await pool.query(
        'SELECT id FROM pengaduan WHERE nik_pelapor = ? AND judul = ? LIMIT 1',
        [nikPelapor, c.judul]
      );
      if (existsComp.length === 0) {
        await pool.execute(
          `INSERT INTO pengaduan (nik_pelapor, judul, deskripsi, kategori, status)
           VALUES (?, ?, ?, ?, ?)`,
          [nikPelapor, c.judul, `Laporan simulasi warga wilayah ${kel} ${tag}`, c.kategori, c.status]
        );
        pengaduanInserted += 1;
      }
    } catch (_err) {}
  }

  // 7. Bansos untuk KK Desil 1-2
  for (const idx of ['01', '02', '06']) {
    const fam = families.find(f => f.idx === idx);
    const nikPenerima = `${nikPrefix}000100${idx}`;
    const noKk = `${kkPrefix}000000${idx}`;
    try {
      const [existsB] = await pool.query(
        'SELECT id FROM bansos_pengajuan WHERE nik_penerima = ? LIMIT 1',
        [nikPenerima]
      );
      if (existsB.length === 0) {
        await pool.execute(
          `INSERT INTO bansos_pengajuan
            (nik_penerima, no_kk, nama_penerima, jenis_bansos, status, approval_step, rt, rw, catatan)
           VALUES (?, ?, ?, 'BPNT / Sembako', 'PENDING_KELURAHAN', 'KELURAHAN', ?, ?, ?)`,
          [nikPenerima, noKk, fam.kkHead, fam.rt, fam.rw, `${tag} Pengajuan bansos demo`]
        );
        bansosInserted += 1;
      }
    } catch (_err) {}
  }

  const statusAfter = await getDemoStatus(kodeKelurahan);
  return {
    ...statusAfter,
    inserted: {
      kk: kkInserted,
      warga: wargaInserted,
      posyandu: posyanduInserted,
      dokumen: dokumenInserted,
      pengaduan: pengaduanInserted,
      bansos: bansosInserted
    }
  };
}

async function purgeDemoData(kodeKelurahan) {
  const tenant = await resolveTenantInfo(kodeKelurahan);
  const { kkPrefix, nikPrefix, tag } = buildPrefixes(kodeKelurahan);

  const safeDelete = async (sql, params) => {
    try {
      const [res] = await pool.execute(sql, params);
      return Number(res?.affectedRows || 0);
    } catch (_err) {
      return 0;
    }
  };

  // Delete child tables first, strictly scoped to DEMO prefixes/tags
  const posyandu = await safeDelete('DELETE FROM posyandu WHERE nik_warga LIKE ?', [`${nikPrefix}%`]);
  const dokumen = await safeDelete('DELETE FROM dokumen_request WHERE nik_pemohon LIKE ?', [`${nikPrefix}%`]);
  const pengaduan = await safeDelete('DELETE FROM pengaduan WHERE deskripsi LIKE ? OR nik_pelapor LIKE ?', [`%${tag}%`, `${nikPrefix}%`]);
  const bansos = await safeDelete('DELETE FROM bansos_pengajuan WHERE nik_penerima LIKE ?', [`${nikPrefix}%`]);
  const desil = await safeDelete('DELETE FROM desil_keluarga WHERE no_kk LIKE ?', [`${kkPrefix}%`]);
  const warga = await safeDelete('DELETE FROM warga WHERE nik LIKE ?', [`${nikPrefix}%`]);
  const kk = await safeDelete('DELETE FROM kartu_keluarga WHERE no_kk LIKE ?', [`${kkPrefix}%`]);

  return {
    kode_kelurahan: tenant.kode_kelurahan,
    nama_kelurahan: tenant.nama_kelurahan,
    nama_kecamatan: tenant.nama_kecamatan,
    deleted: { kk, warga, posyandu, dokumen, pengaduan, bansos, desil },
    totalDeleted: kk + warga + posyandu + dokumen + pengaduan + bansos + desil
  };
}

module.exports = {
  getDemoStatus,
  injectDemoData,
  purgeDemoData
};
