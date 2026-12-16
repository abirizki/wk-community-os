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
const { CikoleDemoSeeder } = require('../src/Seeder/CikoleDemoSeeder');
const { CitizenEntity } = require('../../Citizen/src/Citizen/CitizenEntity');
global.CitizenEntity = CitizenEntity;
const { CitizenService } = require('../../Citizen/src/Citizen/CitizenService');

function loadPasswordPolicyManager() {
  const code = fs.readFileSync(path.resolve(__dirname, '../../../PasswordPolicyManager.js'), 'utf8');
  const context = {};
  vm.createContext(context);
  vm.runInContext(`${code}\nthis.PasswordPolicyManager = PasswordPolicyManager;`, context);
  return new context.PasswordPolicyManager({
    getPolicy(key) {
      if (key === 'password.min_length') return 8;
      if (key === 'password.require_uppercase') return true;
      return null;
    },
  });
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

  const seeder = new CikoleDemoSeeder({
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

  assert.strictEqual(result.stakeholdersCount, 28, 'Expected 28 stakeholder accounts');
  assert.strictEqual(result.citizenAccountsCount, 12, 'Expected 12 citizen login accounts');
  assert.strictEqual(result.citizenDemographicsCount, 18, 'Expected 18 total citizen records');
  assert.strictEqual(result.familiesCount, 8, 'Expected 8 family records');
  assert.strictEqual(userService.items.size, 40, 'Expected 40 total user accounts');
  assert.strictEqual(citizenService.items.size, 18, 'Expected 18 citizens in CitizenService');
  assert.strictEqual(kelurahanService.items.size, 1, 'Expected 1 kelurahan record');
  assert.strictEqual(rwService.items.size, 3, 'Expected 3 RW records');
  assert.strictEqual(rtService.items.size, 6, 'Expected 6 RT records');

  // Verify unique usernames, emails, and NIKs
  const allAccounts = [...result.stakeholders, ...result.citizenAccounts];
  assert.strictEqual(new Set(allAccounts.map((a) => a.username)).size, allAccounts.length, 'Unique usernames');
  assert.strictEqual(new Set(allAccounts.map((a) => a.email)).size, allAccounts.length, 'Unique emails');
  const allCitizens = Array.from(citizenService.items.values());
  assert.strictEqual(new Set(allCitizens.map((c) => c.nik)).size, 18, 'Unique NIKs');

  // Verify login and RBAC
  for (const acc of allAccounts) {
    const login = authService.login(acc.id, acc.password);
    assert.strictEqual(login.success, true, `Login failed for ${acc.username}`);
    for (const r of acc.roles) {
      assert(roleService.getRoles().has(r), `Role ${r} missing`);
    }
  }

  assert.strictEqual(authorizationService.authorize('LURAH', 'citizen.dashboard.view'), true);
  assert.strictEqual(authorizationService.authorize('RT_HEAD', 'administrativeservice.request.verify.rt'), true);
  assert.strictEqual(authorizationService.authorize('RW_HEAD', 'administrativeservice.request.verify.rw'), true);
  assert.strictEqual(authorizationService.authorize('KELURAHAN', 'letter.document.issue'), true);
  assert.strictEqual(authorizationService.authorize('HealthOfficer', 'anc.dashboard.view'), true);
  assert.strictEqual(authorizationService.authorize('Posyandu', 'posyandu.dashboard.view'), true);
  assert.strictEqual(authorizationService.authorize('Validator', 'pbb.dashboard.view'), true);
  assert.strictEqual(authorizationService.authorize('EDUCATOR', 'education.dashboard.view'), true);

  // Verify SuperAdmin role unification (Pilar 1): canonical SUPER_ADMIN owns the union of
  // SystemAdministrator + ADMINISTRATOR permissions, and both variants resolve via alias.
  assert.strictEqual(authorizationService.authorize('SUPER_ADMIN', 'system.seed'), true);
  assert.strictEqual(authorizationService.authorize('SUPER_ADMIN', 'citizen.profile.read.all'), true);
  assert.strictEqual(authorizationService.authorize('SystemAdministrator', 'citizen.profile.read.all'), true);
  assert.strictEqual(authorizationService.authorize('ADMINISTRATOR', 'system.seed'), true);
  assert.strictEqual(authorizationService.authorize('SUPER_ADMIN', 'unknown.permission'), false);

  // Verify all 12 dashboard modules are alive (non-zero across key metrics and buckets)
  const d = result.dashboardSummary;
  assert(d.citizenDashboard.activeCitizens > 0 && d.citizenDashboard.inactiveCitizens > 0 && d.citizenDashboard.deceasedCitizens > 0);
  Object.values(d.citizenDashboard.ageDistribution).forEach((count) => assert(count > 0, 'Every age bucket populated'));
  assert(d.familyDashboard.activeFamilies > 0 && d.familyDashboard.inactiveFamilies > 0);
  assert(d.administrativeServiceDashboard.pendingRequests > 0 && d.administrativeServiceDashboard.completedRequests > 0 && d.administrativeServiceDashboard.rejectedRequests > 0);
  assert(d.letterDashboard.issuedLetters > 0 && d.letterDashboard.pendingSignature > 0 && d.letterDashboard.revokedLetters > 0);
  assert(d.complaintDashboard.openComplaints > 0 && d.complaintDashboard.resolvedOrClosedComplaints > 0 && d.complaintDashboard.criticalPending > 0);
  assert(d.aspirationDashboard.submittedAspirations > 0 && d.aspirationDashboard.inReviewOrAssigned > 0 && d.aspirationDashboard.implementedAspirations > 0);
  assert(d.pbbDashboard.paidSppt > 0 && d.pbbDashboard.unpaidSppt > 0 && d.pbbDashboard.overdueOrArrearsSppt > 0 && d.pbbDashboard.totalCollected > 0 && d.pbbDashboard.totalArrears > 0);
  assert(d.healthDashboard.healthy > 0 && d.healthDashboard.observation > 0 && d.healthDashboard.critical > 0);
  assert(d.posyanduDashboard.totalVisits > 0 && d.posyanduDashboard.followUpRequired > 0);
  assert(d.ancDashboard.totalAncVisits > 0 && d.ancDashboard.highRiskRecords > 0);
  assert(d.referralDashboard.pending > 0 && d.referralDashboard.active > 0 && d.referralDashboard.completed > 0);
  assert(d.educationDashboard.totalSchools === 3 && d.educationDashboard.totalStudents === 3 && d.educationDashboard.activeScholarships === 3);

  // Idempotency
  const second = seeder.seed();
  assert.strictEqual(userService.items.size, 40, 'Idempotent re-seed keeps 40 users');
  assert.strictEqual(second.citizenDemographicsCount, 18, 'Idempotent re-seed keeps 18 citizens');

  console.log(JSON.stringify({
    success: true,
    stakeholdersCount: result.stakeholdersCount,
    citizenAccountsCount: result.citizenAccountsCount,
    citizenDemographicsCount: result.citizenDemographicsCount,
    familiesCount: result.familiesCount,
    rolesCount: result.rolesCount,
    dashboardSummary: d,
  }, null, 2));
}

run();
