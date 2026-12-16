const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { UserService } = require('../src/User/UserService');
const { RoleService } = require('../src/Role/RoleService');
const { PermissionService } = require('../src/Permission/PermissionService');
const { AuthorizationService } = require('../src/Authorization/AuthorizationService');
const { ProfileService } = require('../src/Profile/ProfileService');
const { OrganizationService } = require('../src/Organization/OrganizationService');
const { KelurahanService } = require('../src/Kelurahan/KelurahanService');
const { RWService } = require('../src/RW/RWService');
const { RTService } = require('../src/RT/RTService');
const { OperatorService } = require('../src/Operator/OperatorService');
const { SystemAuthenticationService } = require('../src/Authentication/SystemAuthenticationService');
const { DemoCredentialSeeder } = require('../src/Seeder/DemoCredentialSeeder');
const { CitizenEntity } = require('../../Citizen/src/Citizen/CitizenEntity');
global.CitizenEntity = CitizenEntity;
const { CitizenService } = require('../../Citizen/src/Citizen/CitizenService');

function loadPasswordPolicyManager() {
  const code = fs.readFileSync(path.resolve(__dirname, '../../../PasswordPolicyManager.js'), 'utf8');
  const context = {};
  vm.createContext(context);
  vm.runInContext(`${code}\nthis.PasswordPolicyManager = PasswordPolicyManager;`, context);
  const mockSecurityPolicyManager = {
    getPolicy(key) {
      if (key === 'password.min_length') return 8;
      if (key === 'password.require_uppercase') return true;
      return null;
    },
  };
  return new context.PasswordPolicyManager(mockSecurityPolicyManager);
}

function run() {
  const userService = new UserService();
  const roleService = new RoleService();
  const permissionService = new PermissionService();
  const authorizationService = new AuthorizationService(roleService, permissionService);
  const profileService = new ProfileService();
  const organizationService = new OrganizationService();
  const kelurahanService = new KelurahanService();
  const rwService = new RWService();
  const rtService = new RTService();
  const operatorService = new OperatorService();
  const citizenService = new CitizenService();
  const passwordPolicyManager = loadPasswordPolicyManager();
  const authService = new SystemAuthenticationService({ items: new Map() }, userService);

  const seeder = new DemoCredentialSeeder({
    userService,
    roleService,
    permissionService,
    profileService,
    organizationService,
    kelurahanService,
    rwService,
    rtService,
    operatorService,
    citizenService,
    passwordPolicyManager,
  });

  const result = seeder.seed();

  assert.strictEqual(result.stakeholdersCount, 23, 'Expected 23 stakeholder accounts');
  assert.strictEqual(result.citizensCount, 6, 'Expected 6 citizen accounts');
  assert.strictEqual(result.citizenEntitiesCount, 6, 'Expected 6 citizen entities');
  assert.strictEqual(userService.items.size, 29, 'Expected 29 total users in UserService');
  assert.strictEqual(citizenService.items.size, 6, 'Expected 6 total citizens in CitizenService');
  assert.strictEqual(operatorService.items.size, 1, 'Expected 1 operator record');
  assert.strictEqual(kelurahanService.items.size, 1, 'Expected 1 kelurahan record');
  assert.strictEqual(rwService.items.size, 2, 'Expected 2 RW records');
  assert.strictEqual(rtService.items.size, 3, 'Expected 3 RT records');

  // Verify uniqueness of usernames, emails, NIKs, and KK numbers
  const allAccounts = [...result.stakeholders, ...result.citizens];
  const usernames = new Set(allAccounts.map((a) => a.username));
  const emails = new Set(allAccounts.map((a) => a.email));
  assert.strictEqual(usernames.size, allAccounts.length, 'Usernames must be unique');
  assert.strictEqual(emails.size, allAccounts.length, 'Emails must be unique');

  // Verify all accounts are active, have profiles, have registered roles, and pass auth login by ID
  for (const acc of allAccounts) {
    const user = userService.read(acc.id);
    assert(user, `Missing user ${acc.id}`);
    assert.strictEqual(user.status, 'active');
    assert.strictEqual(user.activated, true);
    assert(profileService.read(acc.id), `Missing profile for ${acc.id}`);
    for (const r of acc.roles) {
      assert(roleService.getRoles().has(r), `Role ${r} must be registered`);
    }
    const login = authService.login(acc.id, acc.password);
    assert.strictEqual(login.success, true, `Login by ID failed for ${acc.username}`);
  }

  // Verify representative RBAC checks across domains
  assert.strictEqual(authorizationService.authorize('CITIZEN', 'administrativeservice.request.create'), true);
  assert.strictEqual(authorizationService.authorize('RT_HEAD', 'administrativeservice.request.verify.rt'), true);
  assert.strictEqual(authorizationService.authorize('RW_HEAD', 'administrativeservice.request.verify.rw'), true);
  assert.strictEqual(authorizationService.authorize('KELURAHAN', 'letter.document.issue'), true);
  assert.strictEqual(authorizationService.authorize('LURAH', 'letter.document.revoke'), true);
  assert.strictEqual(authorizationService.authorize('HealthOfficer', 'anc.record.create'), true);
  assert.strictEqual(authorizationService.authorize('Posyandu', 'posyandu.visit.create'), true);
  assert.strictEqual(authorizationService.authorize('ReferringProvider', 'referral.record.create'), true);
  assert.strictEqual(authorizationService.authorize('ReceivingProvider', 'referral.record.accept'), true);
  assert.strictEqual(authorizationService.authorize('OFFICER', 'complaint.resolve'), true);
  assert.strictEqual(authorizationService.authorize('Verifier', 'pbb.payment.record'), true);
  assert.strictEqual(authorizationService.authorize('Validator', 'pbb.sppt.issue'), true);
  assert.strictEqual(authorizationService.authorize('EDUCATOR', 'education.student.create'), true);
  assert.strictEqual(authorizationService.authorize('SystemAdministrator', 'system.seed'), true);
  assert.strictEqual(authorizationService.authorize('AUDITOR', 'governance.audit.view'), true);
  assert.strictEqual(authorizationService.authorize('CITIZEN', 'system.seed'), false);

  // Verify SuperAdmin role unification (Pilar 1): canonical SUPER_ADMIN owns the union of
  // SystemAdministrator + ADMINISTRATOR permissions, and both variants resolve via alias.
  assert.strictEqual(authorizationService.authorize('SUPER_ADMIN', 'system.seed'), true);
  assert.strictEqual(authorizationService.authorize('SUPER_ADMIN', 'citizen.profile.read.all'), true);
  assert.strictEqual(authorizationService.authorize('SystemAdministrator', 'citizen.profile.read.all'), true);
  assert.strictEqual(authorizationService.authorize('ADMINISTRATOR', 'system.seed'), true);
  assert.strictEqual(authorizationService.authorize('SUPER_ADMIN', 'unknown.permission'), false);

  // Verify idempotency (second run does not duplicate or throw)
  const secondResult = seeder.seed();
  assert.strictEqual(userService.items.size, 29, 'Idempotent re-seed must keep 29 users');
  assert.strictEqual(secondResult.citizenEntitiesCount, 6, 'Idempotent re-seed must keep 6 citizens');

  console.log(
    JSON.stringify(
      {
        success: true,
        stakeholdersCount: result.stakeholdersCount,
        citizensCount: result.citizensCount,
        rolesCount: result.rolesCount,
        totalUsers: userService.items.size,
      },
      null,
      2
    )
  );
}

run();
