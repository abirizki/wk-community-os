const { PasswordHasher } = require('./PasswordHasher');
const { SessionService } = require('../Session/SessionService');
const { UserService } = require('../User/UserService');

/**
 * Provides authentication operations for the System package.
 * Supports login via NIP (18-digit ASN), No. KK (16-digit RT/RW/Posyandu with multi-role selection),
 * NIK (16-digit Citizen), and legacy Username/Email/ID without disrupting existing flows.
 * @class
 */
class SystemAuthenticationService {
  /**
   * Creates an authentication service.
   * @param {Object} [sessionStore] - Session storage with `items` Map.
   * @param {Object} [userService] - User service.
   * @param {Object} [options={}] - Optional settings (passwordHasher, accessMonitor, requirePassword, sessionOptions).
   */
  constructor(sessionStore, userService, options = {}) {
    this.sessionStore = sessionStore || { items: new Map() };
    if (!this.sessionStore.items) {
      this.sessionStore.items = new Map();
    }
    this.userService = userService || new UserService();
    this.options = options;
    this.passwordHasher = options.passwordHasher || PasswordHasher;
    this.accessMonitor = options.accessMonitor || null;
    this.sessionService = new SessionService(this.sessionStore, options.sessionOptions);
    this._tokenSeq = 0;
  }

  /**
   * Logs in a user by ID, NIP, NIK, No. KK, username, or email.
   * When a No. KK maps to multiple active roles (e.g. RT_HEAD + Posyandu in the same household),
   * returns `requiresRoleSelection: true` with `availableAccounts` unless `context.selectedUserId`
   * or `context.selectedRole` is provided.
   * @param {string} identifier - User ID, NIP, NIK, No. KK, username, or email.
   * @param {string} password - Password.
   * @param {Object} [context={}] - Optional metadata (ipAddress, userAgent, tenantId, selectedUserId, selectedRole).
   * @returns {Object} Authentication result.
   */
  login(identifier, password, context = {}) {
    const candidates = typeof this.userService.findAllByIdentifier === 'function'
      ? this.userService.findAllByIdentifier(identifier)
      : (() => {
        const u = this.userService.read(identifier);
        return u ? [u] : [];
      })();

    if (candidates.length === 0) {
      this._recordAccess('LOGIN_FAILED', null, context, { identifier, reason: 'USER_NOT_FOUND' });
      return { success: false, code: 'USER_NOT_FOUND', message: 'User not found' };
    }

    let scoped = candidates;
    if (context.selectedUserId) {
      scoped = scoped.filter((u) => u.id === context.selectedUserId);
    } else if (context.selectedRole) {
      scoped = scoped.filter((u) => {
        const roles = Array.isArray(u.roles) ? u.roles : (u.role ? [u.role] : []);
        return u.role === context.selectedRole || roles.includes(context.selectedRole);
      });
    }

    if (scoped.length === 0) {
      this._recordAccess('LOGIN_FAILED', null, context, { identifier, reason: 'ROLE_NOT_FOUND' });
      return { success: false, code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' };
    }

    const enabled = scoped.filter((u) => u.status !== 'suspended' && u.status !== 'disabled');
    if (enabled.length === 0) {
      this._recordAccess('LOGIN_FAILED', scoped[0].id, context, { identifier, reason: 'ACCOUNT_DISABLED' });
      return { success: false, code: 'ACCOUNT_DISABLED', message: 'User account is disabled' };
    }

    const verified = enabled.filter((u) => this._verifyPasswordForUser(u, password));
    if (verified.length === 0) {
      this._recordAccess('LOGIN_FAILED', enabled[0].id, context, { identifier, reason: 'INVALID_PASSWORD' });
      return { success: false, code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' };
    }

    if (verified.length > 1) {
      return {
        success: false,
        requiresRoleSelection: true,
        code: 'ROLE_SELECTION_REQUIRED',
        message: 'Pilih peran akun untuk melanjutkan',
        availableAccounts: verified.map((u) => ({
          userId: u.id,
          role: u.role || (Array.isArray(u.roles) ? u.roles[0] : null),
          roles: Array.isArray(u.roles) ? u.roles : (u.role ? [u.role] : []),
          scope: u.scope || null,
          tenantId: u.tenantId || null,
          tenantCode: u.tenantCode || null
        }))
      };
    }

    const user = verified[0];

    if (user.mustChangePassword && user.tempPasswordExpiresAt && Date.now() > Date.parse(user.tempPasswordExpiresAt)) {
      this._recordAccess('LOGIN_FAILED', user.id, context, { identifier, reason: 'TEMP_PASSWORD_EXPIRED' });
      return {
        success: false,
        code: 'TEMP_PASSWORD_EXPIRED',
        message: 'Kata sandi sementara telah kedaluwarsa. Hubungi Admin.'
      };
    }

    const token = `token-${Date.now()}-${++this._tokenSeq}`;
    const roles = Array.isArray(user.roles) ? user.roles : (user.role ? [user.role] : []);
    const tenantId = context.tenantId || user.tenantId || (user.scope && user.scope.kelurahanId) || null;
    const tenantCode = context.tenantCode || user.tenantCode || null;
    const sessionPayload = {
      userId: user.id,
      username: user.username || null,
      nip: user.nip || null,
      kkNumber: user.kkNumber || null,
      nik: user.nik || null,
      role: user.role || roles[0] || null,
      roles,
      tenantId,
      tenantCode,
      ipAddress: context.ipAddress || null,
      userAgent: context.userAgent || null
    };

    const session = this.sessionService.create(token, sessionPayload);

    if (typeof this.userService.update === 'function') {
      this.userService.update(user.id, { lastLoginAt: new Date().toISOString() });
    }

    this._recordAccess('LOGIN_SUCCESS', user.id, context, {
      username: user.username,
      role: sessionPayload.role,
      tenantId
    });

    return {
      success: true,
      token,
      user,
      session,
      mustChangePassword: Boolean(user.mustChangePassword)
    };
  }

  /**
   * Logs out a user.
   * @param {string} token - Session token.
   * @returns {boolean} True when removed.
   */
  logout(token) {
    const existing = this.sessionStore.items.get(token);
    const removed = this.sessionService.invalidate(token);
    if (removed && existing) {
      this._recordAccess('LOGOUT', existing.userId, {}, { username: existing.username });
    }
    return removed;
  }

  /**
   * Returns the current session payload for a token without throwing.
   * @param {string} token - Session token.
   * @returns {Object|null} Session payload.
   */
  currentUser(token) {
    return this.sessionService.validate(token, false);
  }

  /**
   * Refreshes session activity timestamp for online tracking.
   * @param {string} token - Session token.
   * @returns {Object|null} Updated session or null if invalid.
   */
  heartbeat(token) {
    return this.sessionService.touch(token);
  }

  /**
   * Returns currently online users from active sessions.
   * @param {Object} [filters={}] - Optional tenantId, role, or onlineWithinMs filters.
   * @returns {Object} Online users summary.
   */
  getOnlineUsers(filters = {}) {
    return this.sessionService.getOnlineUsers(filters);
  }

  /**
   * Revokes all sessions for a given user (SuperAdmin force-logout).
   * @param {string} userId - User ID.
   * @returns {number} Count of revoked sessions.
   */
  forceLogoutUser(userId) {
    const count = this.sessionService.revokeUserSessions(userId);
    if (count > 0) {
      this._recordAccess('FORCE_LOGOUT', userId, {}, { revokedSessions: count });
    }
    return count;
  }

  /**
   * Creates a session token directly.
   * @param {Object} payload - Token payload.
   * @returns {string} Token identifier.
   */
  createToken(payload) {
    const token = `token-${Date.now()}-${++this._tokenSeq}`;
    this.sessionService.create(token, payload);
    return token;
  }

  /** @private */
  _verifyPasswordForUser(user, password) {
    const mustVerify = Boolean(user.passwordHash || this.options.requirePassword);
    if (!mustVerify) {
      return true;
    }
    return Boolean(
      user.passwordHash &&
      this.passwordHasher &&
      this.passwordHasher.verify(password, user.passwordHash)
    );
  }

  /** @private */
  _recordAccess(eventType, userId, context = {}, details = {}) {
    if (!this.accessMonitor || typeof this.accessMonitor.logEvent !== 'function') {
      return;
    }
    try {
      this.accessMonitor.logEvent({
        eventType,
        userId,
        ipAddress: context.ipAddress || null,
        details
      });
    } catch (_err) {
      // Do not fail auth flow if audit logging fails
    }
  }
}

module.exports = { SystemAuthenticationService };
