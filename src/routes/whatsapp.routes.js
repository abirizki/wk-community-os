/**
 * src/routes/whatsapp.routes.js
 * API Endpoints for WhatsApp Gateway & Citizen Messaging Engine
 * Platform: Bumi Warga Enterprise (Jabar Pintar Digital)
 */

const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');
const whatsappService = require('../services/whatsapp.service');
const liveOpsService = require('../services/live_ops.service');
const auditTrailService = require('../services/audit_trail.service');
const pool = require('../db/pool');

const router = express.Router();

// GET /api/whatsapp/status - Cek status koneksi dan kuota gateway
router.get('/status', requireAuth, async (req, res) => {
  try {
    const status = whatsappService.getGatewayStatus();
    res.json({ success: true, data: status });
  } catch (err) {
    console.error('Error fetching WhatsApp status:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat status WhatsApp Gateway' });
  }
});

// POST /api/whatsapp/verify-connection - Uji koneksi live ke Fonnte / WAHA (SuperAdmin)
router.post('/verify-connection', requireAuth, requireRole('superadmin', 'admin_kelurahan'), async (req, res) => {
  try {
    const probe = await whatsappService.verifyLiveConnection();
    res.json({ success: true, data: probe });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Gagal memverifikasi koneksi gateway WhatsApp' });
  }
});

// POST /api/whatsapp/send-test - Kirim pesan pengujian langsung dari dashboard
router.post('/send-test', requireAuth, requireRole('superadmin', 'admin_kelurahan', 'ketua_rw'), async (req, res) => {
  try {
    const { phone, message, target_nama, event_type } = req.body;
    if (!phone || !message) {
      return res.status(400).json({ success: false, message: 'Nomor telepon dan isi pesan wajib diisi' });
    }

    const result = await whatsappService.dispatchMessage({
      phone,
      message,
      nama: target_nama,
      eventType: event_type || 'TEST_DIRECT'
    });

    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Error sending test WhatsApp:', err);
    res.status(400).json({ success: false, message: err.message });
  }
});

// POST /api/whatsapp/send-surat - Notifikasi pengesahan surat digital
router.post('/send-surat', requireAuth, async (req, res) => {
  try {
    const { phone, nama, jenis_surat, nomor_surat, qr_code_hash, download_url } = req.body;
    const result = await whatsappService.sendSuratNotification({
      phone,
      nama,
      jenis_surat,
      nomor_surat,
      qr_code_hash,
      download_url
    });
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Error sending surat WhatsApp:', err);
    res.status(400).json({ success: false, message: err.message });
  }
});

// POST /api/whatsapp/send-bansos - Notifikasi penyaluran bansos
router.post('/send-bansos', requireAuth, async (req, res) => {
  try {
    const { phone, nama, jenis_bansos, nominal, jadwal_penyerahan, lokasi } = req.body;
    const result = await whatsappService.sendBansosNotification({
      phone,
      nama,
      jenis_bansos,
      nominal,
      jadwal_penyerahan,
      lokasi
    });
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Error sending bansos WhatsApp:', err);
    res.status(400).json({ success: false, message: err.message });
  }
});

// GET /api/whatsapp/logs - Riwayat pengiriman notifikasi WhatsApp
router.get('/logs', requireAuth, async (req, res) => {
  try {
    const { limit, target_phone } = req.query;
    const logs = await whatsappService.getDeliveryLogs({ limit, target_phone });
    res.json({ success: true, data: logs });
  } catch (err) {
    console.error('Error fetching WhatsApp logs:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat log WhatsApp' });
  }
});

// GET /api/whatsapp/recipients - Tarik nomor WA valid otomatis dari Database (Audience Picker)
router.get('/recipients', requireAuth, requireRole('superadmin', 'admin_kelurahan', 'admin', 'lurah', 'ketua_rw'), async (req, res) => {
  try {
    const user = req.session.user || {};
    const isSuper = user.role === 'superadmin';
    const group = String(req.query.group || 'aparatur').toLowerCase();
    const reqKel = req.query.kelurahan && req.query.kelurahan !== 'ALL' ? String(req.query.kelurahan).trim() : null;
    const kelurahan = isSuper ? reqKel : (user.kelurahan || 'Kebonjati');
    const rw = req.query.rw ? String(req.query.rw).trim() : (['ketua_rw', 'admin_rw'].includes(user.role) ? user.rw : null);
    const rt = req.query.rt ? String(req.query.rt).trim() : null;
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 50));

    let rows = [];
    if (group === 'warga') {
      let sql = `SELECT nama, no_telepon AS phone, COALESCE(kelurahan, 'Kebonjati') AS kelurahan, CONCAT('RW ', COALESCE(rw,'-'), '/RT ', COALESCE(rt,'-')) AS jabatan
                 FROM warga WHERE no_telepon IS NOT NULL AND TRIM(no_telepon) != ''`;
      const params = [];
      if (kelurahan) { sql += ' AND kelurahan = ?'; params.push(kelurahan); }
      if (rw) { sql += ' AND rw = ?'; params.push(rw); }
      if (rt) { sql += ' AND rt = ?'; params.push(rt); }
      sql += ` ORDER BY id DESC LIMIT ${limit}`;
      const [wRows] = await pool.execute(sql, params);
      rows = wRows || [];
    } else {
      let categories = ['KELURAHAN', 'KEAMANAN'];
      if (group === 'rtrw') categories = ['RW', 'RT'];
      else if (group === 'posyandu') categories = ['POSYANDU'];
      else if (group === 'all_aparatur') categories = ['KELURAHAN', 'KEAMANAN', 'RW', 'RT', 'POSYANDU'];

      const placeholders = categories.map(() => '?').join(',');
      let sql = `SELECT nama_pejabat AS nama, no_wa AS phone, kelurahan, jabatan
                 FROM aparatur_kelurahan
                 WHERE is_active = 1 AND kategori IN (${placeholders}) AND no_wa IS NOT NULL AND TRIM(no_wa) != '' AND no_wa != '-'`;
      const params = [...categories];
      if (kelurahan) { sql += ' AND kelurahan = ?'; params.push(kelurahan); }
      if (rw) { sql += ' AND wilayah_rw = ?'; params.push(rw); }
      if (rt) { sql += ' AND wilayah_rt = ?'; params.push(rt); }
      sql += ` ORDER BY id ASC LIMIT ${limit}`;
      const [aRows] = await pool.execute(sql, params);
      rows = aRows || [];
    }

    // Normalisasi & deduplikasi nomor WA valid (>= 10 digit)
    const seen = new Set();
    const recipients = [];
    for (const r of rows) {
      const norm = whatsappService.formatPhoneNumber(r.phone);
      if (!norm || norm.length < 10 || seen.has(norm)) continue;
      seen.add(norm);
      recipients.push({
        phone: norm,
        nama: r.nama || 'Warga',
        kelurahan: r.kelurahan || kelurahan || 'Lintas Kelurahan',
        jabatan: r.jabatan || group
      });
    }

    return res.json({
      success: true,
      data: {
        group,
        kelurahan: kelurahan || 'ALL',
        total: recipients.length,
        recipients
      }
    });
  } catch (err) {
    console.error('Error loading WhatsApp recipients:', err);
    return res.status(500).json({ success: false, message: 'Gagal memuat daftar nomor WhatsApp dari database.' });
  }
});

// POST /api/whatsapp/broadcast-kelurahan - Broadcast Multi-Penerima (SuperAdmin lintas wilayah, Admin Kelurahan/Lurah/RW terkunci ke wilayahnya)
router.post('/broadcast-kelurahan', requireAuth, requireRole('superadmin', 'admin_kelurahan', 'admin', 'lurah', 'ketua_rw'), async (req, res) => {
  try {
    const user = req.session.user || {};
    const isSuper = user.role === 'superadmin';
    const { recipients = [], message, event_type = 'PLATFORM_BROADCAST', kelurahan_label = 'Lintas Kelurahan' } = req.body || {};
    const effectiveKelLabel = isSuper ? kelurahan_label : `Kel. ${user.kelurahan || 'Wilayah Anda'}`;
    if (!message || !String(message).trim()) {
      return res.status(400).json({ success: false, message: 'Isi pesan broadcast wajib diisi.' });
    }
    if (!Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({ success: false, message: 'Minimal 1 nomor penerima wajib diisi.' });
    }

    const batch = recipients.slice(0, 50);
    const results = [];
    let sent = 0;
    let failed = 0;

    for (const r of batch) {
      try {
        const resItem = await whatsappService.dispatchMessage({
          phone: r.phone,
          message: String(message),
          nama: r.nama || r.kelurahan || 'Warga / Aparatur',
          eventType: event_type,
          isBroadcast: batch.length > 1
        });
        sent += 1;
        results.push({ phone: r.phone, nama: r.nama || '', status: resItem.status || 'SENT' });
      } catch (err) {
        failed += 1;
        results.push({ phone: r.phone, nama: r.nama || '', status: 'FAILED', error: err.message });
      }
    }

    liveOpsService.emitEvent({
      severity: failed > 0 ? 'WARN' : 'SUCCESS',
      module: 'whatsapp_gateway',
      actor: user.username || 'admin',
      role: user.role || 'admin_kelurahan',
      kelurahan: effectiveKelLabel,
      action: 'KELURAHAN_BROADCAST',
      summary: `WA Broadcast (${event_type}) ke ${effectiveKelLabel}: ${sent} terkirim, ${failed} gagal`
    });

    auditTrailService.record({
      actor: user,
      action: 'WHATSAPP_BROADCAST',
      module: 'whatsapp',
      targetId: effectiveKelLabel,
      kodeKelurahan: user.kode_kelurahan || null,
      summary: `Broadcast WA (${event_type}) ke ${batch.length} nomor (${effectiveKelLabel}): ${sent} terkirim, ${failed} gagal`,
      ipAddress: req.ip
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Broadcast selesai: ${sent} terkirim, ${failed} gagal.`,
      data: { total: batch.length, sent, failed, results }
    });
  } catch (err) {
    console.error('Error broadcasting WhatsApp:', err);
    return res.status(500).json({ success: false, message: err.message || 'Gagal menjalankan broadcast WhatsApp.' });
  }
});

module.exports = router;
