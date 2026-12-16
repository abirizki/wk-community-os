const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { PasswordHasher } = require('../src/Authentication/PasswordHasher');
const { IdentityValidator } = require('../src/Authentication/IdentityValidator');
const { UserService } = require('../src/User/UserService');
const { RoleService } = require('../src/Role/RoleService');
const { AuthorizationService } = require('../src/Authorization/AuthorizationService');
const { PermissionService } = require('../src/Permission/PermissionService');
const { SessionService } = require('../src/Session/SessionService');
const { SystemAuthenticationService } = require('../src/Authentication/SystemAuthenticationService');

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
    }
  });
}

function run() {
  const policy = loadPasswordPolicyManager();

  // 1. PasswordHasher (pure Node.js scrypt) & human-friendly temporary passwords
  const hash = PasswordHasher.hash('BumiWarga@2026');
  assert(hash.startsWith('scrypt$'), 'Hash must use scrypt');
  assert.strictEqual(PasswordHasher.verify('BumiWarga@2026', hash), true);
  assert.strictEqual(PasswordHasher.verify('WrongPass#1', hash), false);

  for (let i = 0; i < 10; i++) {
    const temp = PasswordHasher.generateTemporaryPassword('CKL');
    assert(/^CKL-[A-HJ-NP-Z][A-HJ-NP-Z2-9]{3}-[2-9]{4}$/.test(temp), `Unexpected temp format: ${temp}`);
    assert.strictEqual(/[01IOl]/.test(temp), false, `Must not contain ambiguous chars: ${temp}`);
    assert.strictEqual(policy.validatePassword(temp).isValid, true, 'Temp password must pass policy');
  }

  // 2. IdentityValidator
  assert.strictEqual(IdentityValidator.isValidNip('198204152010011001'), true);
  assert.strictEqual(IdentityValidator.isValidNip('12345'), false);
  assert.strictEqual(IdentityValidator.isValidKkNumber('3272040101160001'), true);
  assert.strictEqual(IdentityValidator.isValidNik('3272041505880001'), true);
  assert.strictEqual(IdentityValidator.isValidKemendagriCode('3272041001'), true);
  assert.strictEqual(IdentityValidator.detectIdentifierType('198204152010011001'), 'NIP');
  assert.strictEqual(IdentityValidator.detectIdentifierType('3272040101160001'), 'NIK_OR_KK');
  assert.strictEqual(IdentityValidator.detectIdentifierType('lurah.kebonjati'), 'USERNAME');
  assert.strictEqual(IdentityValidator.detectIdentifierType('lurah@cikole.wk.id'), 'EMAIL');

  // 3. Setup services + access monitor spy
  const accessEvents = [];
  const mockAccessMonitor = { logEvent: (e) => accessEvents.push(e) };
  const userService = new UserService();
  const sessionStore = { items: new Map() };
  const auth = new SystemAuthenticationService(sessionStore, userService, { accessMonitor: mockAccessMonitor });

  // 4. Legacy Kebonjati account compatibility (username + BumiWarga@2026)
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
  const legacyLogin = auth.login('lurah.kebonjati', 'BumiWarga@2026', { ipAddress: '10.0.0.1' });
  assert.strictEqual(legacyLogin.success, true, 'Legacy Kebonjati login must succeed');
  assert.strictEqual(legacyLogin.mustChangePassword, false);
  assert.strictEqual(auth.login('lurah.kebonjati', 'WrongPassword').success, false);

  // 5. Pejabat Kelurahan Cikole login via 18-digit NIP + temporary password + forced change
  const lurahCikole = userService.registerUnique({
    id: 'usr-3272041001-lurah',
    nip: '198204152010011001',
    role: 'LURAH',
    roles: ['LURAH', 'KELURAHAN'],
    tenantId: 'kel-cikole',
    tenantCode: '3272041001',
    status: 'active',
    activated: true
  });
  assert.throws(
    () => userService.registerUnique({ id: 'dup-nip', nip: '198204152010011001', role: 'LURAH' }),
    /already registered/
  );
  const issued = userService.issueTemporaryPassword(lurahCikole.id, { prefix: 'CKL', expiresInDays: 7 });
  assert.strictEqual(userService.read(lurahCikole.id).password, undefined, 'Plaintext password must never be stored');

  const nipFirstLogin = auth.login('198204152010011001', issued.temporaryPassword, { ipAddress: '10.0.0.2' });
  assert.strictEqual(nipFirstLogin.success, true, 'NIP login with temp password must succeed');
  assert.strictEqual(nipFirstLogin.mustChangePassword, true, 'Must require password change on first login');

  userService.completePasswordChange(lurahCikole.id, 'CikoleBaru#2026');
  assert.strictEqual(auth.login('198204152010011001', issued.temporaryPassword).success, false, 'Old temp password must fail');
  const nipNewLogin = auth.login('198204152010011001', 'CikoleBaru#2026');
  assert.strictEqual(nipNewLogin.success, true);
  assert.strictEqual(nipNewLogin.mustChangePassword, false);

  // 6. Expired temporary password rejection
  const expiredUser = userService.registerUnique({
    id: 'usr-3272041001-op',
    nip: '199001012015011002',
    role: 'OPERATOR',
    tenantId: 'kel-cikole',
    tenantCode: '3272041001',
    status: 'active',
    activated: true
  });
  const expIssued = userService.issueTemporaryPassword(expiredUser.id, { prefix: 'CKL', expiresInDays: 1 });
  userService.update(expiredUser.id, { tempPasswordExpiresAt: new Date(Date.now() - 60000).toISOString() });
  const expLogin = auth.login('199001012015011002', expIssued.temporaryPassword);
  assert.strictEqual(expLogin.success, false);
  assert.strictEqual(expLogin.code, 'TEMP_PASSWORD_EXPIRED');

  // 7. RT/RW/Posyandu login via No. KK (single-role + multi-role household Opsi 1)
  const sharedKk = '3272040101160001';
  userService.registerUnique({
    id: 'usr-3272041001-rt001',
    kkNumber: sharedKk,
    nik: '3272041505880001',
    password: 'BumiWarga@2026',
    role: 'RT_HEAD',
    roles: ['RT_HEAD', 'RT'],
    tenantId: 'kel-cikole',
    tenantCode: '3272041001',
    scope: { rt: '001', rw: '001' },
    status: 'active',
    activated: true
  });
  // Single role on KK logs in directly
  const singleKkLogin = auth.login(sharedKk, 'BumiWarga@2026');
  assert.strictEqual(singleKkLogin.success, true, 'Single-role KK login must succeed directly');
  assert.strictEqual(singleKkLogin.user.role, 'RT_HEAD');

  // Register second distinct role on same KK (wife = Kader Posyandu)
  userService.registerUnique({
    id: 'usr-3272041001-pos001',
    kkNumber: sharedKk,
    nik: '3272045208920002',
    password: 'BumiWarga@2026',
    role: 'Posyandu',
    roles: ['Posyandu'],
    tenantId: 'kel-cikole',
    tenantCode: '3272041001',
    scope: { rw: '001', facility: 'Posyandu Melati' },
    status: 'active',
    activated: true
  });
  // Duplicate same role on same KK must be blocked
  assert.throws(
    () => userService.registerUnique({
      id: 'dup-kk-role',
      kkNumber: sharedKk,
      role: 'RT_HEAD',
      tenantId: 'kel-cikole',
      tenantCode: '3272041001'
    }),
    /already has an account for role/
  );

  // Multi-role KK login prompts for role selection, then succeeds with selectedRole
  const multiKkPrompt = auth.login(sharedKk, 'BumiWarga@2026');
  assert.strictEqual(multiKkPrompt.success, false);
  assert.strictEqual(multiKkPrompt.requiresRoleSelection, true);
  assert.strictEqual(multiKkPrompt.availableAccounts.length, 2);

  const selectedPosyandu = auth.login(sharedKk, 'BumiWarga@2026', { selectedRole: 'Posyandu' });
  assert.strictEqual(selectedPosyandu.success, true);
  assert.strictEqual(selectedPosyandu.user.role, 'Posyandu');

  // Individual NIK login on same household goes straight to Posyandu without prompt
  const directNikLogin = auth.login('3272045208920002', 'BumiWarga@2026');
  assert.strictEqual(directNikLogin.success, true);
  assert.strictEqual(directNikLogin.user.role, 'Posyandu');

  // 8. Disabled account rejection
  userService.setStatus(expiredUser.id, 'disabled');
  const disabledLogin = auth.login('199001012015011002', 'anything');
  assert.strictEqual(disabledLogin.success, false);
  assert.strictEqual(disabledLogin.code, 'ACCOUNT_DISABLED');

  // 9. SuperAdmin role alias unification
  const roleService = new RoleService();
  const permService = new PermissionService();
  const authz = new AuthorizationService(roleService, permService);
  roleService.register('SUPER_ADMIN', ['adminpanel.view', 'kelurahan.onboard', 'session.force_logout']);
  roleService.registerSuperAdminAliases('SUPER_ADMIN');
  assert.strictEqual(authz.authorize('SUPER_ADMIN', 'kelurahan.onboard'), true);
  assert.strictEqual(authz.authorize('SystemAdministrator', 'kelurahan.onboard'), true);
  assert.strictEqual(authz.authorize('ADMINISTRATOR', 'session.force_logout'), true);

  // 10. Online user tracking, heartbeat, tenant filter, and SuperAdmin force-logout
  const allOnline = auth.getOnlineUsers();
  assert(allOnline.onlineCount >= 3, 'Expected at least 3 online users');
  const cikoleOnline = auth.getOnlineUsers({ tenantId: 'kel-cikole' });
  assert.strictEqual(cikoleOnline.users.every((u) => u.tenantId === 'kel-cikole'), true);

  const hb = auth.heartbeat(selectedPosyandu.token);
  assert(hb && hb.lastActivityAt, 'Heartbeat must return updated session');

  const revoked = auth.forceLogoutUser('usr-3272041001-pos001');
  assert.strictEqual(revoked, 2, 'Should revoke both Posyandu sessions (KK + NIK logins)');
  assert.strictEqual(auth.currentUser(selectedPosyandu.token), null, 'Revoked token must be invalid');
  assert(accessEvents.some((e) => e.eventType === 'FORCE_LOGOUT'), 'AccessMonitor must record FORCE_LOGOUT');

  console.log(JSON.stringify({
    success: true,
    onlineUsersAfterForceLogout: auth.getOnlineUsers().onlineCount,
    cikoleOnlineCount: auth.getOnlineUsers({ tenantId: 'kel-cikole' }).onlineCount,
    accessEventsRecorded: accessEvents.length
  }, null, 2));
}

run();
