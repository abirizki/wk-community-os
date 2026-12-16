/**
 * Non-blocking live activity feed capturing cross-kelurahan web application events
 * with bounded ring-buffer storage for the SuperAdmin Live Dashboard.
 * @class
 */
class LiveActivityFeedService {
  /**
   * Creates a live activity feed service.
   * @param {Object} [options={}] - Options (`maxEntries`).
   */
  constructor(options = {}) {
    this.maxEntries = typeof options.maxEntries === 'number' && options.maxEntries > 0 ? options.maxEntries : 2000;
    this.entries = [];
    this._seq = 0;
  }

  /**
   * Records a web application activity event.
   * @param {Object} event - Activity event payload.
   * @returns {Object} Stored activity entry.
   */
  record(event = {}) {
    const entry = {
      id: `act-${Date.now()}-${++this._seq}`,
      timestamp: event.timestamp || new Date().toISOString(),
      tenantId: event.tenantId || null,
      tenantCode: event.tenantCode || null,
      module: event.module || 'system',
      action: event.action || 'UNKNOWN',
      userId: event.userId || null,
      role: event.role || null,
      summary: event.summary || '',
      metadata: event.metadata || {}
    };

    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries);
    }
    return entry;
  }

  /**
   * Returns recent activity entries in reverse chronological order.
   * @param {Object} [filters={}] - Optional tenantId, tenantCode, module, action, userId, limit.
   * @returns {Array<Object>} Matching recent activities.
   */
  getRecent(filters = {}) {
    const limit = typeof filters.limit === 'number' && filters.limit > 0 ? filters.limit : 50;
    const matched = [];
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const e = this.entries[i];
      if (filters.tenantId && e.tenantId !== filters.tenantId) continue;
      if (filters.tenantCode && e.tenantCode !== filters.tenantCode) continue;
      if (filters.module && e.module !== filters.module) continue;
      if (filters.action && e.action !== filters.action) continue;
      if (filters.userId && e.userId !== filters.userId) continue;
      matched.push(e);
      if (matched.length >= limit) break;
    }
    return matched;
  }

  /**
   * Computes aggregated activity statistics over a rolling window.
   * @param {number} [windowMinutes=60] - Rolling time window in minutes.
   * @returns {Object} Aggregated activity metrics.
   */
  getActivityStats(windowMinutes = 60) {
    const cutoff = Date.now() - windowMinutes * 60 * 1000;
    const byModule = {};
    const byTenant = {};
    let recentCount = 0;

    for (const e of this.entries) {
      const ts = Date.parse(e.timestamp);
      if (ts >= cutoff) {
        recentCount += 1;
        byModule[e.module] = (byModule[e.module] || 0) + 1;
        const tenantKey = e.tenantCode || e.tenantId || 'global';
        byTenant[tenantKey] = (byTenant[tenantKey] || 0) + 1;
      }
    }

    return {
      totalBuffered: this.entries.length,
      windowMinutes,
      eventsInWindow: recentCount,
      byModule,
      byTenant
    };
  }
}

module.exports = { LiveActivityFeedService };
