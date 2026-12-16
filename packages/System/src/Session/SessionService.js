/**
 * Manages session lifecycle and active-user tracking for the System package.
 * @class
 */
class SessionService {
  /**
   * Creates a session service.
   * @param {Object} [store] - Session store with an `items` Map.
   * @param {Object} [options={}] - Session configuration options.
   */
  constructor(store, options = {}) {
    this.store = store || { items: new Map() };
    if (!this.store.items) {
      this.store.items = new Map();
    }
    this.defaultTtlMs = typeof options.defaultTtlMs === 'number' ? options.defaultTtlMs : 8 * 60 * 60 * 1000;
    this.defaultOnlineWindowMs = typeof options.defaultOnlineWindowMs === 'number' ? options.defaultOnlineWindowMs : 15 * 60 * 1000;
  }

  /**
   * Creates a session entry.
   * @param {string} token - Session token.
   * @param {Object} payload - Session payload.
   * @returns {Object} Stored session entry.
   */
  create(token, payload) {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const ttlMs = typeof (payload && payload.ttlMs) === 'number' ? payload.ttlMs : this.defaultTtlMs;
    const entry = Object.assign({}, payload, {
      token,
      createdAt: (payload && payload.createdAt) || nowIso,
      lastActivityAt: (payload && payload.lastActivityAt) || nowIso,
      expiresAt: (payload && payload.expiresAt) || (ttlMs > 0 ? new Date(now + ttlMs).toISOString() : null),
      status: 'ACTIVE'
    });
    this.store.items.set(token, entry);
    return entry;
  }

  /**
   * Validates a session and updates lastActivityAt when active.
   * @param {string} token - Session token.
   * @param {boolean} [touchActivity=true] - Whether to refresh lastActivityAt.
   * @returns {Object|null} Session payload or null when missing/expired.
   */
  validate(token, touchActivity = true) {
    const entry = this.store.items.get(token);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt && Date.now() > Date.parse(entry.expiresAt)) {
      this.store.items.delete(token);
      return null;
    }
    if (touchActivity) {
      entry.lastActivityAt = new Date().toISOString();
      this.store.items.set(token, entry);
    }
    return entry;
  }

  /**
   * Refreshes lastActivityAt for a valid session (heartbeat).
   * @param {string} token - Session token.
   * @returns {Object|null} Updated session or null if invalid.
   */
  touch(token) {
    return this.validate(token, true);
  }

  /**
   * Invalidates a session.
   * @param {string} token - Session token.
   * @returns {boolean} True when removed.
   */
  invalidate(token) {
    return this.store.items.delete(token);
  }

  /**
   * Returns all valid, non-expired sessions matching optional filters.
   * @param {Object} [filters={}] - Filter options (tenantId, role, userId, onlineWithinMs).
   * @returns {Array<Object>} Active sessions.
   */
  getActiveSessions(filters = {}) {
    const now = Date.now();
    const onlineWindowMs = typeof filters.onlineWithinMs === 'number' ? filters.onlineWithinMs : null;
    const active = [];

    for (const [token, entry] of this.store.items.entries()) {
      if (entry.expiresAt && now > Date.parse(entry.expiresAt)) {
        this.store.items.delete(token);
        continue;
      }
      if (filters.tenantId && entry.tenantId !== filters.tenantId) continue;
      if (filters.userId && entry.userId !== filters.userId) continue;
      if (filters.role) {
        const roles = Array.isArray(entry.roles) ? entry.roles : (entry.role ? [entry.role] : []);
        if (!roles.includes(filters.role)) continue;
      }
      if (onlineWindowMs !== null && entry.lastActivityAt) {
        if (now - Date.parse(entry.lastActivityAt) > onlineWindowMs) continue;
      }
      active.push(entry);
    }

    return active;
  }

  /**
   * Summarizes currently online users based on recent activity window.
   * @param {Object} [options={}] - Filter options (tenantId, role, onlineWithinMs).
   * @returns {Object} Online users count and deduplicated user list.
   */
  getOnlineUsers(options = {}) {
    const onlineWithinMs = typeof options.onlineWithinMs === 'number'
      ? options.onlineWithinMs
      : this.defaultOnlineWindowMs;
    const sessions = this.getActiveSessions({
      tenantId: options.tenantId,
      role: options.role,
      onlineWithinMs
    });

    const usersMap = new Map();
    for (const s of sessions) {
      const key = s.userId || s.username || s.token;
      const existing = usersMap.get(key);
      if (!existing || Date.parse(s.lastActivityAt) > Date.parse(existing.lastActivityAt)) {
        usersMap.set(key, {
          userId: s.userId,
          username: s.username,
          role: s.role || null,
          roles: s.roles || (s.role ? [s.role] : []),
          tenantId: s.tenantId || null,
          lastActivityAt: s.lastActivityAt,
          loginAt: s.createdAt,
          ipAddress: s.ipAddress || null,
          sessionCount: existing ? existing.sessionCount + 1 : 1
        });
      } else {
        existing.sessionCount += 1;
      }
    }

    const users = Array.from(usersMap.values());
    return {
      onlineCount: users.length,
      activeSessionsCount: sessions.length,
      windowMinutes: Math.round(onlineWithinMs / 60000),
      users
    };
  }

  /**
   * Revokes all active sessions belonging to a user (Admin force-logout).
   * @param {string} userId - Target user ID.
   * @returns {number} Number of revoked sessions.
   */
  revokeUserSessions(userId) {
    let revoked = 0;
    for (const [token, entry] of this.store.items.entries()) {
      if (entry.userId === userId) {
        this.store.items.delete(token);
        revoked += 1;
      }
    }
    return revoked;
  }

  /**
   * Removes expired sessions from the store.
   * @returns {number} Number of expired sessions removed.
   */
  cleanupExpired() {
    const now = Date.now();
    let removed = 0;
    for (const [token, entry] of this.store.items.entries()) {
      if (entry.expiresAt && now > Date.parse(entry.expiresAt)) {
        this.store.items.delete(token);
        removed += 1;
      }
    }
    return removed;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SessionService };
}
