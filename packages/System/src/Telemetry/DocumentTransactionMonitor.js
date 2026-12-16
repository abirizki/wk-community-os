/**
 * Monitors document and letter transactions across all kelurahan, distinguishing
 * successful issuances, pending workflows, business rejections, and technical/system failures
 * with built-in retry support for the SuperAdmin Live Dashboard.
 * @class
 */
class DocumentTransactionMonitor {
  /**
   * Creates a document transaction monitor.
   * @param {Object} [options={}] - Optional `errorTelemetry` and `activityFeed`.
   */
  constructor(options = {}) {
    this.transactions = new Map();
    this.errorTelemetry = options.errorTelemetry || null;
    this.activityFeed = options.activityFeed || null;
  }

  /**
   * Registers or updates a document transaction.
   * @param {Object} tx - Transaction details (`txId`, `tenantCode`, `documentType`, `citizenId`, `status`, `startedAt`).
   * @returns {Object} Stored transaction record.
   */
  recordTransaction(tx) {
    const now = new Date().toISOString();
    const txId = tx.txId || tx.id || `doc-${Date.now()}`;
    const record = Object.assign({
      txId,
      tenantCode: tx.tenantCode || null,
      documentType: tx.documentType || 'SURAT',
      citizenId: tx.citizenId || null,
      referenceNumber: tx.referenceNumber || null,
      status: tx.status || 'PENDING',
      startedAt: tx.startedAt || now,
      completedAt: tx.completedAt || null,
      processingMinutes: tx.processingMinutes || null,
      pdfId: tx.pdfId || null,
      qrVerified: Boolean(tx.qrVerified),
      rejectionReason: tx.rejectionReason || null,
      errorCode: tx.errorCode || null,
      errorMessage: tx.errorMessage || null,
      retryCount: tx.retryCount || 0,
      updatedAt: now
    }, tx, { txId });

    this.transactions.set(txId, record);
    return record;
  }

  /**
   * Marks a document transaction as successfully issued/completed.
   * @param {string} txId - Transaction ID.
   * @param {Object} [details={}] - Optional `referenceNumber`, `pdfId`, `qrVerified`, `completedAt`.
   * @returns {Object} Updated transaction.
   */
  markSuccess(txId, details = {}) {
    const tx = this._requireTx(txId);
    const completedAt = details.completedAt || new Date().toISOString();
    const durationMin = Math.max(0, Math.round(((Date.parse(completedAt) - Date.parse(tx.startedAt)) / 60000) * 100) / 100);

    tx.status = 'SUCCESS';
    tx.completedAt = completedAt;
    tx.processingMinutes = durationMin;
    tx.referenceNumber = details.referenceNumber || tx.referenceNumber;
    tx.pdfId = details.pdfId || tx.pdfId;
    tx.qrVerified = details.qrVerified !== undefined ? Boolean(details.qrVerified) : true;
    tx.errorCode = null;
    tx.errorMessage = null;
    tx.updatedAt = completedAt;
    this.transactions.set(txId, tx);

    if (this.activityFeed) {
      this.activityFeed.record({
        tenantCode: tx.tenantCode,
        module: 'letter',
        action: 'DOCUMENT_ISSUED',
        summary: `Dokumen ${tx.documentType} (${tx.txId}) berhasil diterbitkan`,
        metadata: { txId, referenceNumber: tx.referenceNumber }
      });
    }
    return tx;
  }

  /**
   * Marks a document transaction as rejected/revoked for business reasons.
   * @param {string} txId - Transaction ID.
   * @param {string} reason - Business rejection/revocation reason.
   * @returns {Object} Updated transaction.
   */
  markRejected(txId, reason) {
    const tx = this._requireTx(txId);
    const now = new Date().toISOString();
    tx.status = 'BUSINESS_REJECTED';
    tx.rejectionReason = reason || 'Rejected by approver';
    tx.completedAt = now;
    tx.updatedAt = now;
    this.transactions.set(txId, tx);
    return tx;
  }

  /**
   * Marks a document transaction as failed due to a technical/system error.
   * @param {string} txId - Transaction ID.
   * @param {Object} errorInfo - `{ errorCode, errorMessage, severity }`.
   * @returns {Object} Updated transaction.
   */
  markSystemFailed(txId, errorInfo = {}) {
    const tx = this._requireTx(txId);
    const now = new Date().toISOString();
    tx.status = 'SYSTEM_FAILED';
    tx.errorCode = errorInfo.errorCode || 'DOCUMENT_RENDER_ERROR';
    tx.errorMessage = errorInfo.errorMessage || 'Failed to process document';
    tx.updatedAt = now;
    this.transactions.set(txId, tx);

    if (this.errorTelemetry) {
      this.errorTelemetry.captureError(new Error(`${tx.errorCode}: ${tx.errorMessage}`), {
        module: 'document_transaction',
        action: tx.documentType,
        severity: errorInfo.severity || 'ERROR',
        tenantCode: tx.tenantCode,
        metadata: { txId }
      });
    }
    return tx;
  }

  /**
   * Retries a system-failed document transaction via a caller-provided handler.
   * @param {string} txId - Transaction ID.
   * @param {Function} retryHandler - Function receiving `tx` and returning issuance details or throwing.
   * @returns {Object} `{ retried: true, success: boolean, transaction }`.
   */
  retryTransaction(txId, retryHandler) {
    const tx = this._requireTx(txId);
    if (tx.status !== 'SYSTEM_FAILED') {
      throw new Error(`Transaction '${txId}' is not in SYSTEM_FAILED status (current: ${tx.status}).`);
    }
    tx.retryCount += 1;
    tx.updatedAt = new Date().toISOString();

    try {
      const result = retryHandler(tx) || {};
      const updated = this.markSuccess(txId, result);
      return { retried: true, success: true, transaction: updated };
    } catch (err) {
      const failed = this.markSystemFailed(txId, {
        errorCode: tx.errorCode || 'RETRY_FAILED',
        errorMessage: err.message
      });
      return { retried: true, success: false, transaction: failed };
    }
  }

  /**
   * Returns all transactions currently in SYSTEM_FAILED state.
   * @param {Object} [filters={}] - Optional `tenantCode`, `documentType`.
   * @returns {Array<Object>} Failed transactions.
   */
  getFailedQueue(filters = {}) {
    const failed = [];
    for (const tx of this.transactions.values()) {
      if (tx.status !== 'SYSTEM_FAILED') continue;
      if (filters.tenantCode && tx.tenantCode !== filters.tenantCode) continue;
      if (filters.documentType && tx.documentType !== filters.documentType) continue;
      failed.push(tx);
    }
    return failed;
  }

  /**
   * Computes aggregated KPIs for successful, pending, rejected, and system-failed documents.
   * @param {Object} [filters={}] - Optional `tenantCode`, `documentType`.
   * @returns {Object} Document transaction summary.
   */
  getSummary(filters = {}) {
    let total = 0;
    let success = 0;
    let pending = 0;
    let businessRejected = 0;
    let systemFailed = 0;
    let totalProcessingMinutes = 0;
    const byTenant = {};

    for (const tx of this.transactions.values()) {
      if (filters.tenantCode && tx.tenantCode !== filters.tenantCode) continue;
      if (filters.documentType && tx.documentType !== filters.documentType) continue;

      total += 1;
      const tKey = tx.tenantCode || 'global';
      if (!byTenant[tKey]) {
        byTenant[tKey] = { total: 0, success: 0, pending: 0, businessRejected: 0, systemFailed: 0 };
      }
      byTenant[tKey].total += 1;

      if (tx.status === 'SUCCESS') {
        success += 1;
        byTenant[tKey].success += 1;
        if (typeof tx.processingMinutes === 'number') {
          totalProcessingMinutes += tx.processingMinutes;
        }
      } else if (tx.status === 'BUSINESS_REJECTED') {
        businessRejected += 1;
        byTenant[tKey].businessRejected += 1;
      } else if (tx.status === 'SYSTEM_FAILED') {
        systemFailed += 1;
        byTenant[tKey].systemFailed += 1;
      } else {
        pending += 1;
        byTenant[tKey].pending += 1;
      }
    }

    const attemptedFinal = success + systemFailed;
    const technicalSuccessRate = attemptedFinal > 0
      ? Math.round((success / attemptedFinal) * 10000) / 100
      : 100;
    const avgProcessingMinutes = success > 0
      ? Math.round((totalProcessingMinutes / success) * 100) / 100
      : 0;

    return {
      total,
      success,
      pending,
      businessRejected,
      systemFailed,
      technicalSuccessRate,
      avgProcessingMinutes,
      byTenant
    };
  }

  /** @private */
  _requireTx(txId) {
    const tx = this.transactions.get(txId);
    if (!tx) {
      throw new Error(`Document transaction '${txId}' not found.`);
    }
    return tx;
  }
}

module.exports = { DocumentTransactionMonitor };
