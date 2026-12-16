const os = require('os');
const fs = require('fs');
const path = require('path');

/**
 * Collects real Node.js runtime and host resource metrics (Memory, CPU, Hard Disk, App Storage)
 * with configurable health thresholds.
 * @class
 */
class RuntimeMetricsAdapter {
  /**
   * Creates a runtime metrics adapter.
   * @param {Object} [options={}] - Configuration options.
   */
  constructor(options = {}) {
    this.storageDir = options.storageDir || path.resolve(__dirname, '../../../../storage');
    this.diskPath = options.diskPath || this.storageDir;
    this.thresholds = Object.assign({
      memoryDegradedPercent: 85,
      memoryCriticalPercent: 95,
      diskDegradedPercent: 80,
      diskCriticalPercent: 92
    }, options.thresholds || {});
  }

  /**
   * Returns current host and Node.js process memory metrics.
   * @returns {Object} Memory metrics in MB and percentage.
   */
  getMemoryMetrics() {
    const totalBytes = os.totalmem();
    const freeBytes = os.freemem();
    const usedBytes = totalBytes - freeBytes;
    const proc = process.memoryUsage();
    const toMb = (b) => Math.round((b / (1024 * 1024)) * 100) / 100;

    return {
      hostTotalMb: toMb(totalBytes),
      hostFreeMb: toMb(freeBytes),
      hostUsedMb: toMb(usedBytes),
      hostUsedPercent: totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 10000) / 100 : 0,
      processRssMb: toMb(proc.rss),
      processHeapUsedMb: toMb(proc.heapUsed),
      processHeapTotalMb: toMb(proc.heapTotal)
    };
  }

  /**
   * Returns host CPU core count, load averages, and uptime.
   * @returns {Object} CPU and uptime metrics.
   */
  getCpuMetrics() {
    const cpus = os.cpus() || [];
    const loadAvg = os.loadavg();
    return {
      cores: cpus.length,
      model: cpus[0] ? cpus[0].model : 'unknown',
      loadAvg1m: Math.round(loadAvg[0] * 100) / 100,
      loadAvg5m: Math.round(loadAvg[1] * 100) / 100,
      loadAvg15m: Math.round(loadAvg[2] * 100) / 100,
      processUptimeSeconds: Math.round(process.uptime()),
      hostUptimeSeconds: Math.round(os.uptime())
    };
  }

  /**
   * Returns filesystem disk usage (using fs.statfsSync) and application storage folder usage.
   * @returns {Object} Disk and app storage metrics.
   */
  getDiskMetrics() {
    const toGb = (b) => Math.round((b / (1024 * 1024 * 1024)) * 100) / 100;
    const toMb = (b) => Math.round((b / (1024 * 1024)) * 100) / 100;

    let totalBytes = 0;
    let freeBytes = 0;
    let usedBytes = 0;
    let usedPercent = 0;

    const target = fs.existsSync(this.diskPath) ? this.diskPath : process.cwd();
    if (typeof fs.statfsSync === 'function') {
      const stat = fs.statfsSync(target);
      totalBytes = Number(stat.blocks) * Number(stat.bsize);
      freeBytes = Number(stat.bavail) * Number(stat.bsize);
      usedBytes = Math.max(0, totalBytes - freeBytes);
      usedPercent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 10000) / 100 : 0;
    }

    const appStorageBytes = this._dirSizeBytes(this.storageDir);
    return {
      mountTarget: target,
      diskTotalGb: toGb(totalBytes),
      diskUsedGb: toGb(usedBytes),
      diskFreeGb: toGb(freeBytes),
      diskUsedPercent: usedPercent,
      appStorageDir: this.storageDir,
      appStorageBytes,
      appStorageMb: toMb(appStorageBytes)
    };
  }

  /**
   * Collects a unified real-time system health snapshot.
   * @returns {Object} Complete resource metrics and evaluated health status.
   */
  collectSnapshot() {
    const memory = this.getMemoryMetrics();
    const cpu = this.getCpuMetrics();
    const disk = this.getDiskMetrics();

    let status = 'HEALTHY';
    const warnings = [];

    if (memory.hostUsedPercent >= this.thresholds.memoryCriticalPercent) {
      status = 'CRITICAL';
      warnings.push(`Host memory usage critical (${memory.hostUsedPercent}%)`);
    } else if (memory.hostUsedPercent >= this.thresholds.memoryDegradedPercent) {
      status = 'DEGRADED';
      warnings.push(`Host memory usage high (${memory.hostUsedPercent}%)`);
    }

    if (disk.diskUsedPercent >= this.thresholds.diskCriticalPercent) {
      status = 'CRITICAL';
      warnings.push(`Disk usage critical (${disk.diskUsedPercent}%)`);
    } else if (disk.diskUsedPercent >= this.thresholds.diskDegradedPercent) {
      if (status === 'HEALTHY') status = 'DEGRADED';
      warnings.push(`Disk usage high (${disk.diskUsedPercent}%)`);
    }

    return {
      status,
      warnings,
      runtime: `Node.js ${process.version}`,
      platform: `${os.platform()} ${os.arch()}`,
      memory,
      cpu,
      disk,
      collectedAt: new Date().toISOString()
    };
  }

  /** @private */
  _dirSizeBytes(dirPath) {
    if (!dirPath || !fs.existsSync(dirPath)) {
      return 0;
    }
    let total = 0;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        total += this._dirSizeBytes(fullPath);
      } else if (entry.isFile()) {
        try {
          total += fs.statSync(fullPath).size;
        } catch (_err) {
          // Ignore transient files
        }
      }
    }
    return total;
  }
}

module.exports = { RuntimeMetricsAdapter };
