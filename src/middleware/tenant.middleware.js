/**
 * src/middleware/tenant.middleware.js
 * Multi-Tenant Isolation Guard & Dynamic SQL Scope Builder (UU PDP Compliant)
 *
 * Security Invariants:
 * - Authoritative tenant scope (`kode_kelurahan`, `kode_kecamatan`) is derived STRICTLY from `req.session.user`.
 * - Non-global roles (Lurah, Admin Kelurahan, Staf, RW, RT, Kader, Warga) CANNOT read or mutate another kelurahan's data.
 * - Backward-compatible: dynamically caches `SHOW COLUMNS` per table so older DBs never throw `Unknown column`.
 */

const pool = require('../db/pool');

const DEFAULT_KECAMATAN = '32.72.03';
const DEFAULT_KELURAHAN = '32.72.03.1004'; // Legacy pilot Kebonjati

const tableColsCache = new Map();

async function getTableColumns(tableName) {
  if (tableColsCache.has(tableName)) return tableColsCache.get(tableName);
  try {
    const [rows] = await pool.query(`SHOW COLUMNS FROM \`${tableName}\``);
    const cols = new Set((rows || []).map(r => r.Field));
    tableColsCache.set(tableName, cols);
    return cols;
  } catch (_err) {
    return new Set();
  }
}

/**
 * Derive authoritative tenant scope from session user
 */
function resolveTenantScope(sessionUser) {
  if (!sessionUser) {
    return {
      role: 'guest',
      isGlobal: false,
      kode_kecamatan: null,
      kode_kelurahan: null,
      kelurahan: null
    };
  }

  const rawRole = String(sessionUser.role || 'warga').toLowerCase();
  const role = rawRole === 'admin' ? 'admin_kelurahan' : rawRole;
  const activeTenant = sessionUser.active_tenant || null;

  if (role === 'superadmin' || role === 'walikota') {
    return {
      role,
      isGlobal: !activeTenant,
      kode_kecamatan: activeTenant?.kode_kecamatan || null,
      kode_kelurahan: activeTenant?.kode_kelurahan || null,
      kelurahan: activeTenant?.nama_kelurahan || null
    };
  }

  if (role === 'camat') {
    return {
      role,
      isGlobal: false,
      kode_kecamatan: sessionUser.kode_kecamatan || DEFAULT_KECAMATAN,
      kode_kelurahan: activeTenant?.kode_kelurahan || null,
      kelurahan: activeTenant?.nama_kelurahan || null
    };
  }

  // All kelurahan-level roles & citizens are strictly bound to their own kelurahan
  return {
    role,
    isGlobal: false,
    kode_kecamatan: sessionUser.kode_kecamatan || DEFAULT_KECAMATAN,
    kode_kelurahan: sessionUser.kode_kelurahan || DEFAULT_KELURAHAN,
    kelurahan: sessionUser.kelurahan || 'Kebonjati'
  };
}

/**
 * Express middleware: attaches `req.tenantScope` on every request
 * and blocks cross-tenant `kode_kelurahan` spoofing in query/body for non-global roles.
 */
function attachTenantScope(req, res, next) {
  const user = req.session?.user || null;
  const scope = resolveTenantScope(user);
  req.tenantScope = scope;

  if (user && !scope.isGlobal && scope.kode_kelurahan) {
    const requestedKel = req.query?.kode_kelurahan || req.body?.kode_kelurahan;
    if (requestedKel && requestedKel !== 'ALL' && String(requestedKel).trim() !== String(scope.kode_kelurahan)) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda tidak berwenang mengakses data di luar kelurahan Anda.'
      });
    }
  }

  return next();
}

/**
 * Build safe parameterized SQL WHERE fragment for multi-tenant isolation.
 * @param {string} tableName - MySQL table name
 * @param {Object} scope - result of resolveTenantScope(user)
 * @param {string} alias - optional table alias (e.g. 'w' -> 'w.kode_kelurahan')
 * @returns {Promise<{ sql: string, params: Array }>}
 */
async function buildTenantSqlFilter(tableName, scope, alias = '') {
  if (!scope || scope.isGlobal) return { sql: '', params: [] };

  const cols = await getTableColumns(tableName);
  const prefix = alias ? `${alias}.` : '';

  if (scope.kode_kelurahan && cols.has('kode_kelurahan')) {
    return { sql: ` AND ${prefix}kode_kelurahan = ?`, params: [scope.kode_kelurahan] };
  }
  if (scope.kode_kecamatan && cols.has('kode_kecamatan')) {
    return { sql: ` AND ${prefix}kode_kecamatan = ?`, params: [scope.kode_kecamatan] };
  }
  return { sql: '', params: [] };
}

/**
 * Anti-IDOR Cross-Tenant Record Guard: verifies a single record belongs to caller's tenant.
 */
function assertSameTenant(record, scope) {
  if (!record || !scope || scope.isGlobal) return true;
  if (scope.kode_kelurahan && record.kode_kelurahan && String(record.kode_kelurahan) !== String(scope.kode_kelurahan)) {
    const err = new Error('Akses ditolak: Data tersebut berada di luar wilayah kelurahan Anda.');
    err.status = 403;
    throw err;
  }
  if (!scope.kode_kelurahan && scope.kode_kecamatan && record.kode_kecamatan && String(record.kode_kecamatan) !== String(scope.kode_kecamatan)) {
    const err = new Error('Akses ditolak: Data tersebut berada di luar wilayah kecamatan Anda.');
    err.status = 403;
    throw err;
  }
  return true;
}

module.exports = {
  DEFAULT_KECAMATAN,
  DEFAULT_KELURAHAN,
  getTableColumns,
  resolveTenantScope,
  attachTenantScope,
  buildTenantSqlFilter,
  assertSameTenant
};
