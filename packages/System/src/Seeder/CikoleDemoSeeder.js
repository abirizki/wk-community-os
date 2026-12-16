/**
 * Seeds Kelurahan Cikole demo credentials, multi-family citizen demographics,
 * and cross-module operational records so every dashboard displays live data.
 * @class
 */
class CikoleDemoSeeder {
  /**
   * Creates a Kelurahan Cikole demo seeder.
   * @param {Object} [services={}] - Injected System and Citizen services.
   * @param {Object} [dataset=null] - Optional preloaded Kelurahan Cikole dataset.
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
    this.stores = {
      families: new Map(),
      administrativeRequests: new Map(),
      letters: new Map(),
      complaints: new Map(),
      aspirations: new Map(),
      pbbSppt: new Map(),
      healthProfiles: new Map(),
      posyanduVisits: new Map(),
      ancVisits: new Map(),
      referrals: new Map(),
      schools: new Map(),
      students: new Map(),
    };
  }

  /**
   * Loads config/cikole-demo-data.json in Node.js environments.
   * @returns {Object} Kelurahan Cikole demo dataset.
   */
  loadDataset() {
    if (this.dataset) {
      return this.dataset;
    }
    if (typeof require === 'function') {
      const path = require('path');
      const fs = require('fs');
      const filePath = path.resolve(__dirname, '../../../../config/cikole-demo-data.json');
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
    throw new Error('Kelurahan Cikole dataset must be provided in non-Node runtimes.');
  }

  /**
   * Seeds all Kelurahan Cikole territories, roles, stakeholders, citizen accounts,
   * family units, and operational module datasets, then returns live dashboard metrics.
   * @returns {Object} Seeding summary and live dashboard metrics.
   */
  seed() {
    const data = this.loadDataset();
    const organization = this._seedOrganization(data.organization);
    const territories = this._seedTerritories(data.territories);
    const roles = this._seedRolesAndPermissions(data.roles || {});
    const stakeholders = this._seedUsers(data.stakeholders || [], 'STAKEHOLDER');

    const loginCitizens = (data.citizens || []).filter((c) => c.hasLoginAccount !== false);
    const citizenAccounts = this._seedUsers(loginCitizens, 'CITIZEN');
    const citizenEntities = this._seedCitizenEntities(data.citizens || []);

    this._seedCollection(this.stores.families, data.families || [], 'id');
    const seeds = data.dashboardSeeds || {};
    this._seedCollection(this.stores.administrativeRequests, seeds.administrativeRequests || [], 'id');
    this._seedCollection(this.stores.letters, seeds.letters || [], 'id');
    this._seedCollection(this.stores.complaints, seeds.complaints || [], 'id');
    this._seedCollection(this.stores.aspirations, seeds.aspirations || [], 'id');
    this._seedCollection(this.stores.pbbSppt, seeds.pbbSppt || [], 'spptId');
    this._seedCollection(this.stores.healthProfiles, seeds.healthProfiles || [], 'id');
    this._seedCollection(this.stores.posyanduVisits, seeds.posyanduVisits || [], 'id');
    this._seedCollection(this.stores.ancVisits, seeds.ancVisits || [], 'id');
    this.stores.educationMeta = seeds.education || { schools: [], students: [], dropouts: 0, literacyEnrollments: 0 };
    this._seedCollection(this.stores.referrals, seeds.referrals || [], 'id');
    this._seedCollection(this.stores.schools, this.stores.educationMeta.schools || [], 'id');
    this._seedCollection(this.stores.students, this.stores.educationMeta.students || [], 'id');

    return {
      metadata: data.metadata,
      organization,
      territories,
      rolesCount: roles.length,
      stakeholdersCount: stakeholders.length,
      citizenAccountsCount: citizenAccounts.length,
      citizenDemographicsCount: citizenEntities.length,
      familiesCount: this.stores.families.size,
      stakeholders,
      citizenAccounts,
      dashboardSummary: this.getDashboardSummary(data),
    };
  }

  /**
   * Computes live dashboard summaries aligned with all WKOS dashboard modules.
   * @param {Object} [data=null] - Dataset to compute from.
   * @returns {Object} Aggregated dashboard metrics.
   */
  getDashboardSummary(data = null) {
    const dataset = data || this.loadDataset();
    const citizens = dataset.citizens || [];
    const families = Array.from(this.stores.families.values());
    const requests = Array.from(this.stores.administrativeRequests.values());
    const letters = Array.from(this.stores.letters.values());
    const complaints = Array.from(this.stores.complaints.values());
    const aspirations = Array.from(this.stores.aspirations.values());
    const pbb = Array.from(this.stores.pbbSppt.values());
    const health = Array.from(this.stores.healthProfiles.values());
    const posyandu = Array.from(this.stores.posyanduVisits.values());
    const anc = Array.from(this.stores.ancVisits.values());
    const referrals = Array.from(this.stores.referrals.values());
    const students = Array.from(this.stores.students.values());

    const refDate = new Date('2026-12-14T00:00:00.000Z');
    const ageOf = (birthDate) => {
      const dob = new Date(birthDate);
      let age = refDate.getUTCFullYear() - dob.getUTCFullYear();
      const m = refDate.getUTCMonth() - dob.getUTCMonth();
      if (m < 0 || (m === 0 && refDate.getUTCDate() < dob.getUTCDate())) {
        age -= 1;
      }
      return age;
    };

    const livingCitizens = citizens.filter((c) => c.residentStatus !== 'DECEASED');
    const ageDistribution = { '0-5': 0, '6-17': 0, '18-35': 0, '36-55': 0, '56+': 0 };
    livingCitizens.forEach((c) => {
      const age = ageOf(c.birthDate);
      if (age <= 5) ageDistribution['0-5'] += 1;
      else if (age <= 17) ageDistribution['6-17'] += 1;
      else if (age <= 35) ageDistribution['18-35'] += 1;
      else if (age <= 55) ageDistribution['36-55'] += 1;
      else ageDistribution['56+'] += 1;
    });

    const pbbCollected = pbb
      .filter((item) => item.paymentStatus === 'LUNAS')
      .reduce((sum, item) => sum + item.taxAmount, 0);
    const pbbArrears = pbb.reduce((sum, item) => sum + item.arrearsAmount, 0);

    return {
      citizenDashboard: {
        totalCitizens: livingCitizens.length,
        totalAllRecords: citizens.length,
        activeCitizens: citizens.filter((c) => c.residentStatus === 'ACTIVE').length,
        inactiveCitizens: citizens.filter((c) => c.residentStatus === 'INACTIVE').length,
        deceasedCitizens: citizens.filter((c) => c.residentStatus === 'DECEASED').length,
        maleCount: livingCitizens.filter((c) => c.gender === 'MALE').length,
        femaleCount: livingCitizens.filter((c) => c.gender === 'FEMALE').length,
        ageDistribution,
      },
      familyDashboard: {
        totalFamilies: families.length,
        activeFamilies: families.filter((f) => f.status === 'ACTIVE').length,
        inactiveFamilies: families.filter((f) => f.status === 'INACTIVE').length,
      },
      administrativeServiceDashboard: {
        totalRequests: requests.length,
        pendingRequests: requests.filter((r) => ['SUBMITTED', 'RT_VERIFIED', 'RW_VERIFIED'].includes(r.requestStatus)).length,
        completedRequests: requests.filter((r) => r.requestStatus === 'COMPLETED').length,
        rejectedRequests: requests.filter((r) => r.requestStatus === 'REJECTED').length,
      },
      letterDashboard: {
        totalLetters: letters.length,
        issuedLetters: letters.filter((l) => l.letterStatus === 'ISSUED').length,
        pendingSignature: letters.filter((l) => l.letterStatus === 'PENDING_SIGNATURE').length,
        revokedLetters: letters.filter((l) => l.letterStatus === 'REVOKED').length,
        draftLetters: letters.filter((l) => l.letterStatus === 'DRAFT').length,
      },
      complaintDashboard: {
        totalComplaints: complaints.length,
        openComplaints: complaints.filter((c) => ['SUBMITTED', 'IN_REVIEW', 'ASSIGNED', 'REOPENED'].includes(c.status)).length,
        resolvedOrClosedComplaints: complaints.filter((c) => ['RESOLVED', 'CLOSED'].includes(c.status)).length,
        criticalPending: complaints.filter((c) => c.priority === 'CRITICAL' && !['RESOLVED', 'CLOSED'].includes(c.status)).length,
      },
      aspirationDashboard: {
        totalAspirations: aspirations.length,
        submittedAspirations: aspirations.filter((a) => a.status === 'SUBMITTED').length,
        inReviewOrAssigned: aspirations.filter((a) => ['IN_REVIEW', 'ASSIGNED'].includes(a.status)).length,
        implementedAspirations: aspirations.filter((a) => a.status === 'IMPLEMENTED').length,
      },
      pbbDashboard: {
        totalSppt: pbb.length,
        paidSppt: pbb.filter((p) => p.paymentStatus === 'LUNAS').length,
        unpaidSppt: pbb.filter((p) => p.paymentStatus === 'BELUM LUNAS').length,
        overdueOrArrearsSppt: pbb.filter((p) => p.paymentStatus === 'MENUNGGAK' || (p.paymentStatus === 'BELUM LUNAS' && new Date(p.dueDate) < refDate)).length,
        totalCollected: pbbCollected,
        totalArrears: pbbArrears,
      },
      healthDashboard: {
        totalProfiles: health.length,
        healthy: health.filter((h) => h.healthStatus === 'HEALTHY').length,
        observation: health.filter((h) => h.healthStatus === 'OBSERVATION').length,
        treatment: health.filter((h) => h.healthStatus === 'TREATMENT').length,
        critical: health.filter((h) => h.healthStatus === 'CRITICAL').length,
      },
      posyanduDashboard: {
        totalVisits: posyandu.length,
        uniqueCitizensServed: new Set(posyandu.map((v) => v.citizenId)).size,
        visitsThisMonth: posyandu.filter((v) => v.visitDate.startsWith('2026-12')).length,
        followUpRequired: posyandu.filter((v) => v.developmentStatus === 'NEEDS_MONITORING').length,
      },
      ancDashboard: {
        totalAncVisits: anc.length,
        pregnanciesMonitored: new Set(anc.map((v) => v.pregnancyId)).size,
        highRiskRecords: anc.filter((v) => v.riskStatus === 'HIGH_RISK').length,
        followUpRequired: anc.filter((v) => v.followUpRequired).length,
      },
      referralDashboard: {
        total: referrals.length,
        pending: referrals.filter((r) => r.referralStatus === 'PENDING').length,
        active: referrals.filter((r) => ['ACCEPTED', 'IN_PROGRESS'].includes(r.referralStatus)).length,
        completed: referrals.filter((r) => r.referralStatus === 'COMPLETED').length,
      },
      educationDashboard: {
        totalSchools: this.stores.schools.size,
        totalStudents: students.length,
        activeScholarships: students.filter((s) => s.scholarshipStatus === 'ACTIVE').length,
        dropouts: (this.stores.educationMeta && this.stores.educationMeta.dropouts) || 0,
      },
    };
  }

  /** @private */
  _seedOrganization(orgData) {
    if (!orgData) return null;
    return this.organizationService.read(orgData.id) || this.organizationService.create(orgData);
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
      const list = Array.isArray(permissions) ? permissions : [];
      list.forEach((perm) => this.permissionService.register(perm));
      this.roleService.register(roleName, list);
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
        fullName: account.fullName || null,
        title: account.title || null,
        category: account.category || (accountType === 'CITIZEN' ? 'Warga' : 'Stakeholder'),
        phone: account.phone || null,
        contact: account.email,
        scope: account.scope || (account.rt ? { rt: account.rt, rw: account.rw, kelurahan: 'Kelurahan Cikole' } : null),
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
          tenantId: (account.scope && account.scope.kelurahanId) || 'kel-cikole',
          status: 'active',
          activated: true,
          passwordPolicy: 'default',
          profile: profilePayload,
        });
      } else {
        // Re-sync demo credentials on every run so a stale/older account never
        // breaks login (username, email, NIK, and password always match the
        // canonical dataset). Password is re-hashed by UserService.update.
        const sync = {
          username: account.username,
          email: account.email,
          password: account.password,
        };
        if (account.nik) {
          sync.nik = account.nik;
        }
        user = this.userService.update(user.id, sync);
      }

      this.userService.activate(user.id);
      this.userService.update(user.id, {
        role: account.role,
        roles: account.roles || [account.role],
        scope: profilePayload.scope,
        accountType,
      });

      this.profileService.save(user.id, profilePayload);

      if (account.role === 'OPERATOR' && !this.operatorService.items.get(account.id)) {
        this.operatorService.create({
          id: account.id,
          userId: user.id,
          username: account.username,
          fullName: account.fullName || null,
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
        fullName: account.fullName || null,
        title: profilePayload.title,
        category: profilePayload.category,
        scope: profilePayload.scope,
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
      const id = citizen.citizenId || citizen.id;
      const existing = this.citizenService.read(id);
      if (existing) {
        created.push(existing);
        continue;
      }
      try {
        created.push(this.citizenService.create(citizen));
      } catch (err) {
        if (err.message === 'Duplicate KK' && typeof CitizenEntity === 'function') {
          const entity = new CitizenEntity(citizen);
          this.citizenService.items.set(entity.citizenId, entity);
          created.push(entity);
        } else {
          throw err;
        }
      }
    }
    return created;
  }

  /** @private */
  _seedCollection(targetMap, items, keyField) {
    for (const item of items) {
      const key = item[keyField];
      if (!targetMap.has(key)) {
        targetMap.set(key, item);
      }
    }
  }

  /** @private */
  _validatePassword(password, username) {
    if (!this.passwordPolicyManager) return;
    const result = this.passwordPolicyManager.validatePassword(password, { username });
    if (!result.isValid) {
      throw new Error(`Invalid demo password for "${username}": ${result.message}`);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CikoleDemoSeeder };
}
