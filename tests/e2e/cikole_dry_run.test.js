/**
 * tests/e2e/cikole_dry_run.test.js
 * End-to-End Dry-Run Simulation: Onboarding Kelurahan Baru dari Nol (Kelurahan Cikole - 32.72.03.1001)
 *
 * Verifies all 5 operational stages without requiring external network or destructive DB writes:
 *   Stage 1: SuperAdmin 1-Click Bootstrap Admin Cikole & temporary password security
 *   Stage 2: Strict Multi-Tenant Isolation (Cikole vs Kebonjati Anti-Spoofing & Anti-IDOR)
 *   Stage 3: 5-Step Onboarding Readiness (Pejabat, Babinsa, Bhabinkamtibmas & Jabar Emergency Catalog)
 *   Stage 4: Kanaya AI v2.5 Multi-Tenant, Sundanese Fluency & Zero Tech-Stack Verification
 *   Stage 5: Persistent Audit Trail (UU PDP 16-digit NIK/KK auto-masking) & Live Ops Maintenance Toggle
 */

const assert = require('assert');
const userService = require('../../src/services/user.service');
const kanayaService = require('../../src/services/kanaya.service');
const liveOpsService = require('../../src/services/live_ops.service');
const auditTrailService = require('../../src/services/audit_trail.service');
const wilayahRepository = require('../../src/repositories/wilayah.repository');
const { JABAR_REGIONAL_LEADERS, JABAR_EMERGENCY_NUMBERS } = require('../../src/services/kanaya.jabar');
const {
  resolveTenantScope,
  attachTenantScope,
  assertSameTenant
} = require('../../src/middleware/tenant.middleware');

const TECH_JARGON_BLOCKLIST = [
  'mysql', 'database', 'tabel', 'runtimeMetrics', 'liveopsservice',
  'error 5xx', 'p95', 'heap', 'deterministik', 'gemini'
];

function assertZeroTechJargon(text, label) {
  const lower = String(text || '').toLowerCase();
  for (const term of TECH_JARGON_BLOCKLIST) {
    assert.strictEqual(
      lower.includes(term.toLowerCase()),
      false,
      `${label} must NOT expose tech-stack term "${term}"`
    );
  }
}

async function runDryRun() {
  console.log('=== KELURAHAN CIKOLE (32.72.03.1001) END-TO-END DRY-RUN ===\n');
  let passed = 0;
  let failed = 0;

  async function step(name, fn) {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] ${name}:`, err.message);
      failed++;
    }
  }

  // --- STAGE 1: SuperAdmin Bootstrap Admin Kelurahan Cikole ---
  await step('Stage 1.1: Master Wilayah contains Kelurahan Cikole (32.72.03.1001) & Kebonjati (32.72.03.1004)', async () => {
    const cikole = await wilayahRepository.getKelurahanByKode('32.72.03.1001');
    const kebonjati = await wilayahRepository.getKelurahanByKode('32.72.03.1004');
    assert(cikole && cikole.nama_kelurahan === 'Cikole', 'Kelurahan Cikole must exist in master wilayah');
    assert(kebonjati && kebonjati.nama_kelurahan === 'Kebonjati', 'Kelurahan Kebonjati must exist in master wilayah');
  });

  await step('Stage 1.2: SuperAdmin generates strong temporary password for Bootstrap Admin Cikole', async () => {
    const pwd = userService.generateTemporaryPassword('Cikole');
    assert(typeof pwd === 'string' && pwd.length >= 10, 'Temp password must be at least 10 chars');
    assert(pwd.includes('@') && pwd.endsWith('!'), 'Temp password must include complexity symbols');
    assert(pwd.startsWith('Cikole'), 'Temp password should be human-readable with kelurahan prefix');
  });

  // --- STAGE 2: Strict Multi-Tenant Isolation (Cikole vs Kebonjati) ---
  const adminCikole = {
    id: 501,
    username: 'admin.cikole',
    nama: 'Admin Kelurahan Cikole',
    role: 'admin_kelurahan',
    kelurahan: 'Cikole',
    kecamatan: 'Cikole',
    kode_kelurahan: '32.72.03.1001',
    kode_kecamatan: '32.72.03'
  };
  const lurahKebonjati = {
    id: 102,
    username: 'lurah.kebonjati',
    nama: 'Lurah Kebonjati',
    role: 'lurah',
    kelurahan: 'Kebonjati',
    kecamatan: 'Cikole',
    kode_kelurahan: '32.72.03.1004',
    kode_kecamatan: '32.72.03'
  };
  const wargaCikole = {
    id: 701,
    username: '3272031508900002',
    active_nik: '3272031508900002',
    no_kk: '3272031204090001',
    nama: 'Asep Saepudin',
    role: 'warga',
    rt: '002',
    rw: '003',
    kelurahan: 'Cikole',
    kecamatan: 'Cikole',
    kode_kelurahan: '32.72.03.1001',
    kode_kecamatan: '32.72.03'
  };

  await step('Stage 2.1: Admin Cikole CANNOT spoof query to read Kebonjati data (HTTP 403)', async () => {
    let blockedStatus = null;
    const req = {
      session: { user: adminCikole },
      query: { kode_kelurahan: '32.72.03.1004' },
      body: {}
    };
    const res = { status: (s) => { blockedStatus = s; return { json: () => {} }; } };
    attachTenantScope(req, res, () => { throw new Error('Should not call next() on cross-tenant spoof'); });
    assert.strictEqual(blockedStatus, 403);
  });

  await step('Stage 2.2: Lurah Kebonjati CANNOT approve/view Cikole document record (Anti-IDOR 403)', async () => {
    const kebonjatiScope = resolveTenantScope(lurahKebonjati);
    const cikoleDocRecord = { id: 99, kode_kelurahan: '32.72.03.1001', jenis_surat: 'SKU' };
    assert.throws(() => assertSameTenant(cikoleDocRecord, kebonjatiScope), (err) => err.status === 403);
  });

  await step('Stage 2.3: SuperAdmin inspecting Cikole tenant is scoped cleanly to Cikole', async () => {
    const superInspectScope = resolveTenantScope({
      role: 'superadmin',
      active_tenant: { kode_kelurahan: '32.72.03.1001', kode_kecamatan: '32.72.03', nama_kelurahan: 'Cikole' }
    });
    assert.strictEqual(superInspectScope.isGlobal, false);
    assert.strictEqual(superInspectScope.kode_kelurahan, '32.72.03.1001');
  });

  // --- STAGE 3: Onboarding Jabar Civic & Emergency Reference Readiness ---
  await step('Stage 3.1: Official Jabar & Kota Sukabumi Leaders (2025-2030) and Emergency Numbers ready', async () => {
    assert(JABAR_REGIONAL_LEADERS.provinsi.gubernur.includes('Dedi Mulyadi'));
    assert(JABAR_REGIONAL_LEADERS.kota_sukabumi.walikota.includes('Ayep Zaki'));
    const numbers = JABAR_EMERGENCY_NUMBERS.map(e => e.number);
    assert(numbers.includes('112') && numbers.includes('110') && numbers.includes('113') && numbers.includes('119'));
  });

  // --- STAGE 4: Kanaya AI v2.5 Multi-Tenant, Sundanese & Zero Tech-Stack ---
  await step('Stage 4.1: Warga Cikole asks "ari walikota sukabumi saha" -> Accurate & Zero Tech-Stack', async () => {
    const res = await kanayaService.processQuery({ message: 'ari walikota sukabumi saha', user: wargaCikole });
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.answer_meta.intent, 'jabar_public_admin');
    assert(res.reply.includes('Ayep Zaki'), 'Must identify Wali Kota Sukabumi');
    assertZeroTechJargon(res.reply, 'Walikota reply');
  });

  await step('Stage 4.2: Warga Cikole asks "ari gubernur jabar?" -> Accurate & Zero Tech-Stack', async () => {
    const res = await kanayaService.processQuery({ message: 'ari gubernur jabar?', user: wargaCikole });
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.answer_meta.intent, 'jabar_public_admin');
    assert(res.reply.includes('Dedi Mulyadi'), 'Must identify Gubernur Jawa Barat');
    assertZeroTechJargon(res.reply, 'Gubernur reply');
  });

  await step('Stage 4.3: Warga Cikole asks Babinsa & Emergency contacts -> Scoped to Cikole (no fake Kebonjati)', async () => {
    const res = await kanayaService.processQuery({
      message: 'berapa nomor hp babinsa dan nomor darurat wilayah saya?',
      user: wargaCikole
    });
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.answer_meta.intent, 'contact_directory');
    assert(res.reply.includes('Cikole'), 'Must reference Kelurahan Cikole');
    assert(res.reply.includes('112') && res.reply.includes('119'), 'Must include official emergency numbers');
    assert(!res.reply.includes('081322110099'), 'Must NEVER return legacy fake Babinsa number');
    assertZeroTechJargon(res.reply, 'Contact directory reply');
  });

  await step('Stage 4.4: SuperAdmin Live Ops query -> Human-readable & Zero Tech-Stack', async () => {
    const res = await kanayaService.processQuery({
      message: 'Bagaimana kesehatan server dan SLA overdue saat ini?',
      user: { nama: 'SuperAdmin Diskominfo', role: 'superadmin' }
    });
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.answer_meta.intent, 'superadmin_live_ops');
    assertZeroTechJargon(res.reply, 'SuperAdmin Live Ops reply');
  });

  // --- STAGE 5: Maintenance Per-Kelurahan Isolation & Audit Trail Masking ---
  await step('Stage 5.1: Maintenance Mode on Cikole blocks Cikole (by name or code) but does NOT block Kebonjati', async () => {
    liveOpsService.setMaintenance({ scope: 'kelurahan', targetKelurahan: '32.72.03.1001', enabled: true, actor: 'superadmin' });
    const cikoleBlocked = liveOpsService.isMaintenanceBlocked(adminCikole.kelurahan, adminCikole.kode_kelurahan);
    const kebonjatiBlocked = liveOpsService.isMaintenanceBlocked(lurahKebonjati.kelurahan, lurahKebonjati.kode_kelurahan);
    // Reset cleanly after test
    liveOpsService.setMaintenance({ scope: 'kelurahan', targetKelurahan: '32.72.03.1001', enabled: false, actor: 'superadmin' });

    assert.strictEqual(cikoleBlocked, true, 'Cikole must be blocked during Cikole maintenance');
    assert.strictEqual(kebonjatiBlocked, false, 'Kebonjati must remain online during Cikole maintenance');
  });

  await step('Stage 5.2: Audit Trail masks 16-digit NIK/KK and tags Cikole tenant', async () => {
    const entry = await auditTrailService.record({
      actor: adminCikole,
      action: 'APPROVE_DOKUMEN',
      module: 'dokumen',
      targetId: 'DOC-CIKOLE-01',
      kodeKelurahan: '32.72.03.1001',
      summary: 'Pengesahan SKU warga NIK 3272031508900002 KK 3272031204090001'
    });
    assert.strictEqual(entry.kode_kelurahan, '32.72.03.1001');
    assert(!entry.summary.includes('3272031508900002'), 'Raw NIK must be masked');
    assert(!entry.summary.includes('3272031204090001'), 'Raw KK must be masked');
    assert(entry.summary.includes('327203******0002'));
  });

  console.log(`\n=== CIKOLE E2E DRY-RUN SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
  process.exit(0);
}

runDryRun().catch(err => {
  console.error('Fatal E2E Dry-Run error:', err);
  process.exit(1);
});
