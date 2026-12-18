/**
 * src/services/audit_trail.service.js
 * Persistent MySQL Audit Trail Service (UU PDP No. 27/2022 & SPBE Compliance)
 *
 * - Automatically creates `audit_logs` table on first write (idempotent, zero manual DDL needed).
 * - Automatically masks 16-digit NIK/No. KK in summary text.
 * - Maintains an in-memory ring buffer fallback if MySQL is temporarily offline.
 */

const pool = require('../db/pool');

class AuditTrailService {
  constructor() {
    this._tableReady = false;
    this._memoryBuffer = [];
    this._maxMemory = 300;
  }

  maskSensitiveNumbers(text) {
    if (!text) return '';
    return String(text).replace(/\b(\d{6})\d{6}(\d{4})\b/g, '$1******$2');
  }

  async ensureTable() {
    if (this._tableReady) return true;
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`audit_logs\` (
          \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          \`actor_id\` INT NULL,
          \`actor_username\` VARCHAR(100) NOT NULL,
          \`actor_role\` VARCHAR(50) NOT NULL,
          \`kode_kelurahan\` VARCHAR(20) NULL,
          \`module\` VARCHAR(60) NOT NULL,
          \`action\` VARCHAR(80) NOT NULL,
          \`target_id\` VARCHAR(100) NULL,
          \`summary\` VARCHAR(500) NOT NULL,
          \`metadata\` JSON NULL,
          \`ip_address\` VARCHAR(64) NULL,
          \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX \`idx_audit_kelurahan\` (\`kode_kelurahan\`),
          INDEX \`idx_audit_module_action\` (\`module\`, \`action\`),
          INDEX \`idx_audit_created\` (\`created_at\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
      this._tableReady = true;
      return true;
    } catch (_err) {
      return false;
    }
  }

  async record({
    actor = null,
    action,
    module = 'system',
    targetId = null,
    kodeKelurahan = null,
    summary = '',
    metadata = null,
    ipAddress = null
  }) {
    const entry = {
      actor_id: actor?.id || null,
      actor_username: String(actor?.username || 'system').slice(0, 100),
      actor_role: String(actor?.role || 'system').slice(0, 50),
      kode_kelurahan: kodeKelurahan || actor?.active_tenant?.kode_kelurahan || actor?.kode_kelurahan || null,
      module: String(module).slice(0, 60),
      action: String(action).slice(0, 80),
      target_id: targetId != null ? String(targetId).slice(0, 100) : null,
      summary: this.maskSensitiveNumbers(summary).slice(0, 500),
      metadata: metadata ? JSON.stringify(metadata) : null,
      ip_address: ipAddress ? String(ipAddress).slice(0, 64) : null,
      created_at: new Date().toISOString()
    };

    this._memoryBuffer.unshift(entry);
    if (this._memoryBuffer.length > this._maxMemory) this._memoryBuffer.pop();

    try {
      const ready = await this.ensureTable();
      if (!ready) return entry;
      await pool.execute(
        `INSERT INTO audit_logs
          (actor_id, actor_username, actor_role, kode_kelurahan, module, action, target_id, summary, metadata, ip_address)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entry.actor_id,
          entry.actor_username,
          entry.actor_role,
          entry.kode_kelurahan,
          entry.module,
          entry.action,
          entry.target_id,
          entry.summary,
          entry.metadata,
          entry.ip_address
        ]
      );
    } catch (_err) {
      // Never block main business transaction if audit DB write fails
    }

    return entry;
  }

  async list({ kodeKelurahan = null, module = null, action = null, limit = 50, offset = 0 } = {}) {
    const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const safeOffset = Math.max(0, parseInt(offset, 10) || 0);

    try {
      const ready = await this.ensureTable();
      if (ready) {
        let sql = 'SELECT id, actor_id, actor_username, actor_role, kode_kelurahan, module, action, target_id, summary, ip_address, created_at FROM audit_logs WHERE 1=1';
        const params = [];
        if (kodeKelurahan && kodeKelurahan !== 'ALL') {
          sql += ' AND kode_kelurahan = ?';
          params.push(kodeKelurahan);
        }
        if (module) {
          sql += ' AND module = ?';
          params.push(module);
        }
        if (action) {
          sql += ' AND action = ?';
          params.push(action);
        }
        sql += ` ORDER BY id DESC LIMIT ${safeLimit} OFFSET ${safeOffset}`;
        const [rows] = await pool.execute(sql, params);
        return rows || [];
      }
    } catch (_err) {
      // Fall through to memory buffer
    }

    return this._memoryBuffer
      .filter(e => (!kodeKelurahan || kodeKelurahan === 'ALL' || e.kode_kelurahan === kodeKelurahan))
      .filter(e => (!module || e.module === module))
      .filter(e => (!action || e.action === action))
      .slice(safeOffset, safeOffset + safeLimit);
  }
}

module.exports = new AuditTrailService();
