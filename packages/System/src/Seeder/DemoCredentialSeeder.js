/**
 * Seeds demo organizations, territories, roles, permissions, stakeholder accounts,
 * and citizen accounts from config/demo-credentials.json.
 * @class
 */
class DemoCredentialSeeder {
  /**
   * Creates a demo credential seeder.
   * @param {Object} services - Injected System and Citizen services.
   * @param {Object} [dataset] - Optional preloaded demo credentials dataset.
   */
  constructor(services = {}, dataset = null) {
    this.userService = services.userService || new UserService();
    this.roleService = services.roleService || new RoleService();
    this.permissionService = services.permissionService || new PermissionService();
    this.profileService = services.profileService || new ProfileService();
    this.organizationService = services.organizationService || new OrganizationService();
    this.kelurahanService = services.kelurahanService || new KelurahanService();
    this.rwService = services.rwService || new RWService();
    this.rtService = services.rtService || new RTService();
    this.operatorService = services.operatorService || new OperatorService();
    this.citizenService = services.citizenService || null;
    this.passwordPolicyManager = services.passwordPolicyManager || null;
    this.dataset = dataset;
  }

  /**
   * Loads the default demo credentials JSON dataset when running in Node.js.
   * @returns {Object} Demo credentials dataset.
   */
  loadDataset() {
    if (this.dataset) {
      return this.dataset;
    }
    if (typeof require === 'function') {
      const path = require('path');
      const fs = require('fs');
      const filePath = path.resolve(__dirname, '../../../../config/demo-credentials.json');
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
    throw new Error('Demo credentials dataset must be provided in non-Node runtimes.');
  }

  /**
   * Seeds all demo territories, roles, permissions, stakeholders, and citizens.
   * @returns {Object} Summary of seeded entities and credentials.
   */
  seed() {
    const data = this.loadDataset();
    const org = this._seedOrganization(data.organization);
    const territories = this._seedTerritories(data.territories);
    const roles = this._seedRolesAndPermissions(data.roles || {});
    const stakeholders = this._seedUsers(data.stakeholders || [], 'STAKEHOLDER');
    const citizens = this._seedUsers(data.citizens || [], 'CITIZEN');
    const citizenRecords = this._seedCitizenEntities(data.citizens || []);

    return {
      environment: data.metadata ? data.metadata.environment : 'DEMO',
      organization: org,
      territories,
      rolesCount: roles.length,
      stakeholdersCount: stakeholders.length,
      citizensCount: citizens.length,
      citizenEntitiesCount: citizenRecords.length,
      stakeholders,
      citizens,
    };
  }

  /** @private */
  _seedOrganization(orgData) {
    if (!orgData) {
      return null;
    }
    const existing = this.organizationService.read(orgData.id);
    if (existing) {
      return existing;
    }
    return this.organizationService.create(orgData);
  }

  /** @private */
  _seedTerritories(territories = {}) {
    let kelurahan = null;
    if (territories.kelurahan) {
      kelurahan = this.kelurahanService.items.get(territories.kelurahan.id) ||
        this.kelurahanService.create(territories.kelurahan);
    }

    const rws = (territories.rw || []).map((rw) =>
      this.rwService.items.get(rw.id) || this.rwService.create(rw)
    );

    const rts = (territories.rt || []).map((rt) =>
      this.rtService.items.get(rt.id) || this.rtService.create(rt)
    );

    return { kelurahan, rws, rts };
  }

  /** @private */
  _seedRolesAndPermissions(rolesMap) {
    const registeredRoles = [];
    for (const [roleName, permissions] of Object.entries(rolesMap)) {
      const permissionList = Array.isArray(permissions) ? permissions : [];
      permissionList.forEach((perm) => this.permissionService.register(perm));
      this.roleService.register(roleName, permissionList);
      registeredRoles.push(roleName);
    }
    this.roleService.registerSuperAdminAliases();
    return registeredRoles;
  }

  /** @private */
  _seedUsers(accounts, accountType) {
    const seeded = [];
    for (const account of accounts) {
      this._validatePassword(account.password, account.username);

      const profilePayload = {
        fullName: account.fullName,
        title: account.title || (accountType === 'CITIZEN' ? 'Warga Kelurahan Kebonjati' : account.role),
        category: account.category || (accountType === 'CITIZEN' ? 'Warga' : 'Stakeholder'),
        phone: account.phone || null,
        contact: account.email,
        scope: account.scope || (account.rt ? { rt: account.rt, rw: account.rw } : null),
        demoFocus: account.demoFocus || null,
      };

      let user = this.userService.read(account.id);
      if (!user) {
        user = this.userService.create({
          id: account.id,
          username: account.username,
          email: account.email,
          nik: account.nik,
          password: account.password,
          tenantId: (account.scope && account.scope.kelurahanId) || 'kel-kebonjati',
          status: 'active',
          activated: true,
          passwordPolicy: 'default',
          profile: profilePayload,
        });
        this.userService.activate(user.id);
        this.userService.update(user.id, {
          role: account.role,
          roles: account.roles || [account.role],
          scope: profilePayload.scope,
          accountType,
        });
      }

      this.profileService.save(user.id, profilePayload);

      if (account.role === 'OPERATOR' && !this.operatorService.items.get(account.id)) {
        this.operatorService.create({
          id: account.id,
          userId: user.id,
          username: account.username,
          fullName: account.fullName,
          scope: profilePayload.scope,
        });
      }

      seeded.push({
        id: user.id,
        username: account.username,
        email: account.email,
        password: account.password,
        role: account.role,
        roles: account.roles || [account.role],
        fullName: account.fullName,
        accountType,
      });
    }
    return seeded;
  }

  /** @private */
  _seedCitizenEntities(citizens) {
    if (!this.citizenService) {
      return [];
    }
    const created = [];
    for (const citizen of citizens) {
      const existing = this.citizenService.read(citizen.citizenId || citizen.id);
      if (existing) {
        created.push(existing);
        continue;
      }
      const record = this.citizenService.create(citizen);
      created.push(record);
    }
    return created;
  }

  /** @private */
  _validatePassword(password, username) {
    if (!this.passwordPolicyManager) {
      return;
    }
    const result = this.passwordPolicyManager.validatePassword(password, { username });
    if (!result.isValid) {
      throw new Error(`Invalid demo password for "${username}": ${result.message}`);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DemoCredentialSeeder };
}
