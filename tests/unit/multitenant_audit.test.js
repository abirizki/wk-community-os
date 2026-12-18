/**
 * tests/unit/multitenant_audit.test.js
 * Unit Verification for Multi-Tenant Isolation Guard & Persistent Audit Trail (UU PDP)
 */

const assert = require('assert');
const {
  resolveTenantScope,
  attachTenantScope,
  assertSameTenant
} = require('../../src/middleware/tenant.middleware');
const auditTrailService = require('../../src/services/audit_trail.service');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}:`, err.message);
    failed++;
  }
}

console.log('=== RUNNING MULTI-TENANT & AUDIT TRAIL TESTS ===\n');

test('resolveTenantScope: SuperAdmin global without active_tenant', () => {
  const s = resolveTenantScope({ role: 'superadmin' });
  assert.strictEqual(s.isGlobal, true);
  assert.strictEqual(s.kode_kelurahan, null);
});

test('resolveTenantScope: SuperAdmin inspecting Cikole tenant', () => {
  const s = resolveTenantScope({
    role: 'superadmin',
    active_tenant: { kode_kelurahan: '32.72.03.1001', kode_kecamatan: '32.72.03', nama_kelurahan: 'Cikole' }
  });
  assert.strictEqual(s.isGlobal, false);
  assert.strictEqual(s.kode_kelurahan, '32.72.03.1001');
});

test('resolveTenantScope: Admin Kelurahan Cikole strictly locked to Cikole', () => {
  const s = resolveTenantScope({ role: 'admin_kelurahan', kode_kelurahan: '32.72.03.1001', kode_kecamatan: '32.72.03', kelurahan: 'Cikole' });
  assert.strictEqual(s.isGlobal, false);
  assert.strictEqual(s.kode_kelurahan, '32.72.03.1001');
});

test('attachTenantScope: Blocks cross-tenant query spoofing with 403', () => {
  let statusCode = null;
  let nextCalled = false;
  const req = {
    session: { user: { role: 'admin_kelurahan', kode_kelurahan: '32.72.03.1001' } },
    query: { kode_kelurahan: '32.72.03.1004' }, // Attempting to access Kebonjati!
    body: {}
  };
  const res = {
    status: (code) => { statusCode = code; return { json: () => {} }; }
  };
  attachTenantScope(req, res, () => { nextCalled = true; });
  assert.strictEqual(statusCode, 403);
  assert.strictEqual(nextCalled, false);
});

test('attachTenantScope: Allows same-tenant query', () => {
  let nextCalled = false;
  const req = {
    session: { user: { role: 'admin_kelurahan', kode_kelurahan: '32.72.03.1001' } },
    query: { kode_kelurahan: '32.72.03.1001' },
    body: {}
  };
  const res = { status: () => ({ json: () => {} }) };
  attachTenantScope(req, res, () => { nextCalled = true; });
  assert.strictEqual(nextCalled, true);
  assert.strictEqual(req.tenantScope.kode_kelurahan, '32.72.03.1001');
});

test('assertSameTenant: Rejects cross-kelurahan record access (Anti-IDOR)', () => {
  const cikoleScope = resolveTenantScope({ role: 'lurah', kode_kelurahan: '32.72.03.1001' });
  assert.throws(() => {
    assertSameTenant({ id: 10, kode_kelurahan: '32.72.03.1004' }, cikoleScope);
  }, (err) => err.status === 403);
});

test('assertSameTenant: Allows global SuperAdmin across any kelurahan', () => {
  const superScope = resolveTenantScope({ role: 'superadmin' });
  assert.strictEqual(assertSameTenant({ id: 10, kode_kelurahan: '32.72.03.1004' }, superScope), true);
});

test('AuditTrailService: Automatically masks 16-digit NIK/KK in summary (UU PDP)', () => {
  const masked = auditTrailService.maskSensitiveNumbers('Reset akun warga NIK 3272031204900001 berhasil');
  assert.strictEqual(masked, 'Reset akun warga NIK 327203******0001 berhasil');
});

console.log(`\n=== SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
if (failed > 0) process.exit(1);
process.exit(0);
