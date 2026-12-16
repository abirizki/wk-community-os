const { RoleService } = require('../Role/RoleService');
const { KelurahanOnboardingService } = require('../Provisioning/KelurahanOnboardingService');
const { RuntimeMetricsAdapter } = require('../Telemetry/RuntimeMetricsAdapter');
const { LiveActivityFeedService } = require('../Telemetry/LiveActivityFeedService');
const { ErrorTelemetryService } = require('../Telemetry/ErrorTelemetryService');
const { DocumentTransactionMonitor } = require('../Telemetry/DocumentTransactionMonitor');

const SUPER_ADMIN_PERMISSIONS = [
  'adminpanel.overview.view',
  'adminpanel.activity.view',
  'adminpanel.session.manage',
  'adminpanel.kelurahan.manage',
  'adminpanel.stakeholder.assist',
  'adminpanel.document.monitor',
  'adminpanel.error.manage'
];

/**
 * Unified SuperAdmin Control Plane facade combining Authentication/Sessions (Sprint 1),
 * Delegated Kelurahan Bootstrap & Onboarding (Sprint 2), and Live Pure-Node Telemetry (Sprint 3).
 * @class
 */
class SuperAdminPanelService {
  /**
   * Creates a SuperAdmin panel service.
   * @param {Object} deps - Injected services.
   */
  constructor(deps = {}) {
    this.roleService = deps.roleService || new RoleService();
    this.userService = deps.userService;
    this.authService = deps.authService;
    this.onboardingService = deps.onboardingService || new KelurahanOnboardingService({
      userService: this.userService,
      profileService: deps.profileService,
      organizationService: deps.organizationService,
      kelurahanService: deps.kelurahanService,
      rwService: deps.rwService,
      rtService: deps.rtService,
      operatorService: deps.operatorService
    });
    this.runtimeMetrics = deps.runtimeMetrics || new RuntimeMetricsAdapter(deps.metricsOptions);
    this.activityFeed = deps.activityFeed || new LiveActivityFeedService();
    this.errorTelemetry = deps.errorTelemetry || new ErrorTelemetryService();
    this.documentMonitor = deps.documentMonitor || new DocumentTransactionMonitor({
      errorTelemetry: this.errorTelemetry,
      activityFeed: this.activityFeed
    });

    this._ensureSuperAdminRole();
  }

  /** @private */
  _ensureSuperAdminRole() {
    if (!this.roleService.getRoles().has('SUPER_ADMIN')) {
      this.roleService.register('SUPER_ADMIN', SUPER_ADMIN_PERMISSIONS);
    } else {
      const existing = this.roleService.getRoles().get('SUPER_ADMIN');
      for (const perm of SUPER_ADMIN_PERMISSIONS) {
        existing.add(perm);
      }
    }
    this.roleService.registerSuperAdminAliases('SUPER_ADMIN');
  }

  /** @private */
  _assertSuperAdmin(actor, permission = 'adminpanel.overview.view') {
    const roles = [];
    if (actor && Array.isArray(actor.roles)) roles.push(...actor.roles);
    if (actor && actor.role) roles.push(actor.role);

    const allowed = roles.some((r) => this.roleService.hasPermission(r, permission));
    if (!allowed) {
      throw new Error(`Forbidden: SuperAdmin access required (${permission}).`);
    }
  }

  /**
   * Tab 1: Returns live overview of system health, online users, kelurahan onboarding,
   * document transactions, errors, and recent activity stats.
   * @param {Object} actor - Requesting admin principal.
   * @returns {Object} Live overview payload.
   */
  getLiveOverview(actor) {
    this._assertSuperAdmin(actor, 'adminpanel.overview.view');
    return {
      generatedAt: new Date().toISOString(),
      systemHealth: this.runtimeMetrics.collectSnapshot(),
      onlineUsers: this.authService.getOnlineUsers(),
      kelurahanOverview: this.onboardingService.getOnboardingOverview(),
      documentSummary: this.documentMonitor.getSummary(),
      errorSummary: this.errorTelemetry.getSummary(),
      activityStats: this.activityFeed.getActivityStats(60)
    };
  }

  /**
   * Tab 2: Returns live online users and recent web application activity stream.
   * @param {Object} actor - Requesting admin principal.
   * @param {Object} [filters={}] - Optional filters (`tenantId`, `tenantCode`, `role`, `module`, `limit`).
   * @returns {Object} `{ onlineUsers, recentActivity }`.
   */
  getLiveActivityAndOnlineUsers(actor, filters = {}) {
    this._assertSuperAdmin(actor, 'adminpanel.activity.view');
    return {
      onlineUsers: this.authService.getOnlineUsers({
        tenantId: filters.tenantId,
        role: filters.role,
        onlineWithinMs: filters.onlineWithinMs
      }),
      recentActivity: this.activityFeed.getRecent({
        tenantId: filters.tenantId,
        tenantCode: filters.tenantCode,
        module: filters.module,
        action: filters.action,
        userId: filters.userId,
        limit: filters.limit || 50
      })
    };
  }

  /**
   * Tab 2 action: Forces logout of all active sessions belonging to a target user.
   * @param {Object} actor - Requesting admin principal.
   * @param {string} targetUserId - User ID to disconnect.
   * @returns {Object} `{ targetUserId, revokedSessions }`.
   */
  forceLogoutUser(actor, targetUserId) {
    this._assertSuperAdmin(actor, 'adminpanel.session.manage');
    const revokedSessions = this.authService.forceLogoutUser(targetUserId);
    this.activityFeed.record({
      module: 'admin_panel',
      action: 'FORCE_LOGOUT',
      userId: actor.id || null,
      role: actor.role || 'SUPER_ADMIN',
      summary: `SuperAdmin memutus ${revokedSessions} sesi aktif untuk user ${targetUserId}`,
      metadata: { targetUserId, revokedSessions }
    });
    return { targetUserId, revokedSessions };
  }

  /**
   * Tab 3 action: Bootstraps a new kelurahan tenant (10-digit Kemendagri code)
   * with exactly 1 Bootstrap Admin Kelurahan account.
   * @param {Object} actor - Requesting admin principal.
   * @param {Object} payload - Kelurahan bootstrap payload.
   * @returns {Object} `{ kelurahan, organization, adminAccount }`.
   */
  bootstrapNewKelurahan(actor, payload) {
    this._assertSuperAdmin(actor, 'adminpanel.kelurahan.manage');
    const result = this.onboardingService.bootstrapKelurahan(payload);
    this.activityFeed.record({
      tenantId: result.kelurahan.tenantId,
      tenantCode: result.kelurahan.kemendagriCode,
      module: 'admin_panel',
      action: 'KELURAHAN_BOOTSTRAPPED',
      userId: actor.id || null,
      role: actor.role || 'SUPER_ADMIN',
      summary: `Kelurahan ${result.kelurahan.name} (${result.kelurahan.kemendagriCode}) didaftarkan dengan 1 akun Admin Kelurahan`,
      metadata: { mode: result.kelurahan.mode, adminUserId: result.adminAccount.userId }
    });
    return result;
  }

  /**
   * Tab 3 query: Lists kelurahan tenants and onboarding status.
   * @param {Object} actor - Requesting admin principal.
   * @param {Object} [filters={}] - Optional filters.
   * @returns {Array<Object>} Kelurahan records.
   */
  listKelurahan(actor, filters = {}) {
    this._assertSuperAdmin(actor, 'adminpanel.kelurahan.manage');
    return this.onboardingService.registry.list(filters);
  }

  /**
   * Tab 3 action: Updates enabled feature modules for a kelurahan tenant.
   * @param {Object} actor - Requesting admin principal.
   * @param {string} kemendagriCode - 10-digit code.
   * @param {Array<string>} modules - Enabled module keys.
   * @returns {Object} Updated kelurahan record.
   */
  updateKelurahanModules(actor, kemendagriCode, modules) {
    this._assertSuperAdmin(actor, 'adminpanel.kelurahan.manage');
    const updated = this.onboardingService.registry.setEnabledModules(kemendagriCode, modules);
    this.activityFeed.record({
      tenantId: updated.tenantId,
      tenantCode: updated.kemendagriCode,
      module: 'admin_panel',
      action: 'KELURAHAN_MODULES_UPDATED',
      userId: actor.id || null,
      role: actor.role || 'SUPER_ADMIN',
      summary: `Konfigurasi modul kelurahan ${updated.name} (${updated.kemendagriCode}) diperbarui`,
      metadata: { enabledModules: updated.enabledModules }
    });
    return updated;
  }

  /**
   * Tab 4 action: SuperAdmin Assist dry-run validation for bulk stakeholder rows.
   * @param {Object} actor - Requesting admin principal.
   * @param {string} kemendagriCode - 10-digit code.
   * @param {Array<Object>} rows - Stakeholder rows.
   * @returns {Object} Dry-run validation preview.
   */
  assistDryRunStakeholders(actor, kemendagriCode, rows) {
    this._assertSuperAdmin(actor, 'adminpanel.stakeholder.assist');
    return this.onboardingService.provisioner.dryRun(kemendagriCode, rows);
  }

  /**
   * Tab 4 action: SuperAdmin Assist bulk stakeholder provisioning for a kelurahan.
   * @param {Object} actor - Requesting admin principal.
   * @param {string} kemendagriCode - 10-digit code.
   * @param {Array<Object>} rows - Stakeholder rows.
   * @param {Object} [options={}] - Provisioner options.
   * @returns {Object} Provisioning handover package.
   */
  assistProvisionStakeholders(actor, kemendagriCode, rows, options = {}) {
    this._assertSuperAdmin(actor, 'adminpanel.stakeholder.assist');
    const res = this.onboardingService.step3ProvisionStakeholders(kemendagriCode, rows, options);
    this.activityFeed.record({
      tenantId: res.tenantId,
      tenantCode: res.kemendagriCode,
      module: 'admin_panel',
      action: 'STAKEHOLDERS_PROVISIONED',
      userId: actor.id || null,
      role: actor.role || 'SUPER_ADMIN',
      summary: `${res.provisionedCount} akun stakeholder berhasil dibuat untuk kelurahan ${res.kemendagriCode}`,
      metadata: { mode: res.mode, provisionedCount: res.provisionedCount }
    });
    return res;
  }

  /**
   * Tab 4 action: Resets a user's password to a new temporary password and revokes existing sessions.
   * @param {Object} actor - Requesting admin principal.
   * @param {string} targetUserId - Target user ID.
   * @param {Object} [options={}] - Options (`prefix`, `expiresInDays`).
   * @returns {Object} `{ userId, temporaryPassword, expiresAt, revokedSessions }`.
   */
  resetUserPassword(actor, targetUserId, options = {}) {
    this._assertSuperAdmin(actor, 'adminpanel.session.manage');
    const issued = this.userService.issueTemporaryPassword(targetUserId, Object.assign({
      mustChangePassword: true
    }, options));
    if (!issued) {
      throw new Error(`User '${targetUserId}' not found.`);
    }
    const revokedSessions = this.authService.forceLogoutUser(targetUserId);
    this.activityFeed.record({
      tenantId: issued.user.tenantId || null,
      tenantCode: issued.user.tenantCode || null,
      module: 'admin_panel',
      action: 'PASSWORD_RESET',
      userId: actor.id || null,
      role: actor.role || 'SUPER_ADMIN',
      summary: `SuperAdmin mereset kata sandi user ${targetUserId} (${revokedSessions} sesi dicabut)`,
      metadata: { targetUserId, revokedSessions }
    });
    return {
      userId: issued.user.id,
      temporaryPassword: issued.temporaryPassword,
      mustChangePassword: true,
      expiresAt: issued.expiresAt,
      revokedSessions
    };
  }

  /**
   * Tab 5 query: Returns document transaction KPIs and failed technical queue.
   * @param {Object} actor - Requesting admin principal.
   * @param {Object} [filters={}] - Optional `tenantCode`, `documentType`.
   * @returns {Object} `{ summary, failedQueue }`.
   */
  getDocumentMonitor(actor, filters = {}) {
    this._assertSuperAdmin(actor, 'adminpanel.document.monitor');
    return {
      summary: this.documentMonitor.getSummary(filters),
      failedQueue: this.documentMonitor.getFailedQueue(filters)
    };
  }

  /**
   * Tab 5 action: Retries a system-failed document transaction.
   * @param {Object} actor - Requesting admin principal.
   * @param {string} txId - Failed transaction ID.
   * @param {Function} retryHandler - Recovery handler.
   * @returns {Object} Retry outcome.
   */
  retryFailedDocument(actor, txId, retryHandler) {
    this._assertSuperAdmin(actor, 'adminpanel.document.monitor');
    const result = this.documentMonitor.retryTransaction(txId, retryHandler);
    this.activityFeed.record({
      tenantCode: result.transaction.tenantCode,
      module: 'admin_panel',
      action: result.success ? 'DOCUMENT_RETRY_SUCCESS' : 'DOCUMENT_RETRY_FAILED',
      userId: actor.id || null,
      role: actor.role || 'SUPER_ADMIN',
      summary: `Retry dokumen ${txId}: ${result.success ? 'BERHASIL' : 'GAGAL'}`,
      metadata: { txId, retryCount: result.transaction.retryCount }
    });
    return result;
  }

  /**
   * Tab 5 query: Lists grouped runtime errors/bugs.
   * @param {Object} actor - Requesting admin principal.
   * @param {Object} [filters={}] - Optional `status`, `severity`, `module`, `tenantCode`.
   * @returns {Object} `{ summary, errors }`.
   */
  getErrorLogs(actor, filters = {}) {
    this._assertSuperAdmin(actor, 'adminpanel.error.manage');
    return {
      summary: this.errorTelemetry.getSummary(),
      errors: this.errorTelemetry.listErrors(filters)
    };
  }

  /**
   * Tab 5 action: Updates bug status (`OPEN` | `INVESTIGATING` | `RESOLVED`).
   * @param {Object} actor - Requesting admin principal.
   * @param {string} fingerprint - Bug fingerprint.
   * @param {string} status - New status.
   * @param {string} [note=''] - Optional note.
   * @returns {Object|null} Updated bug record.
   */
  updateBugStatus(actor, fingerprint, status, note = '') {
    this._assertSuperAdmin(actor, 'adminpanel.error.manage');
    return this.errorTelemetry.updateStatus(fingerprint, status, note);
  }
}

module.exports = { SuperAdminPanelService, SUPER_ADMIN_PERMISSIONS };
