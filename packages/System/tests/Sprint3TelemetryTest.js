const assert = require('assert');
const path = require('path');

const { RuntimeMetricsAdapter } = require('../src/Telemetry/RuntimeMetricsAdapter');
const { LiveActivityFeedService } = require('../src/Telemetry/LiveActivityFeedService');
const { ErrorTelemetryService } = require('../src/Telemetry/ErrorTelemetryService');
const { DocumentTransactionMonitor } = require('../src/Telemetry/DocumentTransactionMonitor');

function run() {
  // 1. RuntimeMetricsAdapter (real Node.js host & process metrics, zero placeholders)
  const metrics = new RuntimeMetricsAdapter({
    storageDir: path.resolve(__dirname, '../../../storage')
  });
  const snap = metrics.collectSnapshot();
  assert(['HEALTHY', 'DEGRADED', 'CRITICAL'].includes(snap.status), 'Valid health status');
  assert(snap.memory.hostTotalMb > 0, 'Host total memory must be > 0');
  assert(snap.memory.processRssMb > 0, 'Process RSS must be > 0');
  assert(snap.cpu.cores >= 1, 'CPU cores must be >= 1');
  assert(snap.disk.diskTotalGb > 0, 'Disk total GB must be > 0');
  assert(snap.disk.diskUsedPercent >= 0 && snap.disk.diskUsedPercent <= 100, 'Disk percent in [0,100]');
  assert(snap.disk.appStorageBytes >= 0, 'App storage bytes >= 0');

  // 2. LiveActivityFeedService (recording, filtering, ring buffer)
  const feed = new LiveActivityFeedService({ maxEntries: 5 });
  feed.record({ tenantCode: '3272041001', module: 'auth', action: 'LOGIN_SUCCESS', userId: 'u1', role: 'LURAH' });
  feed.record({ tenantCode: '3272041001', module: 'letter', action: 'LETTER_REQUESTED', userId: 'c1', role: 'CITIZEN' });
  feed.record({ tenantCode: '3217012002', module: 'complaint', action: 'COMPLAINT_SUBMITTED', userId: 'c2', role: 'CITIZEN' });
  feed.record({ tenantCode: '3272041001', module: 'posyandu', action: 'POSYANDU_VISIT', userId: 'p1', role: 'Posyandu' });
  feed.record({ tenantCode: '3272041001', module: 'pbb', action: 'PBB_PAID', userId: 'v1', role: 'Verifier' });
  feed.record({ tenantCode: '3272041001', module: 'letter', action: 'LETTER_ISSUED', userId: 'a1', role: 'KELURAHAN' });

  assert.strictEqual(feed.entries.length, 5, 'Ring buffer must cap at maxEntries=5');
  const cikoleFeed = feed.getRecent({ tenantCode: '3272041001', limit: 10 });
  assert.strictEqual(cikoleFeed.length, 4);
  assert.strictEqual(cikoleFeed[0].action, 'LETTER_ISSUED', 'Most recent entry must be first');
  const feedStats = feed.getActivityStats(60);
  assert.strictEqual(feedStats.eventsInWindow, 5);
  assert.strictEqual(feedStats.byTenant['3272041001'], 4);

  // 3. ErrorTelemetryService (fingerprinting, deduplication, critical alerts, status updates)
  const alerts = [];
  const errorTelemetry = new ErrorTelemetryService({
    alertCallback: (rec) => alerts.push(rec),
    alertThresholdCount: 3
  });

  const e1 = errorTelemetry.captureError(new Error('PDF render timeout for letter 10045'), {
    module: 'letter',
    action: 'generatePdf',
    severity: 'ERROR',
    tenantCode: '3272041001'
  });
  const e2 = errorTelemetry.captureError(new Error('PDF render timeout for letter 10099'), {
    module: 'letter',
    action: 'generatePdf',
    severity: 'ERROR',
    tenantCode: '3217012002'
  });
  assert.strictEqual(e1.fingerprint, e2.fingerprint, 'Numeric IDs should normalize to same bug fingerprint');
  assert.strictEqual(e2.count, 2);
  assert.strictEqual(e2.affectedTenants.length, 2);

  // Critical error triggers immediate alert
  errorTelemetry.captureError(new Error('Database connection refused'), {
    module: 'database',
    action: 'connect',
    severity: 'CRITICAL',
    tenantCode: '3272041001'
  });
  assert.strictEqual(alerts.length, 1, 'CRITICAL error must trigger alertCallback');

  errorTelemetry.updateStatus(e1.fingerprint, 'RESOLVED', 'Increased PDF timeout to 30s');
  const errSummary = errorTelemetry.getSummary();
  assert.strictEqual(errSummary.totalUniqueBugs, 2);
  assert.strictEqual(errSummary.openBugs, 1);
  assert.strictEqual(errSummary.criticalOpen, 1);

  // 4. DocumentTransactionMonitor (SUCCESS, PENDING, BUSINESS_REJECTED, SYSTEM_FAILED + retry)
  const docMonitor = new DocumentTransactionMonitor({
    errorTelemetry,
    activityFeed: feed
  });

  const start = new Date(Date.now() - 12 * 60000).toISOString(); // 12 minutes ago
  docMonitor.recordTransaction({ txId: 'tx-1', tenantCode: '3272041001', documentType: 'SKTM', citizenId: 'cit-1', startedAt: start });
  docMonitor.markSuccess('tx-1', { referenceNumber: '470/001/SKTM/CKL/2026', pdfId: 'pdf-1', qrVerified: true });

  docMonitor.recordTransaction({ txId: 'tx-2', tenantCode: '3272041001', documentType: 'SURAT_PENGANTAR', citizenId: 'cit-2' });
  // tx-2 stays PENDING

  docMonitor.recordTransaction({ txId: 'tx-3', tenantCode: '3272041001', documentType: 'SKTM', citizenId: 'cit-3' });
  docMonitor.markRejected('tx-3', 'Lampiran KK tidak terbaca');

  docMonitor.recordTransaction({ txId: 'tx-4', tenantCode: '3272041001', documentType: 'SKTM', citizenId: 'cit-4', startedAt: start });
  docMonitor.markSystemFailed('tx-4', { errorCode: 'PDF_RENDER_TIMEOUT', errorMessage: 'Template renderer timed out' });

  assert.strictEqual(docMonitor.getFailedQueue({ tenantCode: '3272041001' }).length, 1);
  const beforeRetry = docMonitor.getSummary({ tenantCode: '3272041001' });
  assert.strictEqual(beforeRetry.total, 4);
  assert.strictEqual(beforeRetry.success, 1);
  assert.strictEqual(beforeRetry.pending, 1);
  assert.strictEqual(beforeRetry.businessRejected, 1);
  assert.strictEqual(beforeRetry.systemFailed, 1);
  assert.strictEqual(beforeRetry.technicalSuccessRate, 50);

  // Retry failed transaction and recover to SUCCESS
  const retryRes = docMonitor.retryTransaction('tx-4', () => ({
    referenceNumber: '470/002/SKTM/CKL/2026',
    pdfId: 'pdf-4',
    qrVerified: true
  }));
  assert.strictEqual(retryRes.success, true);
  assert.strictEqual(retryRes.transaction.retryCount, 1);
  assert.strictEqual(docMonitor.getFailedQueue().length, 0);

  const afterRetry = docMonitor.getSummary({ tenantCode: '3272041001' });
  assert.strictEqual(afterRetry.success, 2);
  assert.strictEqual(afterRetry.systemFailed, 0);
  assert.strictEqual(afterRetry.technicalSuccessRate, 100);
  assert(afterRetry.avgProcessingMinutes >= 11, 'Avg processing minutes should reflect ~12 min SLA');

  console.log(JSON.stringify({
    success: true,
    runtimeStatus: snap.status,
    memoryUsedPercent: snap.memory.hostUsedPercent,
    diskUsedPercent: snap.disk.diskUsedPercent,
    errorSummary: errorTelemetry.getSummary(),
    documentSummaryAfterRetry: afterRetry
  }, null, 2));
}

run();
