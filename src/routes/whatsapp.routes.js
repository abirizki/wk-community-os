/**
 * src/routes/whatsapp.routes.js
 * API Endpoints for WhatsApp Gateway & Citizen Messaging Engine
 * Platform: Bumi Warga Enterprise (Jabar Pintar Digital)
 */

const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');
const whatsappService = require('../services/whatsapp.service');
const liveOpsService = require('../services/live_ops.service');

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

// POST /api/whatsapp/broadcast-kelurahan - Platform Broadcast khusus SuperAdmin (Onboarding / Maintenance / Pengumuman)
router.post('/broadcast-kelurahan', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const { recipients = [], message, event_type = 'PLATFORM_BROADCAST', kelurahan_label = 'Lintas Kelurahan' } = req.body || {};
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
          nama: r.nama || r.kelurahan || 'Admin Kelurahan',
          eventType: event_type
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
      actor: req.session.user?.username || 'superadmin',
      role: 'superadmin',
      kelurahan: kelurahan_label,
      action: 'PLATFORM_BROADCAST',
      summary: `WA Broadcast (${event_type}) ke ${kelurahan_label}: ${sent} terkirim, ${failed} gagal`
    });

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
