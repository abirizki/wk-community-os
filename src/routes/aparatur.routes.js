/**
 * src/routes/aparatur.routes.js
 * API Endpoints for Direktori Aparatur Kelurahan & Mitra Keamanan
 * Bumi Warga - Jabar Pintar Digital
 */

const express = require('express');
const router = express.Router();
const aparaturService = require('../services/aparatur.service');
const aparaturRepository = require('../repositories/aparatur.repository');
const pool = require('../db/pool');
const { JABAR_EMERGENCY_NUMBERS } = require('../services/kanaya.jabar');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');

// Helper: Upsert pejabat/kontak darurat berdasarkan kelurahan + jabatan
async function upsertOnboardingContact({ kelurahan, kecamatan, kota, kategori, jabatan, nama_pejabat, nip_nrp, no_wa, alamat_kantor }) {
  if (!nama_pejabat || !String(nama_pejabat).trim()) return null;
  const cleanNama = String(nama_pejabat).trim();
  const cleanWa = String(no_wa || '-').trim() || '-';
  const cleanNip = nip_nrp ? String(nip_nrp).trim() : null;

  const [existing] = await pool.execute(
    'SELECT id FROM aparatur_kelurahan WHERE kelurahan = ? AND jabatan = ? AND is_active = 1 LIMIT 1',
    [kelurahan, jabatan]
  );

  if (existing && existing.length > 0) {
    await aparaturRepository.update(existing[0].id, {
      kategori,
      nama_pejabat: cleanNama,
      nip_nrp: cleanNip,
      no_wa: cleanWa,
      no_telp: cleanWa,
      alamat_kantor: alamat_kantor || null
    });
    return { id: existing[0].id, updated: true, jabatan, nama_pejabat: cleanNama };
  }

  const created = await aparaturRepository.create({
    kelurahan,
    kecamatan,
    kota,
    kategori,
    jabatan,
    nama_pejabat: cleanNama,
    nip_nrp: cleanNip,
    no_telp: cleanWa,
    no_wa: cleanWa,
    alamat_kantor: alamat_kantor || null
  });
  return { id: created.id, created: true, jabatan, nama_pejabat: cleanNama };
}

// GET /api/aparatur/onboarding-status - Ambil data Pejabat Inti, Babinsa, Bhabinkamtibmas & Nomor Darurat dari MySQL
router.get('/onboarding-status', requireAuth, requireRole('superadmin', 'admin', 'admin_kelurahan', 'lurah'), async (req, res) => {
  try {
    const user = req.session.user || {};
    const kelurahan = String(req.query.kelurahan || user.active_tenant?.nama_kelurahan || user.kelurahan || 'Kebonjati').trim();
    const list = await aparaturRepository.list({ kelurahan });

    const findBy = (regex) => list.find(a => regex.test(a.jabatan || '')) || null;
    const lurah = findBy(/^lurah\b/i);
    const sekretaris = findBy(/sekretaris\s+lurah/i);
    const babinsa = findBy(/babinsa/i);
    const bhabin = findBy(/bhabinkamtibmas|bhabin/i);
    const puskesmas = findBy(/puskesmas|ambulans/i);
    const polsek = findBy(/polsek/i);
    const damkar = findBy(/damkar|pemadam/i);

    const isComplete = Boolean(lurah && babinsa && (puskesmas || polsek || damkar));

    return res.json({
      success: true,
      data: {
        kelurahan,
        isComplete,
        pejabat: {
          lurah: lurah ? { nama: lurah.nama_pejabat, nip: lurah.nip_nrp || '', no_wa: lurah.no_wa || '' } : { nama: '', nip: '', no_wa: '' },
          sekretaris_lurah: sekretaris ? { nama: sekretaris.nama_pejabat, nip: sekretaris.nip_nrp || '', no_wa: sekretaris.no_wa || '' } : { nama: '', nip: '', no_wa: '' },
          babinsa: babinsa ? { nama: babinsa.nama_pejabat, nip: babinsa.nip_nrp || '', no_wa: babinsa.no_wa || '' } : { nama: '', nip: '', no_wa: '' },
          bhabinkamtibmas: bhabin ? { nama: bhabin.nama_pejabat, nip: bhabin.nip_nrp || '', no_wa: bhabin.no_wa || '' } : { nama: '', nip: '', no_wa: '' },
          puskesmas: puskesmas ? { nama: puskesmas.nama_pejabat, no_wa: puskesmas.no_wa || '' } : { nama: '', no_wa: '' },
          polsek: polsek ? { nama: polsek.nama_pejabat, no_wa: polsek.no_wa || '' } : { nama: '', no_wa: '' },
          damkar: damkar ? { nama: damkar.nama_pejabat, no_wa: damkar.no_wa || '' } : { nama: '', no_wa: '' }
        },
        recommendedEmergency: JABAR_EMERGENCY_NUMBERS
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Gagal memuat status onboarding pejabat.' });
  }
});

// POST /api/aparatur/onboarding-sync - Simpan Pejabat Inti, Babinsa, Bhabinkamtibmas & Nomor Darurat ke MySQL
router.post('/onboarding-sync', requireAuth, requireRole('superadmin', 'admin', 'admin_kelurahan', 'lurah'), async (req, res) => {
  try {
    const user = req.session.user || {};
    const kelurahan = String(req.body.kelurahan || user.active_tenant?.nama_kelurahan || user.kelurahan || 'Kebonjati').trim();
    const kecamatan = String(req.body.kecamatan || user.active_tenant?.nama_kecamatan || user.kecamatan || 'Cikole').trim();
    const kota = String(req.body.kota || user.kota || 'Kota Sukabumi').trim();
    const kodeKelurahan = req.body.kode_kelurahan || user.active_tenant?.kode_kelurahan || user.kode_kelurahan || null;

    const { lurah, sekretaris_lurah, babinsa, bhabinkamtibmas, puskesmas, polsek, damkar } = req.body.pejabat || {};
    if (!lurah?.nama || !babinsa?.nama) {
      return res.status(400).json({
        success: false,
        message: 'Nama Lurah dan Nama Babinsa wajib diisi agar direktori & Kanaya AI dapat melayani warga dengan akurat.'
      });
    }

    const entries = [
      { kategori: 'KELURAHAN', jabatan: `Lurah ${kelurahan}`, nama_pejabat: lurah?.nama, nip_nrp: lurah?.nip, no_wa: lurah?.no_wa },
      { kategori: 'KELURAHAN', jabatan: `Sekretaris Lurah ${kelurahan}`, nama_pejabat: sekretaris_lurah?.nama, nip_nrp: sekretaris_lurah?.nip, no_wa: sekretaris_lurah?.no_wa },
      { kategori: 'KEAMANAN', jabatan: `Babinsa TNI AD (${kelurahan})`, nama_pejabat: babinsa?.nama, nip_nrp: babinsa?.nip, no_wa: babinsa?.no_wa },
      { kategori: 'KEAMANAN', jabatan: `Bhabinkamtibmas Polri (${kelurahan})`, nama_pejabat: bhabinkamtibmas?.nama, nip_nrp: bhabinkamtibmas?.nip, no_wa: bhabinkamtibmas?.no_wa },
      { kategori: 'KEAMANAN', jabatan: 'Puskesmas / Ambulans Wilayah (Darurat)', nama_pejabat: puskesmas?.nama, no_wa: puskesmas?.no_wa || '119' },
      { kategori: 'KEAMANAN', jabatan: 'Polsek Wilayah (Darurat)', nama_pejabat: polsek?.nama, no_wa: polsek?.no_wa || '110' },
      { kategori: 'KEAMANAN', jabatan: 'Pemadam Kebakaran / Posko Bencana (Darurat)', nama_pejabat: damkar?.nama, no_wa: damkar?.no_wa || '113' }
    ];

    const saved = [];
    for (const item of entries) {
      if (item.nama_pejabat && String(item.nama_pejabat).trim()) {
        const resItem = await upsertOnboardingContact({ kelurahan, kecamatan, kota, ...item });
        if (resItem) saved.push(resItem);
      }
    }

    // Sinkronkan nama Lurah & kontak ke tabel wilayah_kelurahan jika kode_kelurahan tersedia
    if (kodeKelurahan && lurah?.nama) {
      try {
        await pool.execute(
          'UPDATE wilayah_kelurahan SET nama_lurah = ?, kontak_kelurahan = COALESCE(NULLIF(?, ""), kontak_kelurahan) WHERE kode_kelurahan = ?',
          [String(lurah.nama).trim(), String(lurah.no_wa || '').trim(), kodeKelurahan]
        );
      } catch (_e) {
        // ignore if wilayah_kelurahan not seeded
      }
    }

    return res.json({
      success: true,
      message: `${saved.length} data pejabat, tiga pilar (Babinsa/Bhabinkamtibmas), dan kontak darurat Kelurahan ${kelurahan} berhasil disimpan ke database & langsung terhubung ke Kanaya AI.`,
      data: { kelurahan, savedCount: saved.length, saved }
    });
  } catch (error) {
    console.error('[AparaturRoutes] onboarding-sync error:', error);
    return res.status(500).json({ success: false, message: error.message || 'Gagal menyimpan data onboarding pejabat.' });
  }
});

// GET /api/aparatur - Direktori publik aparatur & mitra kewilayahan
router.get('/', async (req, res) => {
  try {
    const list = await aparaturService.getDirectory(req.query);
    res.json({ success: true, data: list });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/aparatur/:id - Detail pejabat
router.get('/:id', async (req, res) => {
  try {
    const item = await aparaturService.getById(Number(req.params.id));
    res.json({ success: true, data: item });
  } catch (error) {
    res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

// POST /api/aparatur - Tambah aparatur (Admin only)
router.post('/', requireAuth, requireRole('superadmin', 'admin', 'admin_kelurahan', 'lurah'), async (req, res) => {
  try {
    const item = await aparaturService.createPejabat(req.body);
    res.status(201).json({ success: true, message: 'Data pejabat aparatur berhasil ditambahkan', data: item });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// PUT /api/aparatur/:id - Update data pejabat
router.put('/:id', requireAuth, requireRole('superadmin', 'admin', 'admin_kelurahan', 'lurah'), async (req, res) => {
  try {
    await aparaturService.updatePejabat(Number(req.params.id), req.body);
    res.json({ success: true, message: 'Data pejabat aparatur berhasil diperbarui' });
  } catch (error) {
    res.status(error.status || 400).json({ success: false, message: error.message });
  }
});

// DELETE /api/aparatur/:id - Hapus pejabat
router.delete('/:id', requireAuth, requireRole('superadmin', 'admin', 'admin_kelurahan', 'lurah'), async (req, res) => {
  try {
    await aparaturService.deletePejabat(Number(req.params.id));
    res.json({ success: true, message: 'Data pejabat aparatur berhasil dinonaktifkan' });
  } catch (error) {
    res.status(error.status || 400).json({ success: false, message: error.message });
  }
});

module.exports = router;
