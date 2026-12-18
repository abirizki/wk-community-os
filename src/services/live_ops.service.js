/**
 * src/services/live_ops.service.js
 * Lightweight Live Operations Center Engine for BumiWarga:
 * - Rolling 15-minute APM (RPM, Avg/P95 Latency, 4xx/5xx Error Rate, Slowest Endpoints)
 * - Real-time Event Console broadcaster via Server-Sent Events (SSE)
 * - Global & Per-Kelurahan Maintenance Mode guard
 */

class LiveOpsService {
  constructor() {
    this.maxEvents = 200;
    this.windowMs = 15 * 60 * 1000; // 15 minutes rolling APM window
    this.events = [];
    this.requestSamples = [];
    this.sseClients = new Set();
    this._seq = 0;

    this.maintenance = {
      global: false,
      kelurahan: new Set(),
      message: 'Sistem sedang dalam pemeliharaan berkala. Mohon coba beberapa saat lagi.',
      updatedAt: null
    };
  }

  /**
   * Records a completed HTTP API request for APM & live event stream.
   */
  recordHttpRequest({ method, path, statusCode, latencyMs, user }) {
    const now = Date.now();
    const cleanPath = String(path || '/').split('?')[0];
    const moduleName = (cleanPath.split('/')[1] || 'api').toLowerCase();

    this.requestSamples.push({
      ts: now,
      method: method || 'GET',
      path: cleanPath,
      statusCode: Number(statusCode || 200),
      latencyMs: Number(latencyMs || 0)
    });
    this._pruneSamples(now);

    const isWriteOrError = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) || statusCode >= 400;
    if (isWriteOrError && !cleanPath.startsWith('/superadmin/live-stream')) {
      const severity =
        statusCode >= 500 ? 'CRITICAL'
          : statusCode >= 400 ? 'WARN'
            : ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) ? 'SUCCESS'
              : 'INFO';

      this.emitEvent({
        severity,
        module: moduleName,
        kelurahan: user?.kelurahan || 'Global',
        actor: user?.username || 'guest',
        role: user?.role || 'guest',
        action: `${method} /api${cleanPath}`,
        statusCode,
        latencyMs: Math.round(latencyMs || 0),
        summary: `${user?.username || 'guest'} (${user?.role || 'guest'}) ${method} /api${cleanPath} → ${statusCode} (${Math.round(latencyMs || 0)}ms)`
      });
    }
  }

  /**
   * Appends a live operations event and broadcasts it immediately to all SSE clients.
   */
  emitEvent(payload = {}) {
    const entry = {
      id: `ops-${Date.now()}-${++this._seq}`,
      timestamp: payload.timestamp || new Date().toISOString(),
      severity: payload.severity || 'INFO',
      module: payload.module || 'system',
      kelurahan: payload.kelurahan || 'Global',
      actor: payload.actor || 'system',
      role: payload.role || 'system',
      action: payload.action || 'EVENT',
      statusCode: payload.statusCode || null,
      latencyMs: payload.latencyMs !== undefined ? payload.latencyMs : null,
      summary: payload.summary || ''
    };

    this.events.push(entry);
    if (this.events.length > this.maxEvents) {
      this.events.splice(0, this.events.length - this.maxEvents);
    }

    this.broadcast('event', entry);
    return entry;
  }

  /**
   * Computes rolling 15-minute APM summary.
   */
  getApmSummary() {
    const now = Date.now();
    this._pruneSamples(now);

    const total = this.requestSamples.length;
    const oneMinCutoff = now - 60 * 1000;
    let rpm = 0;
    let count4xx = 0;
    let count5xx = 0;
    let totalLatency = 0;
    const latencies = [];
    const byEndpoint = new Map();

    for (const s of this.requestSamples) {
      if (s.ts >= oneMinCutoff) rpm += 1;
      if (s.statusCode >= 500) count5xx += 1;
      else if (s.statusCode >= 400) count4xx += 1;
      totalLatency += s.latencyMs;
      latencies.push(s.latencyMs);

      const epKey = `${s.method} ${s.path}`;
      const agg = byEndpoint.get(epKey) || { endpoint: epKey, count: 0, totalMs: 0, errors: 0 };
      agg.count += 1;
      agg.totalMs += s.latencyMs;
      if (s.statusCode >= 500) agg.errors += 1;
      byEndpoint.set(epKey, agg);
    }

    latencies.sort((a, b) => a - b);
    const p95Index = latencies.length > 0 ? Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95)) : 0;
    const avgLatencyMs = total > 0 ? Math.round((totalLatency / total) * 10) / 10 : 0;
    const p95LatencyMs = latencies.length > 0 ? Math.round(latencies[p95Index] * 10) / 10 : 0;
    const errorRate5xx = total > 0 ? Math.round((count5xx / total) * 10000) / 100 : 0;
    const errorRate4xx = total > 0 ? Math.round((count4xx / total) * 10000) / 100 : 0;

    const slowestEndpoints = Array.from(byEndpoint.values())
      .map((item) => ({
        endpoint: item.endpoint,
        count: item.count,
        avgMs: Math.round((item.totalMs / item.count) * 10) / 10,
        errors: item.errors
      }))
      .sort((a, b) => b.avgMs - a.avgMs)
      .slice(0, 5);

    return {
      windowMinutes: 15,
      rpm,
      totalRequests15m: total,
      avgLatencyMs,
      p95LatencyMs,
      count4xx,
      count5xx,
      errorRate4xx,
      errorRate5xx,
      slowestEndpoints
    };
  }

  /**
   * Returns recent live events (newest first).
   */
  getRecentEvents(limit = 60) {
    return this.events.slice(-limit).reverse();
  }

  /**
   * Maintenance mode helpers.
   */
  getMaintenanceState() {
    return {
      global: this.maintenance.global,
      kelurahan: Array.from(this.maintenance.kelurahan),
      message: this.maintenance.message,
      updatedAt: this.maintenance.updatedAt
    };
  }

  isMaintenanceBlocked(kelurahanName, kodeKelurahan = null) {
    if (this.maintenance.global) return true;
    if (kelurahanName && this.maintenance.kelurahan.has(String(kelurahanName).toLowerCase())) {
      return true;
    }
    if (kodeKelurahan && this.maintenance.kelurahan.has(String(kodeKelurahan).toLowerCase())) {
      return true;
    }
    return false;
  }

  setMaintenance({ scope = 'global', targetKelurahan = null, enabled = false, message = null, actor = 'superadmin' }) {
    if (message && String(message).trim()) {
      this.maintenance.message = String(message).trim();
    }
    if (scope === 'global') {
      this.maintenance.global = Boolean(enabled);
    } else if (scope === 'kelurahan' && targetKelurahan) {
      const key = String(targetKelurahan).trim().toLowerCase();
      if (enabled) this.maintenance.kelurahan.add(key);
      else this.maintenance.kelurahan.delete(key);
    }
    this.maintenance.updatedAt = new Date().toISOString();

    const state = this.getMaintenanceState();
    this.emitEvent({
      severity: enabled ? 'WARN' : 'SUCCESS',
      module: 'maintenance',
      kelurahan: scope === 'kelurahan' ? targetKelurahan : 'Global',
      actor,
      role: 'superadmin',
      action: 'MAINTENANCE_TOGGLE',
      summary: `Mode Maintenance (${scope === 'kelurahan' ? `Kel. ${targetKelurahan}` : 'Global'}) ${enabled ? 'DIAKTIFKAN' : 'DINONAKTIFKAN'}`
    });
    this.broadcast('maintenance', state);
    return state;
  }

  /**
   * SSE Client management.
   */
  addSseClient(res) {
    this.sseClients.add(res);
  }

  removeSseClient(res) {
    this.sseClients.delete(res);
  }

  broadcast(eventName, data) {
    if (this.sseClients.size === 0) return;
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of this.sseClients) {
      try {
        res.write(frame);
      } catch (_err) {
        this.sseClients.delete(res);
      }
    }
  }

  /** @private */
  _pruneSamples(now) {
    const cutoff = now - this.windowMs;
    while (this.requestSamples.length > 0 && this.requestSamples[0].ts < cutoff) {
      this.requestSamples.shift();
    }
  }
}

module.exports = new LiveOpsService();
