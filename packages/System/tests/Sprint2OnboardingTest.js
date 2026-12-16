const assert = require('assert');

const { UserService } = require('../src/User/UserService');
const { ProfileService } = require('../src/Profile/ProfileService');
const { OrganizationService } = require('../src/Organization/OrganizationService');
const { KelurahanService } = require('../src/Kelurahan/KelurahanService');
const { RWService } = require('../src/RW/RWService');
const { RTService } = require('../src/RT/RTService');
const { OperatorService } = require('../src/Operator/OperatorService');
const { SystemAuthenticationService } = require('../src/Authentication/SystemAuthenticationService');
const { KelurahanRegistryService } = require('../src/Tenant/KelurahanRegistryService');
const { BulkStakeholderProvisioner } = require('../src/Provisioning/BulkStakeholderProvisioner');
const { KelurahanOnboardingService } = require('../src/Provisioning/KelurahanOnboardingService');

function run() {
  const userService = new UserService();
  const profileService = new ProfileService();
  const organizationService = new OrganizationService();
  const kelurahanService = new KelurahanService();
  const rwService = new RWService();
  const rtService = new RTService();
  const operatorService = new OperatorService();
  const registry = new KelurahanRegistryService();
  const provisioner = new BulkStakeholderProvisioner(userService, profileService, operatorService);
  const onboarding = new KelurahanOnboardingService({
    registry,
    userService,
    profileService,
    organizationService,
    kelurahanService,
    rwService,
    rtService,
    operatorService,
    provisioner
  });
  const auth = new SystemAuthenticationService({ items: new Map() }, userService);

  // 1. SuperAdmin bootstraps 2 kelurahan with the EXACT SAME NAME in different cities
  const cikoleSukabumi = onboarding.bootstrapKelurahan({
    kemendagriCode: '3272041001',
    name: 'Kelurahan Cikole',
    district: 'Kecamatan Cikole',
    city: 'Kota Sukabumi',
    province: 'Jawa Barat',
    mode: 'PRODUCTION',
    passwordPrefix: 'CKL',
    adminNip: '198501102010011001',
    adminPhone: '081223000103'
  });
  assert.strictEqual(cikoleSukabumi.kelurahan.tenantId, 'kel-3272041001');
  assert.strictEqual(cikoleSukabumi.kelurahan.status, 'ONBOARDING');
  assert.strictEqual(cikoleSukabumi.adminAccount.identifierType, 'NIP');
  assert.strictEqual(cikoleSukabumi.adminAccount.mustChangePassword, true);

  const cikoleBandungBarat = onboarding.bootstrapKelurahan({
    kemendagriCode: '3217012002',
    name: 'Kelurahan Cikole',
    district: 'Kecamatan Lembang',
    city: 'Kabupaten Bandung Barat',
    province: 'Jawa Barat',
    mode: 'TRIAL',
    uniformPassword: 'BumiWarga@2026',
    adminNip: '198602202011011002',
    adminPhone: '081223000999'
  });
  assert.strictEqual(cikoleBandungBarat.kelurahan.tenantId, 'kel-3217012002');
  assert.strictEqual(cikoleBandungBarat.adminAccount.temporaryPassword, 'BumiWarga@2026');
  assert.strictEqual(cikoleBandungBarat.adminAccount.mustChangePassword, false);

  // Duplicate Kemendagri code must be rejected
  assert.throws(
    () => onboarding.bootstrapKelurahan({
      kemendagriCode: '3272041001',
      name: 'Kelurahan Duplikat',
      adminNip: '199901012020011009'
    }),
    /already registered/
  );

  // Cross-tenant guard: Bandung Barat admin cannot modify Sukabumi onboarding
  assert.throws(
    () => onboarding.step1CompletePasswordChange('3272041001', cikoleBandungBarat.adminAccount.userId, 'HackPass#2026'),
    /Unauthorized/
  );

  // 2. Admin Kelurahan Cikole Sukabumi logs in with NIP + temp password & runs 4-step wizard
  const adminFirstLogin = auth.login('198501102010011001', cikoleSukabumi.adminAccount.temporaryPassword);
  assert.strictEqual(adminFirstLogin.success, true);
  assert.strictEqual(adminFirstLogin.mustChangePassword, true);

  const afterStep1 = onboarding.step1CompletePasswordChange(
    '3272041001',
    cikoleSukabumi.adminAccount.userId,
    'AdminCikole#2026'
  );
  assert.strictEqual(afterStep1.onboardingProgress, 25);

  const afterStep2 = onboarding.step2ConfigureProfileAndTerritories('3272041001', {
    profile: {
      address: 'Jl. Zaenal Zakse No. 18, Kel. Cikole, Kota Sukabumi',
      letterhead: 'PEMERINTAH KOTA SUKABUMI - KELURAHAN CIKOLE',
      phone: '0266-221001'
    },
    rws: [{ code: '001' }, { code: '002' }],
    rts: [
      { code: '001', rwCode: '001' },
      { code: '002', rwCode: '001' },
      { code: '003', rwCode: '002' }
    ]
  });
  assert.strictEqual(afterStep2.kelurahan.onboardingProgress, 75);
  assert.strictEqual(afterStep2.rws.length, 2);
  assert.strictEqual(afterStep2.rts.length, 3);

  // 3. Dry-run catches invalid NIP and duplicate KK+role before committing
  const preview = provisioner.dryRun('3272041001', [
    { role: 'LURAH', nip: '198003152008011001' },
    { role: 'OPERATOR', nip: '12345' }, // invalid NIP
    { role: 'RT_HEAD', kkNumber: '3272040101160001', scope: { rt: '001', rw: '001' } },
    { role: 'RT_HEAD', kkNumber: '3272040101160001', scope: { rt: '001', rw: '001' } } // duplicate KK+role
  ]);
  assert.strictEqual(preview.validCount, 2);
  assert.strictEqual(preview.errorCount, 2);

  // Provision valid batch in PRODUCTION mode (unique temp passwords + mustChangePassword: true)
  const step3 = onboarding.step3ProvisionStakeholders('3272041001', [
    { role: 'LURAH', roles: ['LURAH', 'KELURAHAN'], nip: '198003152008011001', phone: '081223000101' },
    { role: 'OPERATOR', nik: '3272041505890099', phone: '081223000104' }, // non-ASN using NIK
    { role: 'RW_HEAD', roles: ['RW_HEAD', 'RW'], kkNumber: '3272040101160090', scope: { rw: '001' } },
    { role: 'RT_HEAD', roles: ['RT_HEAD', 'RT'], kkNumber: '3272040101160001', nik: '3272041505880001', scope: { rt: '001', rw: '001' } },
    { role: 'Posyandu', kkNumber: '3272040101160001', nik: '3272045208920002', scope: { rw: '001', facility: 'Posyandu Melati' } }
  ], { prefix: 'CKL' });

  assert.strictEqual(step3.provisionedCount, 5);
  assert.strictEqual(step3.kelurahan.onboardingProgress, 100);
  const uniquePasswords = new Set(step3.credentials.map((c) => c.temporaryPassword));
  assert.strictEqual(uniquePasswords.size, 5, 'Every PRODUCTION account must get a unique temp password');
  assert.strictEqual(step3.credentials.every((c) => c.mustChangePassword === true), true);

  // Verify Lurah login with generated NIP + temp password
  const lurahCred = step3.credentials.find((c) => c.role === 'LURAH');
  const lurahLogin = auth.login(lurahCred.loginIdentifier, lurahCred.temporaryPassword);
  assert.strictEqual(lurahLogin.success, true);
  assert.strictEqual(lurahLogin.mustChangePassword, true);

  // Step 4: Activate Kelurahan Cikole Sukabumi
  const activatedSukabumi = onboarding.step4Activate('3272041001');
  assert.strictEqual(activatedSukabumi.kelurahan.status, 'ACTIVE');
  assert.strictEqual(activatedSukabumi.smokeCheck.passed, true);

  // 4. Complete TRIAL onboarding for Desa/Kelurahan Cikole Bandung Barat (same name, uniform BumiWarga@2026)
  onboarding.step2ConfigureProfileAndTerritories('3217012002', {
    profile: { address: 'Jl. Raya Tangkuban Perahu No. 1, Lembang' },
    rws: [{ code: '001' }],
    rts: [{ code: '001', rwCode: '001' }]
  });
  const trialStep3 = onboarding.step3ProvisionStakeholders('3217012002', [
    { role: 'LURAH', nip: '198105102009011005' },
    { role: 'RT_HEAD', kkNumber: '3217010101170001', scope: { rt: '001', rw: '001' } },
    { role: 'Posyandu', kkNumber: '3217010101170001', scope: { rw: '001' } }
  ], { uniformPassword: 'BumiWarga@2026' });
  assert.strictEqual(trialStep3.credentials.every((c) => c.temporaryPassword === 'BumiWarga@2026'), true);
  assert.strictEqual(trialStep3.credentials.every((c) => c.mustChangePassword === false), true);

  // Shared KK in TRIAL mode prompts role selection, then logs in cleanly
  const trialMultiKk = auth.login('3217010101170001', 'BumiWarga@2026');
  assert.strictEqual(trialMultiKk.requiresRoleSelection, true);
  const trialSelected = auth.login('3217010101170001', 'BumiWarga@2026', { selectedRole: 'RT_HEAD' });
  assert.strictEqual(trialSelected.success, true);
  assert.strictEqual(trialSelected.user.tenantCode, '3217012002');

  const activatedBandungBarat = onboarding.step4Activate('3217012002');
  assert.strictEqual(activatedBandungBarat.kelurahan.status, 'READY');

  // 5. SuperAdmin Onboarding Overview
  const overview = onboarding.getOnboardingOverview();
  assert.strictEqual(overview.totalKelurahan, 2);
  assert.strictEqual(overview.activeCount, 1);
  assert.strictEqual(overview.readyCount, 1);
  assert.strictEqual(overview.onboardingCount, 0);

  console.log(JSON.stringify({ success: true, overview }, null, 2));
}

run();
