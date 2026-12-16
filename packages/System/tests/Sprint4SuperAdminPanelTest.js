const assert = require('assert');
const path = require('path');

const { UserService } = require('../src/User/UserService');
const { RoleService } = require('../src/Role/RoleService');
const { ProfileService } = require('../src/Profile/ProfileService');
const { OrganizationService } = require('../src/Organization/OrganizationService');
const { KelurahanService } = require('../src/Kelurahan/KelurahanService');
const { RWService } = require('../src/RW/RWService');
const { RTService } = require('../src/RT/RTService');
const { OperatorService } = require('../src/Operator/OperatorService');
const { SystemAuthenticationService } = require('../src/Authentication/SystemAuthenticationService');
const { SuperAdminPanelService } = require('../src/AdminPanel/SuperAdminPanelService');
const { SuperAdminDashboard } = require('../src/AdminPanel/SuperAdminDashboard');

function run() {
  const userService = new UserService();
  const roleService = new RoleService();
  const authService = new SystemAuthenticationService({ items: new Map() }, userService);

  const panel = new SuperAdminPanelService({
    roleService,
    userService,
    authService,
    profileService: new ProfileService(),
    organizationService: new OrganizationService(),
    kelurahanService: new KelurahanService(),
    rwService: new RWService(),
    rtService: new RTService(),
    operatorService: new OperatorService(),
    metricsOptions: { storageDir: path.resolve(__dirname, '../../../storage') }
  });

  // Dashboard manifest check (5 tabs)
  const manifest = SuperAdminDashboard.getDefinition();
  assert.strictEqual(manifest.id, 'SUPER_ADMIN_CONTROL_PLANE');
  assert.strictEqual(manifest.tabs.length, 5);

  const superAdmin = { id: 'sa-01', role: 'SUPER_ADMIN' };
  const legacySysAdmin = { id: 'sa-02', role: 'SystemAdministrator' };
  const legacyAdmin = { id: 'sa-03', role: 'ADMINISTRATOR' };
  const citizenActor = { id: 'cit-01', role: 'CITIZEN' };
  const lurahActor = { id: 'lurah-01', role: 'LURAH' };

  // 1. RBAC guard verification
  assert.throws(() => panel.getLiveOverview(citizenActor), /Forbidden/);
  assert.throws(() => panel.bootstrapNewKelurahan(lurahActor, {}), /Forbidden/);
  assert(panel.getLiveOverview(legacySysAdmin).systemHealth, 'SystemAdministrator alias must have access');
  assert(panel.getLiveOverview(legacyAdmin).systemHealth, 'ADMINISTRATOR alias must have access');

  // 2. Existing Kebonjati legacy user continues working seamlessly
  userService.registerUnique({
    id: 'usr-kebonjati-lurah',
    username: 'lurah.kebonjati',
    email: 'lurah@kebonjati.wk.id',
    password: 'BumiWarga@2026',
    role: 'LURAH',
    roles: ['LURAH', 'KELURAHAN'],
    tenantId: 'kel-kebonjati',
    tenantCode: '3273011001',
    status: 'active',
    activated: true
  });
  const kebonjatiLogin = authService.login('lurah.kebonjati', 'BumiWarga@2026', { ipAddress: '10.1.0.1' });
  assert.strictEqual(kebonjatiLogin.success, true, 'Legacy Kebonjati login must remain untouched');

  // 3. SuperAdmin bootstraps TWO identically named kelurahan (different 10-digit Kemendagri codes)
  const bootSukabumi = panel.bootstrapNewKelurahan(superAdmin, {
    kemendagriCode: '3272041001',
    name: 'Kelurahan Cikole',
    district: 'Kecamatan Cikole',
    city: 'Kota Sukabumi',
    province: 'Jawa Barat',
    mode: 'PRODUCTION',
    passwordPrefix: 'CKL',
    adminNip: '198501102010011001'
  });

  const bootBandungBarat = panel.bootstrapNewKelurahan(superAdmin, {
    kemendagriCode: '3217012002',
    name: 'Kelurahan Cikole',
    district: 'Kecamatan Lembang',
    city: 'Kabupaten Bandung Barat',
    province: 'Jawa Barat',
    mode: 'TRIAL',
    uniformPassword: 'BumiWarga@2026',
    adminNip: '198602202011011002'
  });

  // Update modules for TRIAL tenant
  panel.updateKelurahanModules(superAdmin, '3217012002', ['citizen', 'letter', 'complaint', 'posyandu']);
  assert.strictEqual(panel.listKelurahan(superAdmin, { name: 'Cikole' }).length, 2);

  // 4. Delegated Admin Kelurahan Onboarding for Cikole Sukabumi (3272041001)
  const adminLogin1 = authService.login('198501102010011001', bootSukabumi.adminAccount.temporaryPassword);
  assert.strictEqual(adminLogin1.success, true);
  assert.strictEqual(adminLogin1.mustChangePassword, true);

  panel.onboardingService.step1CompletePasswordChange('3272041001', bootSukabumi.adminAccount.userId, 'CikoleAdmin#2026');
  panel.onboardingService.step2ConfigureProfileAndTerritories('3272041001', {
    profile: { address: 'Jl. Zaenal Zakse No. 18, Sukabumi' },
    rws: [{ code: '001' }],
    rts: [{ code: '001', rwCode: '001' }]
  });
  const sukabumiStakeholders = panel.onboardingService.step3ProvisionStakeholders('3272041001', [
    { role: 'LURAH', roles: ['LURAH', 'KELURAHAN'], nip: '198003152008011001' },
    { role: 'RT_HEAD', roles: ['RT_HEAD', 'RT'], kkNumber: '3272040101160001', scope: { rt: '001', rw: '001' } },
    { role: 'Posyandu', kkNumber: '3272040101160001', scope: { rw: '001' } }
  ], { prefix: 'CKL' });
  const activatedSukabumi = panel.onboardingService.step4Activate('3272041001');
  assert.strictEqual(activatedSukabumi.kelurahan.status, 'ACTIVE');

  // SuperAdmin Assist Onboarding for Cikole Bandung Barat (3217012002, TRIAL mode)
  panel.onboardingService.step2ConfigureProfileAndTerritories('3217012002', {
    profile: { address: 'Jl. Raya Lembang No. 10' },
    rws: [{ code: '001' }],
    rts: [{ code: '001', rwCode: '001' }]
  });
  const preview = panel.assistDryRunStakeholders(superAdmin, '3217012002', [
    { role: 'LURAH', nip: '198105102009011005' },
    { role: 'RT_HEAD', kkNumber: '3217010101170001', scope: { rt: '001', rw: '001' } }
  ]);
  assert.strictEqual(preview.errorCount, 0);
  panel.assistProvisionStakeholders(superAdmin, '3217012002', [
    { role: 'LURAH', nip: '198105102009011005' },
    { role: 'RT_HEAD', kkNumber: '3217010101170001', scope: { rt: '001', rw: '001' } }
  ], { mode: 'TRIAL', uniformPassword: 'BumiWarga@2026' });
  const activatedBB = panel.onboardingService.step4Activate('3217012002');
  assert.strictEqual(activatedBB.kelurahan.status, 'READY');

  // 5. Log in newly created users across both Cikole kelurahan (NIP & KK)
  const lurahSukabumiCred = sukabumiStakeholders.credentials.find((c) => c.role === 'LURAH');
  const lurahSukabumiLogin = authService.login(lurahSukabumiCred.loginIdentifier, lurahSukabumiCred.temporaryPassword);
  assert.strictEqual(lurahSukabumiLogin.success, true);

  const rtBandungBaratLogin = authService.login('3217010101170001', 'BumiWarga@2026');
  assert.strictEqual(rtBandungBaratLogin.success, true);
  assert.strictEqual(rtBandungBaratLogin.user.tenantCode, '3217012002');

  // 6. SuperAdmin resets Lurah Sukabumi password -> revokes old session & issues new temp password
  const resetRes = panel.resetUserPassword(superAdmin, lurahSukabumiCred.userId, { prefix: 'RST' });
  assert.strictEqual(resetRes.revokedSessions, 1);
  assert.strictEqual(authService.currentUser(lurahSukabumiLogin.token), null, 'Old session must be revoked');
  const relogin = authService.login(lurahSukabumiCred.loginIdentifier, resetRes.temporaryPassword);
  assert.strictEqual(relogin.success, true);
  assert.strictEqual(relogin.mustChangePassword, true);

  // 7. Document transactions + technical failure + SuperAdmin retry recovery
  const t0 = new Date(Date.now() - 8 * 60000).toISOString();
  panel.documentMonitor.recordTransaction({ txId: 'doc-ckl-1', tenantCode: '3272041001', documentType: 'SKTM', startedAt: t0 });
  panel.documentMonitor.markSuccess('doc-ckl-1', { referenceNumber: '470/01/SKTM/2026', pdfId: 'pdf-01' });

  panel.documentMonitor.recordTransaction({ txId: 'doc-ckl-2', tenantCode: '3217012002', documentType: 'SURAT_PENGANTAR', startedAt: t0 });
  panel.documentMonitor.markSystemFailed('doc-ckl-2', { errorCode: 'PDF_RENDER_TIMEOUT', errorMessage: 'Renderer timeout' });

  const beforeRetry = panel.getDocumentMonitor(superAdmin);
  assert.strictEqual(beforeRetry.failedQueue.length, 1);
  const retryRes = panel.retryFailedDocument(superAdmin, 'doc-ckl-2', () => ({ referenceNumber: '470/02/SP/2026', pdfId: 'pdf-02' }));
  assert.strictEqual(retryRes.success, true);
  assert.strictEqual(panel.getDocumentMonitor(superAdmin).failedQueue.length, 0);

  // 8. Error logs & bug status update
  const errLogs = panel.getErrorLogs(superAdmin);
  assert.strictEqual(errLogs.summary.totalUniqueBugs, 1);
  panel.updateBugStatus(superAdmin, errLogs.errors[0].fingerprint, 'RESOLVED', 'Recovered via retry');
  assert.strictEqual(panel.getErrorLogs(superAdmin).summary.openBugs, 0);

  // 9. Final Live Overview & Activity verification
  const overview = panel.getLiveOverview(superAdmin);
  assert(['HEALTHY', 'DEGRADED', 'CRITICAL'].includes(overview.systemHealth.status));
  assert(overview.onlineUsers.onlineCount >= 4, 'Kebonjati + Cikole Sukabumi + Cikole Bandung Barat online');
  assert.strictEqual(overview.kelurahanOverview.totalKelurahan, 2);
  assert.strictEqual(overview.kelurahanOverview.activeCount, 1);
  assert.strictEqual(overview.kelurahanOverview.readyCount, 1);
  assert.strictEqual(overview.documentSummary.success, 2);
  assert.strictEqual(overview.documentSummary.systemFailed, 0);
  assert.strictEqual(overview.documentSummary.technicalSuccessRate, 100);

  const activityPanel = panel.getLiveActivityAndOnlineUsers(superAdmin, { limit: 10 });
  assert(activityPanel.recentActivity.length >= 5, 'Activity feed must record admin & document events');

  console.log(JSON.stringify({
    success: true,
    systemStatus: overview.systemHealth.status,
    memoryUsedPercent: overview.systemHealth.memory.hostUsedPercent,
    diskUsedPercent: overview.systemHealth.disk.diskUsedPercent,
    onlineUsers: overview.onlineUsers.onlineCount,
    totalKelurahan: overview.kelurahanOverview.totalKelurahan,
    documentSummary: overview.documentSummary,
    errorSummary: overview.errorSummary,
    recentActivityCount: activityPanel.recentActivity.length
  }, null, 2));
}

run();
