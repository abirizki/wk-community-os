/**
 * Captures, deduplicates (by fingerprint), and tracks runtime errors and bugs
 * across BumiWarga web application modules for the SuperAdmin Live Dashboard.
 * @class
 */
class ErrorTelemetryService {
  /**
   * Creates an error telemetry service.
   * @param {Object} [options={}] - Options (`alertCallback`, `alertThresholdCount`).
   */
  constructor(options = {}) {
    this.errors = new Map();
    this.alertCallback = typeof options.alertCallback === 'function' ? options.alertCallback : null;
    this.alertThresholdCount = typeof options.alertThresholdCount === 'number' ? options.alertThresholdCount : 5;
  }

  /**
   * Captures an error/exception and groups repeated occurrences by fingerprint.
   * @param {Error|string} error - Error instance or message.
   * @param {Object} [context={}] - Context (`module`, `action`, `severity`, `tenantCode`, `userId`, `metadata`).
   * @returns {Object} Aggregated bug record.
   */
  captureError(error, context = {}) {
    const errObj = error instanceof Error ? error : new Error(String(error || 'Unknown error'));
    const moduleName = context.module || 'system';
    const action = context.action || 'unknown';
    const severity = context.severity || 'ERROR';
    const normalizedMsg = String(errObj.message || 'Unknown error')
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>')
      .replace(/\b\d{4,}\b/g, '<num>');
    const fingerprint = `${moduleName}:${action}:${errObj.name}:${normalizedMsg}`;
    const now = new Date().toISOString();

    let record = this.errors.get(fingerprint);
    if (!record) {
      record = {
        fingerprint,
        severity,
        module: moduleName,
        action,
        errorName: errObj.name || 'Error',
        message: errObj.message || 'Unknown error',
        stack: errObj.stack || null,
        count: 1,
        firstSeenAt: now,
        lastSeenAt: now,
        status: 'OPEN',
        resolutionNote: null,
        affectedTenants: context.tenantCode ? [context.tenantCode] : [],
        sampleContext: {
          tenantCode: context.tenantCode || null,
          userId: context.userId || null,
          metadata: context.metadata || {}
        }
      };
      this.errors.set(fingerprint, record);
    } else {
      record.count += 1;
      record.lastSeenAt = now;
      if (severity === 'CRITICAL') {
        record.severity = 'CRITICAL';
      }
      if (record.status === 'RESOLVED') {
        record.status = 'OPEN';
      }
      if (context.tenantCode && !record.affectedTenants.includes(context.tenantCode)) {
        record.affectedTenants.push(context.tenantCode);
      }
      this.errors.set(fingerprint, record);
    }

    if (this.alertCallback && (severity === 'CRITICAL' || record.count === this.alertThresholdCount)) {
      try {
        this.alertCallback(record);
      } catch (_err) {
        // Never throw from alert callback
      }
    }

    return record;
  }

  /**
   * Lists captured bug records with optional filters.
   * @param {Object} [filters={}] - Filters (`status`, `severity`, `module`, `tenantCode`).
   * @returns {Array<Object>} Matching error records sorted by most recently seen.
   */
  listErrors(filters = {}) {
    const items = [];
    for (const record of this.errors.values()) {
      if (filters.status && record.status !== filters.status) continue;
      if (filters.severity && record.severity !== filters.severity) continue;
      if (filters.module && record.module !== filters.module) continue;
      if (filters.tenantCode && !record.affectedTenants.includes(filters.tenantCode)) continue;
      items.push(record);
    }
    return items.sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt));
  }

  /**
   * Updates investigation/resolution status of a tracked bug.
   * @param {string} fingerprint - Bug fingerprint.
   * @param {'OPEN'|'INVESTIGATING'|'RESOLVED'} status - New status.
   * @param {string} [note=''] - Optional resolution note.
   * @returns {Object|null} Updated record.
   */
  updateStatus(fingerprint, status, note = '') {
    const record = this.errors.get(fingerprint);
    if (!record) return null;
    record.status = status;
    record.resolutionNote = note || record.resolutionNote;
    record.updatedAt = new Date().toISOString();
    this.errors.set(fingerprint, record);
    return record;
  }

  /**
   * Returns aggregated error/bug KPIs for the SuperAdmin Dashboard.
   * @returns {Object} Error summary.
   */
  getSummary() {
    let openBugs = 0;
    let criticalOpen = 0;
    let totalOccurrences = 0;
    const byModule = {};

    for (const r of this.errors.values()) {
      totalOccurrences += r.count;
      byModule[r.module] = (byModule[r.module] || 0) + r.count;
      if (r.status !== 'RESOLVED') {
        openBugs += 1;
        if (r.severity === 'CRITICAL') {
          criticalOpen += 1;
        }
      }
    }

    return {
      totalUniqueBugs: this.errors.size,
      openBugs,
      criticalOpen,
      totalOccurrences,
      byModule
    };
  }
}

module.exports = { ErrorTelemetryService };
