/**
 * src/routes/wilayah.routes.js
 * API Endpoints for Master Wilayah, Multi-Tenancy Scoping, and Executive Command Center
 * Kota Sukabumi (32.72) - Jabar Pintar Digital
 */

const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');
const wilayahRepository = require('../repositories/wilayah.repository');
const { generateCsv, generateExcelXml } = require('../utils/export.util');

const router = express.Router();

// GET /api/wilayah/kecamatan - Daftar 7 Kecamatan Kota Sukabumi
router.get('/kecamatan', requireAuth, async (req, res) => {
  try {
    const list = await wilayahRepository.getAllKecamatan();
    res.json({ success: true, data: list });
  } catch (err) {
    console.error('Error fetching kecamatan:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat master kecamatan' });
  }
});

// GET /api/wilayah/kelurahan - Daftar 33 Kelurahan Kota Sukabumi
router.get('/kelurahan', requireAuth, async (req, res) => {
  try {
    const { kode_kecamatan } = req.query;
    const list = await wilayahRepository.getAllKelurahan(kode_kecamatan);
    res.json({ success: true, data: list });
  } catch (err) {
    console.error('Error fetching kelurahan:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat master kelurahan' });
  }
});

// GET /api/wilayah/geo-legend - Data Makro Publik 33 Kelurahan (1 Kelurahan / 1 Kecamatan / 1 Kota) untuk Peta Geografis
// Aman sesuai UU PDP: hanya mengembalikan angka agregat makro publik, bukan data pribadi warga.
router.get('/geo-legend', requireAuth, async (req, res) => {
  try {
    const result = await wilayahRepository.getCommandCenterHeatmap(null);
    const heatmap = (result?.heatmap || []).map(k => ({
      kode_kelurahan: k.kode_kelurahan,
      kode_kecamatan: k.kode_kecamatan,
      nama_kelurahan: k.nama_kelurahan,
      nama_kecamatan: k.nama_kecamatan,
      nama_lurah: k.nama_lurah || '-',
      jumlah_rw: Number(k.jumlah_rw || 0),
      jumlah_rt: Number(k.jumlah_rt || 0),
      is_pilot_hub: Boolean(k.is_pilot_hub),
      data_provenance: k.data_provenance || (k.is_pilot_hub ? 'LIVE' : 'BASELINE'),
      metrics: {
        total_penduduk: Number(k.metrics?.total_penduduk || k.metrics?.total_warga || 0),
        total_kk: Number(k.metrics?.total_kk || 0),
        kasus_stunting: Number(k.metrics?.kasus_stunting || 0),
        kemiskinan_ekstrem_desil_1_2: Number(k.metrics?.kemiskinan_ekstrem_desil_1_2 || 0),
        sla_proses_surat_jam: Number(k.metrics?.sla_proses_surat_jam || 0),
        indeks_kematangan_data: Number(k.metrics?.indeks_kematangan_data || 0)
      }
    }));

    return res.json({
      success: true,
      data: {
        kota: 'Kota Sukabumi',
        total_kelurahan: heatmap.length,
        kelurahan: heatmap
      }
    });
  } catch (err) {
    console.error('Error fetching geo-legend:', err);
    return res.status(500).json({ success: false, message: 'Gagal memuat data peta wilayah.' });
  }
});

// GET /api/wilayah/command-center - Executive Command Center Heatmap 33 Kelurahan
router.get('/command-center', requireAuth, requireRole('superadmin', 'walikota', 'camat', 'lurah', 'admin_kelurahan', 'admin'), async (req, res) => {
  try {
    let { kode_kecamatan } = req.query;
    const currentUser = req.session.user;

    // 1. Otorisasi Scope Camat (Kecamatan yang melekat pada sesi)
    if (currentUser.role === 'camat') {
      const userKec = currentUser.kode_kecamatan || '32.72.03';
      if (kode_kecamatan && kode_kecamatan !== userKec) {
        return res.status(403).json({
          success: false,
          message: `Akses ditolak: Camat hanya berwenang mengakses wilayah kecamatan ${userKec}.`
        });
      }
      kode_kecamatan = userKec;
    }

    // 2. Otorisasi Scope Lurah / Admin Kelurahan (Kecamatan tempat kelurahan berada)
    if (['lurah', 'admin_kelurahan'].includes(currentUser.role)) {
      const userKec = currentUser.kode_kecamatan || '32.72.03';
      if (kode_kecamatan && kode_kecamatan !== userKec) {
        return res.status(403).json({
          success: false,
          message: `Akses ditolak: Pihak kelurahan hanya berwenang melihat wilayah kecamatan ${userKec}.`
        });
      }
      kode_kecamatan = userKec;
    }

    const result = await wilayahRepository.getCommandCenterHeatmap(kode_kecamatan);
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Error fetching command center heatmap:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat peta komando eksekutif' });
  }
});

// GET /api/wilayah/export/command-center - Ekspor Profil Makro Wilayah Kota / Kecamatan
router.get('/export/command-center', requireAuth, requireRole('superadmin', 'walikota', 'camat', 'lurah', 'admin_kelurahan', 'admin'), async (req, res) => {
  try {
    let { kode_kecamatan, format = 'xlsx' } = req.query;
    const currentUser = req.session.user;

    if (currentUser.role === 'camat') {
      kode_kecamatan = currentUser.kode_kecamatan || '32.72.03';
    } else if (['lurah', 'admin_kelurahan'].includes(currentUser.role)) {
      kode_kecamatan = currentUser.kode_kecamatan || '32.72.03';
    }

    const result = await wilayahRepository.getCommandCenterHeatmap(kode_kecamatan);
    const heatmap = result?.heatmap || [];

    const headers = [
      'No',
      'Kode Kelurahan',
      'Kelurahan',
      'Kecamatan',
      'Jumlah RW',
      'Total Penduduk',
      'Total KK',
      'Kasus Stunting (Balita)',
      'Status Stunting',
      'Kemiskinan Ekstrem (Desil 1-2)',
      'Rerata SLA Layanan (Jam)',
      'Kategori Data Provenance'
    ];

    const rows = heatmap.map((k, idx) => [
      idx + 1,
      k.kode_kelurahan,
      k.nama_kelurahan,
      k.nama_kecamatan,
      { value: k.jumlah_rw || 0, type: 'Number' },
      { value: k.metrics?.total_penduduk || 0, type: 'Number' },
      { value: k.metrics?.total_kk || 0, type: 'Number' },
      { value: k.metrics?.kasus_stunting || 0, type: 'Number' },
      k.status_stunting?.label || 'RENDAH',
      { value: k.metrics?.kemiskinan_ekstrem_desil_1_2 || 0, type: 'Number' },
      { value: k.metrics?.sla_proses_surat_jam || 0, type: 'Number' },
      k.data_provenance || (k.is_pilot_hub ? 'LIVE_TRANSACTIONAL' : 'BASELINE_PROYEKSI_SDI')
    ]);

    if (format === 'csv') {
      const csvRows = rows.map(r => r.map(c => typeof c === 'object' && c !== null ? c.value : c));
      const csv = generateCsv(headers, csvRows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename=Profil_Makro_Kota_Sukabumi_${Date.now()}.csv`);
      return res.send(csv);
    }

    const xml = generateExcelXml('Profil Pembangunan Kota Sukabumi', [
      {
        name: 'Matriks Kelurahan',
        headers,
        rows
      }
    ]);

    res.setHeader('Content-Type', 'application/vnd.ms-excel');
    res.setHeader('Content-Disposition', `attachment; filename=Profil_Pembangunan_Kota_Sukabumi_${Date.now()}.xls`);
    return res.send(xml);
  } catch (err) {
    console.error('Error exporting command center data:', err);
    res.status(500).json({ success: false, message: 'Gagal mengekspor profil makro kota' });
  }
});

// POST /api/wilayah/switch-tenant - Simulasi / Beralih Tenant Kelurahan
router.post('/switch-tenant', requireAuth, async (req, res) => {
  try {
    const { kode_kelurahan } = req.body;
    const currentUser = req.session.user;

    // Hanya superadmin, walikota, dan camat yang dapat beralih tenant
    const allowedRoles = ['superadmin', 'walikota', 'camat'];
    if (!allowedRoles.includes(currentUser.role)) {
      return res.status(403).json({
        success: false,
        message: 'Hanya Pimpinan Kota / Camat yang berhak mengganti perspektif tenant wilayah.'
      });
    }

    if (!kode_kelurahan) {
      // Reset ke mode makro kota
      delete req.session.user.active_tenant;
      return res.json({ success: true, message: 'Kembali ke perspektif makro Kota Sukabumi.', active_tenant: null });
    }

    const kelurahan = await wilayahRepository.getKelurahanByKode(kode_kelurahan);
    if (!kelurahan) {
      return res.status(404).json({ success: false, message: 'Kode kelurahan tidak valid.' });
    }

    // Jika camat, verifikasi bahwa kelurahan berada di kecamatannya
    if (currentUser.role === 'camat' && currentUser.kode_kecamatan && currentUser.kode_kecamatan !== kelurahan.kode_kecamatan) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak. Camat hanya dapat beralih ke kelurahan di dalam kecamatannya.'
      });
    }

    req.session.user.active_tenant = {
      kode_kecamatan: kelurahan.kode_kecamatan,
      kode_kelurahan: kelurahan.kode_kelurahan,
      nama_kelurahan: kelurahan.nama_kelurahan,
      nama_kecamatan: kelurahan.nama_kecamatan,
      nama_lurah: kelurahan.nama_lurah
    };

    res.json({
      success: true,
      message: `Perspektif berhasil dialihkan ke Kelurahan ${kelurahan.nama_kelurahan}, Kec. ${kelurahan.nama_kecamatan}`,
      active_tenant: req.session.user.active_tenant
    });
  } catch (err) {
    console.error('Error switching tenant:', err);
    res.status(500).json({ success: false, message: 'Gagal beralih tenant kelurahan' });
  }
});

// GET /api/wilayah/active-tenant - Ambil status tenant aktif di sesi
router.get('/active-tenant', requireAuth, (req, res) => {
  const isExplicit = Boolean(req.session.user.active_tenant);
  res.json({
    success: true,
    is_explicit: isExplicit,
    active_tenant: req.session.user.active_tenant || {
      kode_kecamatan: req.session.user.kode_kecamatan || '32.72.03',
      kode_kelurahan: req.session.user.kode_kelurahan || '32.72.03.1004',
      nama_kelurahan: 'Kebonjati',
      nama_kecamatan: 'Cikole',
      nama_kota: 'Kota Sukabumi'
    }
  });
});

module.exports = router;

