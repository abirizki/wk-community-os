/**
 * src/services/kanaya.service.js
 * Kanaya AI v2 — Hybrid Role-Scoped Database-Grounded Reasoning Engine
 *
 * Architecture:
 * - Server-enforced RBAC & Multi-Tenant scoping (kode_kelurahan, kode_kecamatan, active_tenant, rw, rt, no_kk)
 * - Read-only Database Grounding Toolkit (`kanaya.tools.js`) — zero SQL injection, zero cross-tenant leakage
 * - Optional Gemini 2.5 Flash synthesis (`kanaya.gemini.js`, Free Tier compatible) using 8-turn conversation history
 * - Automatic zero-error fallback to Deterministic Grounded Engine when GEMINI_API_KEY is unset or rate-limited
 * - Zero fabricated fallback data & strict High-Stakes Human-in-the-Loop guardrails
 */

const crypto = require('crypto');
const { searchSop } = require('./kanaya.sop');
const { getJabarKnowledgeBundle, JABAR_EMERGENCY_NUMBERS } = require('./kanaya.jabar');
const tools = require('./kanaya.tools');
const geminiClient = require('./kanaya.gemini');

// Route Allowlist for Navigation Action Chips
const ALLOWED_NAV_ROUTES = [
  '/login',
  '/dashboard',
  '/dashboard/dokumen',
  '/dashboard/dokumen?action=new',
  '/dashboard/bansos',
  '/dashboard/desil',
  '/dashboard/posyandu',
  '/dashboard/aparatur',
  '/dashboard/kk',
  '/dashboard/keuangan',
  '/dashboard/scanner',
  '/dashboard/command-center',
  '/dashboard/users',
  '/dashboard/whatsapp',
  '/dashboard/pengaduan',
  '/dashboard/pbb',
  '/dashboard/maturity'
];

class KanayaService {
  /**
   * Main Pipeline:
   * normalize -> classify -> authorize & ground -> synthesize (Gemini or Deterministic) -> validate -> respond
   */
  async processQuery({ message, history = [], user = {} }) {
    const requestId = crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const cleanMsg = (message || '').trim();
    const rawLower = cleanMsg.toLowerCase();

    const context = this._buildContext(user);
    const scope = tools.resolveScope(context);
    const classification = this._classifyIntent(cleanMsg, context);
    const intent = classification.intent;

    // 1. Greeting (fast deterministic response, zero API quota usage)
    if (intent === 'greeting') {
      const greetingData = this._handleGreeting(context, scope);
      return this._finalizeResponse({
        reply: greetingData.reply,
        chips: greetingData.chips,
        intent,
        confidence: 'high',
        rationale: ['Pengguna menyampaikan salam pembuka.'],
        evidence: [],
        limitations: [],
        needsHuman: false,
        engine: 'deterministic-grounded',
        requestId
      });
    }

    // 2. High-Stakes Guardrail (always human-in-the-loop)
    if (intent === 'high_stakes_decision') {
      const wilayahName = scope.namaKelurahan ? `Kelurahan ${scope.namaKelurahan}` : 'Kelurahan setempat';
      const reply = `Sampurasun **${context.nama}**. Terkait kepastian kelayakan bantuan sosial, diagnosis medis, atau pengesahan hukum dokumen:\n\n` +
        `• **Penetapan Bansos**: Keputusan final penerima bansos (PKH, BPNT, Muskel) ditetapkan melalui **Musyawarah Kelurahan (Muskel)** bersama RT, RW, TKSK, dan Dinas Sosial berdasarkan Desil DTSEN.\n` +
        `• **Kesehatan & Posyandu**: Diagnosis klinis atau status gizi medis wajib diperiksa langsung oleh tenaga kesehatan Puskesmas/dokter.\n` +
        `• **Pengesahan Surat**: TTE resmi diterbitkan oleh Lurah ${wilayahName} setelah verifikasi berjenjang RT/RW.\n\n` +
        `Anda dapat mengajukan koreksi/sanggah desil atau menghubungi pengurus wilayah melalui menu di bawah.`;

      return this._finalizeResponse({
        reply,
        chips: [
          { label: 'Ajukan Sanggah / Koreksi Desil', type: 'navigate', url: '/dashboard/desil' },
          { label: 'Kontak Pengurus RT/RW', type: 'navigate', url: '/dashboard/aparatur' }
        ],
        intent,
        confidence: 'medium',
        rationale: ['Pertanyaan menyangkut penetapan kelayakan bansos, diagnosis klinis, atau putusan hukum resmi.'],
        evidence: [],
        limitations: ['AI Kanaya tidak berwenang menetapkan kelulusan bansos atau diagnosa medis.'],
        needsHuman: true,
        engine: 'deterministic-guardrail',
        requestId
      });
    }

    // 3. Gather Role-Scoped Database Grounding + Matched SOP
    const matchedSop = classification.sop || searchSop(cleanMsg);
    const grounding = await this._gatherGrounding(intent, context, scope, matchedSop);

    // 4. Build Deterministic Grounded Reply (used as primary when no API key, or instant fallback on 429/timeout)
    const deterministic = this._buildDeterministicReply(intent, context, scope, grounding, matchedSop, rawLower);

    // 5. Optional Gemini 2.5 Flash Synthesis (if GEMINI_API_KEY is configured in .env)
    // Skip Gemini only when guest asks pure static SOP that already has exact official text
    let finalReply = deterministic.reply;
    let engine = 'deterministic-grounded';
    const rationale = [...deterministic.rationale];
    const limitations = [...deterministic.limitations];

    const shouldTryGemini = geminiClient.isGeminiConfigured() && intent !== 'public_sop';
    const enableWebSearch = intent === 'jabar_public_admin';
    if (shouldTryGemini) {
      const geminiRes = await geminiClient.generateGroundedReply({
        message: cleanMsg,
        history,
        context,
        scopeLabel: scope.label,
        groundedData: grounding.payload,
        matchedSop,
        enableWebSearch
      });

      if (geminiRes.usedGemini && geminiRes.reply) {
        finalReply = geminiRes.reply;
        engine = geminiRes.model || 'gemini-flash-latest';
        rationale.push(
          enableWebSearch
            ? `Disintesis dengan ${engine} + Google Search Grounding (khusus info publik Jabar).`
            : `Disintesis dengan ${engine} berbasis data ter-scope (${scope.label}).`
        );
      } else if (geminiRes.reason && geminiRes.reason !== 'NO_API_KEY') {
        limitations.push(`Fallback ke mode deterministik (${geminiRes.reason}).`);
      }
    }

    return this._finalizeResponse({
      reply: finalReply,
      chips: deterministic.chips,
      intent,
      confidence: engine.startsWith('gemini') ? 'high' : deterministic.confidence,
      rationale,
      evidence: grounding.evidence,
      limitations,
      needsHuman: false,
      engine,
      requestId
    });
  }

  // ================= CONTEXT & INTENT CLASSIFICATION =================

  _buildContext(user) {
    const rawRole = (user?.role || 'guest').toLowerCase();
    const normalizedRole = rawRole === 'admin' ? 'admin_kelurahan' : rawRole;
    return {
      userId: user?.id || null,
      username: user?.username || 'tamu',
      nama: user?.nama || (normalizedRole === 'guest' ? 'Wargi' : 'Warga'),
      role: normalizedRole,
      activeNik: user?.active_nik || null,
      noKk: user?.no_kk || null,
      rt: user?.rt || null,
      rw: user?.rw || null,
      kelurahan: user?.kelurahan || user?.nama_kelurahan || null,
      kecamatan: user?.kecamatan || user?.nama_kecamatan || null,
      kota: user?.kota || 'Kota Sukabumi',
      kodeKelurahan: user?.kode_kelurahan || null,
      kodeKecamatan: user?.kode_kecamatan || null,
      activeTenant: user?.active_tenant || null
    };
  }

  _classifyIntent(msg, context) {
    const q = msg.toLowerCase();
    const role = context.role;

    // 1. High-stakes guardrail
    if (
      q.includes('pasti dapat bansos') ||
      q.includes('pasti lolos') ||
      q.includes('keluarga saya layak tidak') ||
      q.includes('tentukan bantuan') ||
      q.includes('diagnosa penyakit') ||
      q.includes('stunting parah tidak') ||
      q.includes('legalitas hukum') ||
      q.includes('sahkan langsung')
    ) {
      return { intent: 'high_stakes_decision' };
    }

    // 2. Greeting (only short greeting messages so "halo, cek antrean surat" still routes to antrean!)
    const isShortGreeting = msg.length <= 45 && (
      /\b(halo|hai|hello|sampurasun|selamat pagi|selamat siang|selamat sore|selamat malam|terima kasih|hatur nuhun)\b/i.test(q)
    );
    if (isShortGreeting && !q.includes('surat') && !q.includes('bansos') && !q.includes('antrean') && !q.includes('server') && !q.includes('analitik')) {
      return { intent: 'greeting' };
    }

    // 3. SuperAdmin Live Ops & Telemetry
    if (
      role === 'superadmin' &&
      (q.includes('live ops') || q.includes('server') || q.includes('ram') || q.includes('cpu') ||
       q.includes('disk') || q.includes('error') || q.includes('latency') || q.includes('online') ||
       q.includes('maintenance') || q.includes('sla') || q.includes('overdue') || q.includes('kesehatan sistem'))
    ) {
      return { intent: 'superadmin_live_ops' };
    }

    // 4. Tenant & Wilayah Registry (SuperAdmin / Walikota / Camat)
    if (
      ['superadmin', 'walikota', 'camat'].includes(role) &&
      (q.includes('tenant') || q.includes('onboarding') || q.includes('daftar kelurahan') || q.includes('wilayah mana') ||
       (q.includes('kelurahan') && (q.includes('live') || q.includes('aktif') || q.includes('mana') || q.includes('berapa'))))
    ) {
      return { intent: 'tenant_registry' };
    }

    // 5. Work Queue & Complaints (RT / RW / Lurah / Admin / Staf / Camat / SuperAdmin)
    if (
      (q.includes('antrean') || q.includes('verifikasi') || q.includes('tugas') || q.includes('menunggu') || q.includes('pengaduan') || q.includes('aduan')) &&
      ['superadmin', 'camat', 'ketua_rt', 'ketua_rw', 'admin_rw', 'admin_kelurahan', 'lurah', 'staf_kelurahan'].includes(role)
    ) {
      return { intent: 'field_work_queue' };
    }

    // 6. Regional Analytics (SuperAdmin / Walikota / Camat / Lurah / Admin / RW / RT)
    if (
      (q.includes('analitik') || q.includes('backlog') || q.includes('ringkasan') || q.includes('statistik') ||
       q.includes('performa') || q.includes('tren') || q.includes('pbb') || q.includes('desil') ||
       q.includes('jumlah warga') || q.includes('berapa warga') || q.includes('kematangan data')) &&
      ['superadmin', 'walikota', 'camat', 'lurah', 'admin_kelurahan', 'staf_kelurahan', 'ketua_rw', 'admin_rw', 'ketua_rt'].includes(role)
    ) {
      return { intent: 'regional_analytics' };
    }

    // 7. Personal Document / Complaint / PBB Status
    if (
      (q.includes('surat') || q.includes('dokumen') || q.includes('pengajuan') || q.includes('pengaduan') || q.includes('pbb')) &&
      (q.includes('saya') || q.includes('status') || q.includes('sampai mana') || q.includes('sudah jadi') || q.includes('diproses') || q.includes('cek'))
    ) {
      return { intent: 'my_service_status' };
    }

    // 8. Family Bansos Status
    if (
      (q.includes('bansos') || q.includes('pkh') || q.includes('bpnt') || q.includes('bantuan')) &&
      (q.includes('keluarga') || q.includes('saya') || q.includes('dapat') || q.includes('status') || q.includes('cek'))
    ) {
      return { intent: 'family_service_status' };
    }

    // 9. Posyandu & Health
    if (
      q.includes('posyandu') || q.includes('timbang') || q.includes('balita') ||
      q.includes('lansia') || q.includes('kia') || q.includes('kms') ||
      q.includes('imunisasi') || q.includes('stunting')
    ) {
      return { intent: 'posyandu_schedule_and_health' };
    }

    // 10. Aparatur, RT/RW, Babinsa, Bhabinkamtibmas & Nomor Darurat Lokal
    if (
      q.includes('kontak') || q.includes('nomor') || /\b(wa|whatsapp|no wa|no hp|hp|lurah|rt saya|rw saya)\b/i.test(q) ||
      q.includes('babinsa') || q.includes('bhabin') || q.includes('ketua rt') || q.includes('ketua rw') ||
      q.includes('aparatur') || q.includes('pejabat') || q.includes('darurat') || q.includes('damkar') ||
      q.includes('ambulans') || q.includes('polsek') || q.includes('puskesmas') || q.includes('112')
    ) {
      return { intent: 'contact_directory' };
    }

    // 11. Administrasi & Pejabat Publik Provinsi Jawa Barat (Gubernur, Sapawarga, Disdukcapil, IKD)
    if (
      q.includes('gubernur') || q.includes('wakil gubernur') || q.includes('pemprov') ||
      q.includes('jawa barat') || /\bjabar\b/i.test(q) || q.includes('sapawarga') ||
      q.includes('disdukcapil') || q.includes('dukcapil') || /\bikd\b/i.test(q) ||
      q.includes('ktp digital') || q.includes('pindah domisili') || q.includes('skpwni') ||
      q.includes('akta kelahiran') || q.includes('akta kematian')
    ) {
      return { intent: 'jabar_public_admin' };
    }

    // 12. Public SOP
    const matchedSop = searchSop(msg);
    if (matchedSop) {
      return { intent: 'public_sop', sop: matchedSop };
    }

    return { intent: 'unknown' };
  }

  // ================= GROUNDING DATA COLLECTOR =================

  async _gatherGrounding(intent, context, scope, matchedSop) {
    const payload = {};
    const evidence = [];
    const nowIso = new Date().toISOString();

    if (intent === 'superadmin_live_ops') {
      const liveOps = await tools.getSuperAdminLiveOps(context);
      if (liveOps) {
        payload.liveOps = liveOps;
        evidence.push({ label: 'Telemetri Live Ops & SLA', source: 'RuntimeMetrics + LiveOpsService + MySQL', as_of: nowIso, scope: scope.label });
      }
    } else if (intent === 'tenant_registry') {
      const reg = await tools.getTenantRegistrySummary(context);
      if (reg) {
        payload.tenantRegistry = reg;
        evidence.push({ label: 'Tenant & Wilayah Registry', source: 'Master Wilayah + MySQL Multi-Tenant', as_of: nowIso, scope: scope.label });
      }
    } else if (intent === 'field_work_queue') {
      const queue = await tools.getWorkQueueAndComplaints(context);
      if (queue) {
        payload.workQueue = queue;
        evidence.push({ label: 'Antrean Layanan & Pengaduan', source: 'MySQL dokumen_request & pengaduan', as_of: nowIso, scope: scope.label });
      }
    } else if (intent === 'regional_analytics') {
      const demo = await tools.getRegionalDemographics(context);
      if (demo) {
        payload.demographics = demo;
        evidence.push({ label: 'Analitik Wilayah Ter-Scope', source: 'MySQL warga, kartu_keluarga, dokumen_request, pbb, desil', as_of: nowIso, scope: scope.label });
      }
      if (context.role === 'superadmin') {
        const liveOps = await tools.getSuperAdminLiveOps(context);
        if (liveOps) payload.liveOps = liveOps;
      }
    } else if (intent === 'my_service_status' || intent === 'family_service_status') {
      const mySvc = await tools.getMyCitizenServices(context);
      if (mySvc) {
        payload.citizenServices = mySvc;
        evidence.push({ label: 'Status Layanan Pribadi/Keluarga', source: 'MySQL dokumen_request, bansos_pengajuan, pengaduan, pbb', as_of: nowIso, scope: mySvc.scope });
      }
    } else if (intent === 'posyandu_schedule_and_health') {
      const pos = await tools.getPosyanduSummary(context);
      if (pos) {
        payload.posyandu = pos;
        evidence.push({ label: 'Jadwal & Ringkasan Posyandu', source: 'MySQL posyandu & warga', as_of: nowIso, scope: scope.label });
      }
    } else if (intent === 'contact_directory') {
      const dir = await tools.getAparaturDirectory(context);
      if (dir) {
        payload.aparatur = dir;
        evidence.push({ label: 'Direktori Aparatur, Tiga Pilar & Darurat', source: 'MySQL aparatur_kelurahan + wilayah_kelurahan + Katalog Darurat Jabar', as_of: nowIso, scope: scope.label });
      }
    } else if (intent === 'jabar_public_admin') {
      payload.jabarKnowledge = getJabarKnowledgeBundle();
      evidence.push({ label: 'Referensi Administrasi Publik Jawa Barat', source: 'Katalog Layanan Jabar + Google Search Grounding (Publik)', as_of: nowIso, scope: 'Provinsi Jawa Barat' });
    } else if (intent === 'unknown' && geminiClient.isGeminiConfigured()) {
      // Give Gemini a lightweight role-scoped overview so natural/follow-up questions still get grounded answers!
      if (context.role === 'superadmin') {
        payload.liveOps = await tools.getSuperAdminLiveOps(context);
        payload.tenantRegistry = await tools.getTenantRegistrySummary(context);
      } else if (['walikota', 'camat', 'lurah', 'admin_kelurahan', 'staf_kelurahan', 'ketua_rw', 'admin_rw', 'ketua_rt'].includes(context.role)) {
        payload.demographics = await tools.getRegionalDemographics(context);
        payload.workQueue = await tools.getWorkQueueAndComplaints(context);
      } else if (context.role === 'warga') {
        payload.citizenServices = await tools.getMyCitizenServices(context);
      }
      if (Object.keys(payload).length > 0) {
        evidence.push({ label: 'Konteks Data Sesuai Role', source: 'Database BumiWarga (Role-Scoped)', as_of: nowIso, scope: scope.label });
      }
    }

    if (matchedSop) {
      evidence.push({ label: matchedSop.title, source: matchedSop.source_name, as_of: matchedSop.effective_date, scope: 'Publik' });
    }

    return { payload, evidence };
  }

  // ================= DETERMINISTIC GROUNDED RENDERER =================

  _handleGreeting(context, scope) {
    if (context.role === 'guest') {
      return {
        reply: `Sampurasun, Wargi! Wilujeng sumping di Asisten Cerdas Kanaya.\n\nAda yang bisa Kanaya bantu seputar pendaftaran akun warga, aktivasi kupon RT, persyaratan surat, atau panduan masuk ke aplikasi?`,
        chips: [
          { label: 'Aktivasi Akun dengan Kupon RT', type: 'navigate', url: '/login' },
          { label: 'Syarat Surat Usaha (SKU)', type: 'navigate', url: '/login' }
        ]
      };
    }

    if (context.role === 'superadmin') {
      return {
        reply: `Sampurasun **${context.nama}** (SuperAdmin)! Kanaya siap membantu memantau **Live Ops** (RAM/CPU/Error/SLA), **Tenant Registry** (33 kelurahan), **Platform IAM**, dan analitik multi-kelurahan.`,
        chips: [
          { label: 'Control Panel & Live Ops', type: 'navigate', url: '/dashboard' },
          { label: 'Tenant & Wilayah Registry', type: 'navigate', url: '/dashboard/command-center' },
          { label: 'Platform IAM & Otoritas', type: 'navigate', url: '/dashboard/users' }
        ]
      };
    }

    return {
      reply: `Sampurasun **${context.nama}**! Wilujeng sumping di Asisten Cerdas Kanaya.\nScope aktif Anda: **${scope.label}**.\nAda yang bisa Kanaya bantu seputar surat online, pengaduan, bantuan sosial, atau data wilayah Anda?`,
      chips: [
        { label: 'Layanan Surat Digital', type: 'navigate', url: '/dashboard/dokumen' },
        { label: 'Informasi Bantuan Sosial', type: 'navigate', url: '/dashboard/bansos' },
        { label: 'Direktori Aparatur', type: 'navigate', url: '/dashboard/aparatur' }
      ]
    };
  }

  _buildDeterministicReply(intent, context, scope, grounding, matchedSop) {
    const chips = [];
    const rationale = [];
    const limitations = [];
    let confidence = 'high';
    let reply = '';

    switch (intent) {
      case 'superadmin_live_ops': {
        const lo = grounding.payload.liveOps;
        chips.push({ label: 'Buka Live Ops Center', type: 'navigate', url: '/dashboard' });
        chips.push({ label: 'Tenant & Wilayah Registry', type: 'navigate', url: '/dashboard/command-center' });
        if (!lo) {
          reply = 'Akses telemetri Live Ops hanya tersedia untuk SuperAdmin.';
          confidence = 'low';
        } else {
          const maintLabel = lo.maintenance?.global
            ? 'AKTIF (GLOBAL)'
            : ((lo.maintenance?.kelurahan || []).length > 0 ? `AKTIF (${lo.maintenance.kelurahan.length} kelurahan)` : 'Normal (Nonaktif)');
          reply = `**Ringkasan Live Operations Platform (SuperAdmin):**\n\n` +
            `• **Server**: RAM **${lo.server.ramUsedPercent ?? '-'}%** • Heap **${lo.server.heapUsedMb ?? '-'} MB** • Disk **${lo.server.diskUsedPercent ?? '-'}%**\n` +
            `• **APM (15m)**: **${lo.apm.rpm} RPM** • Avg Latency **${lo.apm.avgLatencyMs}ms** (P95: ${lo.apm.p95LatencyMs}ms) • Error 5xx **${lo.apm.error5xxRate}%**\n` +
            `• **Sesi Online Aktif**: **${lo.onlineSessions ?? 'Tidak terhubung DB'}** sesi\n` +
            `• **SLA Overdue**: **${lo.slaOverdue.dokumenOver24h ?? '-'}** surat (>24 jam) • **${lo.slaOverdue.pengaduanOver48h ?? '-'}** pengaduan (>48 jam)\n` +
            `• **Mode Maintenance**: **${maintLabel}**`;
          rationale.push('Mengambil snapshot real-time dari RuntimeMetrics, LiveOpsService, dan MySQL.');
        }
        break;
      }

      case 'tenant_registry': {
        const reg = grounding.payload.tenantRegistry;
        chips.push({ label: 'Buka Tenant & Wilayah Registry', type: 'navigate', url: '/dashboard/command-center' });
        if (!reg) {
          reply = 'Data Tenant Registry hanya dapat diakses oleh SuperAdmin, Walikota, atau Camat.';
          confidence = 'low';
        } else if (!reg.dbAvailable) {
          reply = `Master wilayah memuat **${reg.totalMasterKelurahan} kelurahan** (${scope.label}), namun koneksi agregasi database multi-tenant sedang tidak tersedia.`;
          confidence = 'low';
          limitations.push('Database multi-tenant tidak dapat diakses saat ini.');
        } else {
          const topList = reg.topActiveTenants.length > 0
            ? reg.topActiveTenants.map(t => `• **Kel. ${t.nama_kelurahan}** (Kec. ${t.nama_kecamatan}): **${t.warga}** warga, **${t.users}** akun`).join('\n')
            : '• Belum ada kelurahan dengan data warga/akun tercatat.';
          reply = `**Ringkasan Tenant & Wilayah (${scope.label}):**\n` +
            `• Total Master Wilayah: **${reg.totalMasterKelurahan} kelurahan**\n` +
            `• Kelurahan Aktif / Onboarding: **${reg.activeOrOnboardingCount} kelurahan**\n\n` +
            `**Kelurahan Teraktif di Database:**\n${topList}`;
          rationale.push('Agregasi langsung tabel wilayah_kelurahan, warga, dan users.');
        }
        break;
      }

      case 'field_work_queue': {
        const q = grounding.payload.workQueue;
        chips.push({ label: 'Buka Antrean Dokumen', type: 'navigate', url: '/dashboard/dokumen' });
        if (!q || !q.dbAvailable) {
          reply = `Sampurasun **${context.nama}**. Kanaya belum dapat mengambil jumlah antrean terbaru di **${scope.label}** karena kendala koneksi database. Silakan periksa langsung melalui menu Layanan Dokumen.`;
          confidence = 'low';
          limitations.push('Gagal mengambil antrean dari MySQL (tidak menampilkan angka perkiraan).');
        } else {
          reply = `Sampurasun Pak/Ibu **${context.nama}** (${context.role.toUpperCase()})!\n\n` +
            `Ringkasan antrean operasional untuk **${scope.label}**:\n` +
            `• **Permohonan Surat Menunggu Verifikasi**: **${q.pendingDocuments ?? 0} berkas**\n` +
            `• **Pengaduan Warga Terbuka**: **${q.openComplaints ?? 0} tiket**\n\n` +
            (q.pendingDocuments > 0
              ? 'Silakan buka menu Layanan Dokumen untuk memproses verifikasi digital.'
              : 'Tidak ada antrean surat tertunda saat ini di wilayah Anda.');
          rationale.push(`Query antrean dokumen & pengaduan ter-scope pada ${scope.label}.`);
        }
        break;
      }

      case 'regional_analytics': {
        const d = grounding.payload.demographics;
        chips.push({ label: 'Buka Dashboard Analitik', type: 'navigate', url: '/dashboard' });
        if (!d || !d.dbAvailable) {
          reply = `Sampurasun **${context.nama}**. Data analitik untuk **${scope.label}** belum dapat dimuat karena koneksi database sedang tidak tersedia (Total Warga Terdata belum terverifikasi).`;
          confidence = 'low';
          limitations.push('Koneksi MySQL tidak tersedia.');
        } else {
          reply = `**Ringkasan Analitik Wilayah (${scope.label}):**\n\n` +
            `• **Total Warga Terdata**: **${d.totalWarga ?? 0} jiwa** (**${d.totalKK ?? 0} KK**)\n` +
            `• **Layanan Surat Digital**: **${d.dokumenTotal ?? 0}** permohonan (**${d.dokumenSelesai ?? 0}** selesai/disetujui)\n` +
            `• **Pengaduan Warga**: **${d.pengaduanTotal ?? 0}** total (**${d.pengaduanTerbuka ?? 0}** masih terbuka)\n` +
            `• **Keluarga Desil 1–2**: **${d.keluargaDesil12 ?? 0} keluarga**\n` +
            `• **Realisasi PBB**: **${d.pbbLunas ?? 0}** lunas dari **${d.pbbTotal ?? 0}** objek pajak`;
          rationale.push(`Agregasi langsung database untuk scope ${scope.label}.`);
        }
        break;
      }

      case 'my_service_status': {
        const svc = grounding.payload.citizenServices;
        chips.push({ label: 'Buka Layanan Surat', type: 'navigate', url: '/dashboard/dokumen' });
        if (!context.activeNik && !context.noKk) {
          reply = `Sampurasun! Untuk memeriksa status surat, pengaduan, atau PBB pribadi, silakan masuk menggunakan akun warga Anda terlebih dahulu.`;
          chips.unshift({ label: 'Masuk ke Layanan', type: 'navigate', url: '/login' });
          limitations.push('Memerlukan autentikasi akun warga.');
        } else if (!svc || !svc.dbAvailable) {
          reply = `Kanaya belum dapat memeriksa status layanan pribadi Anda saat ini karena kendala koneksi database. Silakan cek langsung di menu Layanan Surat.`;
          confidence = 'low';
          limitations.push('Koneksi MySQL tidak tersedia.');
        } else {
          const docLines = svc.dokumen.length > 0
            ? svc.dokumen.map(r => `• **${r.jenis_surat || 'Surat'}** — Status: **${r.status}**${r.nomor_surat ? ` (No: ${r.nomor_surat})` : ''}`).join('\n')
            : '• Belum ada pengajuan surat tercatat.';
          const compLines = svc.pengaduan.length > 0
            ? `\n\n**Pengaduan Terakhir:**\n` + svc.pengaduan.slice(0, 3).map(c => `• ${c.judul || c.kategori} — **${c.status}**`).join('\n')
            : '';
          reply = `Berikut status layanan Anda (${svc.scope}):\n\n**Riwayat Surat Terakhir:**\n${docLines}${compLines}`;
          rationale.push('Mengambil riwayat layanan pribadi dari MySQL berdasarkan NIK/KK aktif.');
        }
        break;
      }

      case 'family_service_status': {
        const svc = grounding.payload.citizenServices;
        chips.push({ label: 'Buka Informasi Bansos', type: 'navigate', url: '/dashboard/bansos' });
        if (!context.activeNik) {
          reply = 'Untuk memeriksa status bantuan sosial keluarga, silakan masuk ke akun warga Anda terlebih dahulu.';
          limitations.push('Memerlukan autentikasi akun warga.');
        } else if (!svc || !svc.dbAvailable) {
          reply = 'Kanaya belum dapat memverifikasi data bansos keluarga saat ini karena kendala koneksi database.';
          confidence = 'low';
          limitations.push('Koneksi MySQL tidak tersedia.');
        } else if (svc.bansos.length > 0) {
          const lines = svc.bansos.map(b => `• **${b.program || 'Bansos'}** — Status: **${b.status_penyaluran || 'Terdaftar'}**`).join('\n');
          reply = `Catatan kepesertaan bantuan sosial keluarga Anda (${svc.scope}):\n\n${lines}`;
        } else {
          reply = `Halo **${context.nama}**, saat ini belum ditemukan catatan kepesertaan bantuan sosial aktif pada database untuk akun Anda (${svc.scope}). Anda dapat mengecek peringkat Desil atau berkonsultasi dengan Ketua RT setempat.`;
        }
        rationale.push('Audit kepesertaan bansos dari MySQL berdasarkan NIK aktif.');
        break;
      }

      case 'posyandu_schedule_and_health': {
        const pos = grounding.payload.posyandu;
        chips.push({ label: 'Buka Buku KIA & Posyandu', type: 'navigate', url: '/dashboard/posyandu' });
        if (!pos) {
          reply = 'Silakan buka menu Posyandu untuk melihat jadwal dan layanan kesehatan keluarga.';
        } else {
          const schedLines = pos.upcomingSchedules.length > 0
            ? pos.upcomingSchedules.map(s => `• **${s.nama_posyandu}**${s.tanggal ? ` (${s.tanggal})` : ''}${s.lokasi ? ` — ${s.lokasi}` : ''}`).join('\n')
            : '• Belum ada jadwal Posyandu mendatang yang tercatat di database untuk wilayah Anda.';
          reply = `**Informasi Posyandu (${scope.label}):**\n\n${schedLines}` +
            (context.role === 'warga' ? `\n\nData keluarga terdeteksi: **${pos.familyBalitaCount} balita**, **${pos.familyLansiaCount} lansia**.` : '');
          rationale.push('Mengambil jadwal Posyandu aktual dari database.');
        }
        break;
      }

      case 'contact_directory': {
        const dir = grounding.payload.aparatur;
        chips.push({ label: 'Buka Direktori Aparatur', type: 'navigate', url: '/dashboard/aparatur' });
        const emergencyText = `\n\n**Nomor Penting Darurat (Jawa Barat / Nasional):**\n` +
          JABAR_EMERGENCY_NUMBERS.slice(0, 4).map(e => `• **${e.number}** — ${e.label}`).join('\n');

        if (!dir || !dir.dbAvailable) {
          reply = `Kanaya belum dapat memuat direktori kontak aparatur (${scope.label}) karena kendala koneksi database.${emergencyText}`;
          confidence = 'low';
          limitations.push('Koneksi database aparatur gagal (tidak menggunakan nomor dummy).');
        } else {
          const lines = [];
          if (dir.lurah) lines.push(`• **${dir.lurah.jabatan || 'Lurah'}**: ${dir.lurah.nama}${dir.lurah.no_wa ? ` (${dir.lurah.no_wa})` : ''}`);
          if (dir.sekretarisLurah) lines.push(`• **${dir.sekretarisLurah.jabatan}**: ${dir.sekretarisLurah.nama}${dir.sekretarisLurah.no_wa ? ` (${dir.sekretarisLurah.no_wa})` : ''}`);
          if (dir.babinsa) {
            lines.push(`• **Babinsa TNI AD**: ${dir.babinsa.nama}${dir.babinsa.no_wa ? ` (${dir.babinsa.no_wa})` : ''}`);
            if (dir.babinsa.wa_link) chips.push({ label: `WhatsApp Babinsa`, type: 'whatsapp', url: dir.babinsa.wa_link });
          }
          if (dir.bhabinkamtibmas) {
            lines.push(`• **Bhabinkamtibmas Polri**: ${dir.bhabinkamtibmas.nama}${dir.bhabinkamtibmas.no_wa ? ` (${dir.bhabinkamtibmas.no_wa})` : ''}`);
            if (dir.bhabinkamtibmas.wa_link) chips.push({ label: `WhatsApp Bhabinkamtibmas`, type: 'whatsapp', url: dir.bhabinkamtibmas.wa_link });
          }
          if (dir.myRw) {
            lines.push(`• **Ketua RW ${dir.myRw.rw || dir.userRw || ''}**: ${dir.myRw.nama}${dir.myRw.no_wa ? ` (${dir.myRw.no_wa})` : ''}`);
          }
          if (dir.myRt) {
            lines.push(`• **Ketua RT ${dir.myRt.rt || dir.userRt || ''}**: ${dir.myRt.nama}${dir.myRt.no_wa ? ` (${dir.myRt.no_wa})` : ''}`);
            if (dir.myRt.wa_link) chips.push({ label: `WhatsApp Ketua RT`, type: 'whatsapp', url: dir.myRt.wa_link });
          }
          if (dir.localEmergency && dir.localEmergency.length > 0) {
            for (const le of dir.localEmergency.slice(0, 3)) {
              lines.push(`• **${le.jabatan}**: ${le.nama}${le.no_wa ? ` (${le.no_wa})` : ''}`);
            }
          }

          if (lines.length === 0) {
            reply = `Direktori pejabat & tiga pilar untuk **${dir.kelurahan}** belum diisi oleh Admin Kelurahan di database.${emergencyText}`;
            confidence = 'medium';
            limitations.push('Data pejabat kelurahan/Babinsa/RT belum diisi di Direktori Aparatur.');
          } else {
            reply = `**Kontak Resmi Aparatur & Tiga Pilar (${dir.kelurahan}):**\n\n${lines.join('\n')}${emergencyText}`;
            rationale.push('Mengambil kontak pejabat kelurahan, Babinsa, RT/RW, dan nomor darurat dari MySQL.');
          }
        }
        break;
      }

      case 'jabar_public_admin': {
        const jabar = grounding.payload.jabarKnowledge || getJabarKnowledgeBundle();
        const svcLines = jabar.civicServices.slice(0, 4).map(s => `• **${s.title}**: ${s.summary}`).join('\n');
        const emLines = jabar.emergencyNumbers.slice(0, 4).map(e => `• **${e.number}** (${e.label})`).join('\n');
        reply = `**Informasi Layanan Administrasi Provinsi Jawa Barat:**\n\n${svcLines}\n\n**Nomor Darurat Resmi:**\n${emLines}\n\n*Catatan: Untuk info pejabat publik terkini (seperti Gubernur/Wakil Gubernur Jabar saat ini), pastikan mode Gemini aktif agar Kanaya dapat memverifikasi sumber publik terbaru.*`;
        rationale.push('Menyajikan katalog layanan administrasi resmi Jawa Barat.');
        break;
      }

      case 'public_sop': {
        if (matchedSop) {
          reply = `${matchedSop.body}\n\n*Sumber: ${matchedSop.source_name} (Versi ${matchedSop.version})*`;
          rationale.push(`Mencocokkan katalog SOP resmi '${matchedSop.title}'.`);
          if (matchedSop.quickLink && ALLOWED_NAV_ROUTES.some(r => matchedSop.quickLink.startsWith(r))) {
            chips.push({ label: `Buka ${matchedSop.category}`, type: 'navigate', url: matchedSop.quickLink });
          }
        } else {
          reply = `Maaf **${context.nama}**, panduan SOP spesifik belum ditemukan.`;
          confidence = 'low';
        }
        break;
      }

      default: {
        confidence = 'low';
        if (context.role === 'superadmin') {
          reply = `Sampurasun **${context.nama}**! Sebagai SuperAdmin, Anda dapat menanyakan:\n` +
            `• **Live Ops**: "Bagaimana kesehatan server, RAM, RPM, dan SLA overdue saat ini?"\n` +
            `• **Tenant Registry**: "Kelurahan mana saja yang sudah live atau onboarding?"\n` +
            `• **Analitik Global**: "Tampilkan statistik warga, surat, dan PBB saat ini."`;
          chips.push({ label: 'Control Panel & Live Ops', type: 'navigate', url: '/dashboard' });
          chips.push({ label: 'Tenant & Wilayah Registry', type: 'navigate', url: '/dashboard/command-center' });
        } else {
          reply = `Sampurasun **${context.nama}**! Kanaya siap membantu untuk scope **${scope.label}**. Anda dapat menanyakan:\n` +
            `• **Status Surat & Pengaduan**: "Surat saya sudah sampai mana?"\n` +
            `• **Bansos & Desil**: "Cek bansos keluarga" atau "Syarat sanggah desil"\n` +
            `• **Kontak Wilayah**: "Siapa kontak aparatur atau Ketua RT saya?"\n` +
            `• **SOP Layanan**: "Cara mengajukan SKU" atau "Syarat SKTM"`;
          chips.push({ label: 'Layanan Surat', type: 'navigate', url: '/dashboard/dokumen' });
          chips.push({ label: 'Direktori Aparatur', type: 'navigate', url: '/dashboard/aparatur' });
        }
        rationale.push('Intent umum; menyajikan panduan sesuai role pengguna.');
        break;
      }
    }

    return { reply, chips, rationale, limitations, confidence };
  }

  _finalizeResponse({ reply, chips, intent, confidence, rationale, evidence, limitations, needsHuman, engine, requestId }) {
    const validActionChips = (chips || []).filter(c => {
      if (c.type === 'navigate') return ALLOWED_NAV_ROUTES.some(allowed => c.url.startsWith(allowed));
      if (c.type === 'whatsapp') return typeof c.url === 'string' && c.url.startsWith('https://wa.me/');
      return false;
    });

    return {
      success: true,
      reply,
      action_chips: validActionChips,
      answer_meta: {
        intent,
        confidence,
        engine,
        rationale,
        evidence,
        limitations,
        needs_human: needsHuman,
        request_id: requestId
      }
    };
  }
}

module.exports = new KanayaService();
