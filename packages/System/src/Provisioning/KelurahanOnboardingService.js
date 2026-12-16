const { KelurahanRegistryService } = require('../Tenant/KelurahanRegistryService');
const { BulkStakeholderProvisioner } = require('./BulkStakeholderProvisioner');
const { IdentityValidator } = require('../Authentication/IdentityValidator');

/**
 * Orchestrates SuperAdmin 1-account Kelurahan bootstrap and the delegated
 * 4-step Kelurahan Admin Onboarding Wizard.
 * @class
 */
class KelurahanOnboardingService {
  /**
   * Creates an onboarding service.
   * @param {Object} services - Injected System services.
   */
  constructor(services = {}) {
    this.registry = services.registry || new KelurahanRegistryService();
    this.userService = services.userService;
    this.profileService = services.profileService || null;
    this.organizationService = services.organizationService || null;
    this.kelurahanService = services.kelurahanService || null;
    this.rwService = services.rwService || null;
    this.rtService = services.rtService || null;
    this.operatorService = services.operatorService || null;
    this.provisioner = services.provisioner || new BulkStakeholderProvisioner(
      this.userService,
      this.profileService,
      this.operatorService
    );
  }

  /**
   * SuperAdmin step: registers a new kelurahan tenant by 10-digit Kemendagri code
   * and generates exactly 1 Bootstrap Admin Kelurahan account (NIP or NIK).
   * @param {Object} payload - Bootstrap payload.
   * @returns {Object} `{ kelurahan, organization, adminAccount }`.
   */
  bootstrapKelurahan(payload) {
    const code = String(payload.kemendagriCode || '').trim();
    const adminNip = payload.adminNip ? String(payload.adminNip).trim() : null;
    const adminNik = payload.adminNik ? String(payload.adminNik).trim() : null;

    if (!adminNip && !adminNik) {
      throw new Error('Bootstrap Admin Kelurahan requires either adminNip (18 digits) or adminNik (16 digits).');
    }
    if (adminNip && !IdentityValidator.isValidNip(adminNip)) {
      throw new Error(`Invalid adminNip '${adminNip}': must be 18 digits.`);
    }
    if (adminNik && !IdentityValidator.isValidNik(adminNik)) {
      throw new Error(`Invalid adminNik '${adminNik}': must be 16 digits.`);
    }

    const kelurahan = this.registry.registerKelurahan({
      kemendagriCode: code,
      name: payload.name,
      district: payload.district,
      city: payload.city,
      province: payload.province,
      mode: payload.mode || 'PRODUCTION',
      enabledModules: payload.enabledModules,
      profile: payload.profile
    });

    let organization = null;
    if (this.organizationService && typeof this.organizationService.create === 'function') {
      organization = this.organizationService.create({
        id: `org-${code}`,
        name: `Pemerintah ${kelurahan.name}`,
        type: 'KELURAHAN',
        tenantCode: code,
        district: kelurahan.district,
        city: kelurahan.city,
        province: kelurahan.province
      });
    }

    if (this.kelurahanService && typeof this.kelurahanService.create === 'function') {
      this.kelurahanService.create({
        id: kelurahan.tenantId,
        code,
        name: kelurahan.name,
        organizationId: organization ? organization.id : `org-${code}`
      });
    }

    const adminUserId = `usr-${code}-admin`;
    const adminProfile = {
      role: 'KELURAHAN_ADMIN',
      scope: { kelurahanId: kelurahan.tenantId, tenantCode: code },
      phone: payload.adminPhone || null,
      contact: payload.adminEmail || payload.adminPhone || null
    };

    const adminUser = this.userService.registerUnique({
      id: adminUserId,
      username: null,
      email: payload.adminEmail || null,
      nip: adminNip,
      nik: adminNik,
      role: 'KELURAHAN_ADMIN',
      roles: ['KELURAHAN_ADMIN', 'KELURAHAN'],
      tenantId: kelurahan.tenantId,
      tenantCode: code,
      scope: adminProfile.scope,
      accountType: 'STAKEHOLDER',
      status: 'active',
      activated: true,
      profile: adminProfile
    });

    const isTrialUniform = (kelurahan.mode === 'TRIAL' || kelurahan.mode === 'DEMO') && Boolean(payload.uniformPassword);
    const issued = this.userService.issueTemporaryPassword(adminUser.id, {
      prefix: payload.passwordPrefix || 'BW',
      password: isTrialUniform ? payload.uniformPassword : null,
      mustChangePassword: !isTrialUniform,
      expiresInDays: isTrialUniform ? 0 : (payload.tempPasswordDays || 7)
    });

    if (this.profileService && typeof this.profileService.save === 'function') {
      this.profileService.save(adminUser.id, adminProfile);
    }

    kelurahan.bootstrapAdminUserId = adminUser.id;
    if (isTrialUniform) {
      this.registry.updateOnboardingStep(code, 'passwordChanged', true);
    }

    return {
      kelurahan: this.registry.getByCode(code),
      organization,
      adminAccount: {
        userId: adminUser.id,
        loginIdentifier: adminNip || adminNik,
        identifierType: adminNip ? 'NIP' : 'NIK',
        role: 'KELURAHAN_ADMIN',
        roles: adminUser.roles,
        tenantId: kelurahan.tenantId,
        tenantCode: code,
        temporaryPassword: issued.temporaryPassword,
        mustChangePassword: Boolean(issued.user.mustChangePassword),
        expiresAt: issued.expiresAt
      }
    };
  }

  /**
   * Onboarding Step 1 (Admin Kelurahan): completes first-login password change.
   * @param {string} kemendagriCode - 10-digit code.
   * @param {string} adminUserId - Bootstrap admin user ID.
   * @param {string} newPassword - New personal password.
   * @returns {Object} Updated kelurahan record.
   */
  step1CompletePasswordChange(kemendagriCode, adminUserId, newPassword) {
    const kelurahan = this._requireKelurahan(kemendagriCode);
    const user = this.userService.read(adminUserId);
    if (!user || user.tenantCode !== kelurahan.kemendagriCode) {
      throw new Error('Unauthorized: admin user does not belong to this kelurahan.');
    }
    this.userService.completePasswordChange(adminUserId, newPassword);
    return this.registry.updateOnboardingStep(kelurahan.kemendagriCode, 'passwordChanged', true);
  }

  /**
   * Onboarding Step 2 (Admin Kelurahan): saves kelurahan profile and creates RW/RT structure.
   * @param {string} kemendagriCode - 10-digit code.
   * @param {Object} payload - `{ profile, rws, rts }`.
   * @returns {Object} `{ kelurahan, rws, rts }`.
   */
  step2ConfigureProfileAndTerritories(kemendagriCode, payload = {}) {
    const kelurahan = this._requireKelurahan(kemendagriCode);
    const code = kelurahan.kemendagriCode;

    if (payload.profile) {
      this.registry.updateProfile(code, payload.profile);
      this.registry.updateOnboardingStep(code, 'profileCompleted', true);
    }

    const createdRws = [];
    for (const rw of (payload.rws || [])) {
      const rwCode = String(rw.code || rw).padStart(3, '0');
      const rwRecord = {
        id: `rw-${code}-${rwCode}`,
        code: rwCode,
        name: rw.name || `RW ${rwCode}`,
        kelurahanId: kelurahan.tenantId,
        tenantCode: code
      };
      if (this.rwService && typeof this.rwService.create === 'function') {
        createdRws.push(this.rwService.create(rwRecord));
      } else {
        createdRws.push(rwRecord);
      }
    }

    const createdRts = [];
    for (const rt of (payload.rts || [])) {
      const rtCode = String(rt.code).padStart(3, '0');
      const rwCode = String(rt.rwCode).padStart(3, '0');
      const rtRecord = {
        id: `rt-${code}-${rtCode}`,
        code: rtCode,
        name: rt.name || `RT ${rtCode}`,
        rwId: `rw-${code}-${rwCode}`,
        rwCode,
        kelurahanId: kelurahan.tenantId,
        tenantCode: code
      };
      if (this.rtService && typeof this.rtService.create === 'function') {
        createdRts.push(this.rtService.create(rtRecord));
      } else {
        createdRts.push(rtRecord);
      }
    }

    if (createdRws.length > 0 && createdRts.length > 0) {
      this.registry.updateOnboardingStep(code, 'territoriesConfigured', true);
    }

    return {
      kelurahan: this.registry.getByCode(code),
      rws: createdRws,
      rts: createdRts
    };
  }

  /**
   * Onboarding Step 3 (Admin Kelurahan): dry-runs or provisions kelurahan stakeholders via NIP/KK.
   * @param {string} kemendagriCode - 10-digit code.
   * @param {Array<Object>} rows - Stakeholder rows.
   * @param {Object} [options={}] - Provisioner options.
   * @returns {Object} Provisioning result + updated kelurahan record.
   */
  step3ProvisionStakeholders(kemendagriCode, rows = [], options = {}) {
    const kelurahan = this._requireKelurahan(kemendagriCode);
    const result = this.provisioner.provision(kelurahan.kemendagriCode, rows, Object.assign({
      mode: kelurahan.mode
    }, options));

    if (result.provisionedCount > 0) {
      this.registry.updateOnboardingStep(kelurahan.kemendagriCode, 'stakeholdersProvisioned', true);
    }

    return Object.assign({}, result, {
      kelurahan: this.registry.getByCode(kelurahan.kemendagriCode)
    });
  }

  /**
   * Onboarding Step 4: executes automated pre-flight checks and activates the kelurahan.
   * @param {string} kemendagriCode - 10-digit code.
   * @param {Object} [options={}] - Activation options (`force: boolean`).
   * @returns {Object} `{ kelurahan, smokeCheck }`.
   */
  step4Activate(kemendagriCode, options = {}) {
    const kelurahan = this._requireKelurahan(kemendagriCode);
    const code = kelurahan.kemendagriCode;
    const tenantUsers = this.userService.list({ tenantCode: code });
    const rwCount = this.rwService
      ? Array.from(this.rwService.items.values()).filter((r) => r.tenantCode === code).length
      : 0;
    const rtCount = this.rtService
      ? Array.from(this.rtService.items.values()).filter((r) => r.tenantCode === code).length
      : 0;

    const smokeCheck = {
      passed: tenantUsers.length >= 2 && rwCount >= 1 && rtCount >= 1,
      totalAccounts: tenantUsers.length,
      rwCount,
      rtCount,
      checkedAt: new Date().toISOString()
    };

    const activated = this.registry.activateKelurahan(code, options);
    return { kelurahan: activated, smokeCheck };
  }

  /**
   * Returns a live onboarding overview of all kelurahan for the SuperAdmin Dashboard.
   * @returns {Object} Onboarding status summary and per-kelurahan progress list.
   */
  getOnboardingOverview() {
    const all = this.registry.list();
    return {
      totalKelurahan: all.length,
      onboardingCount: all.filter((k) => k.status === 'ONBOARDING').length,
      readyCount: all.filter((k) => k.status === 'READY').length,
      activeCount: all.filter((k) => k.status === 'ACTIVE').length,
      kelurahanList: all.map((k) => ({
        tenantId: k.tenantId,
        kemendagriCode: k.kemendagriCode,
        name: k.name,
        city: k.city,
        mode: k.mode,
        status: k.status,
        onboardingProgress: k.onboardingProgress,
        onboardingSteps: k.onboardingSteps,
        stakeholderCount: this.userService.list({ tenantCode: k.kemendagriCode }).length
      }))
    };
  }

  /** @private */
  _requireKelurahan(kemendagriCode) {
    const kelurahan = this.registry.getByCode(kemendagriCode);
    if (!kelurahan) {
      throw new Error(`Kelurahan '${kemendagriCode}' not found.`);
    }
    return kelurahan;
  }
}

module.exports = { KelurahanOnboardingService };
