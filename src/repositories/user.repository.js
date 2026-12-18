/**
 * src/repositories/user.repository.js
 * Data Access Layer for Users, Multi-Tier Scoping, & KK-Centric Queries.
 * Bumi Warga - Jabar Pintar Digital
 */

const pool = require('../db/pool');

class UserRepository {
  constructor() {
    this._userColumnsCache = null;
  }

  /**
   * Detect available columns on `users` table (cached per process)
   * Ensures 100% backward compatibility across older and migrated schemas.
   */
  async getUserColumns() {
    if (this._userColumnsCache) return this._userColumnsCache;
    try {
      const [cols] = await pool.query('SHOW COLUMNS FROM users');
      this._userColumnsCache = new Set(cols.map(c => c.Field));
    } catch (_err) {
      this._userColumnsCache = new Set([
        'id', 'username', 'password_hash', 'nama', 'role', 'rt', 'rw',
        'status', 'created_at', 'nama_posyandu', 'jabatan', 'nomor_sk', 'created_by_user_id'
      ]);
    }
    return this._userColumnsCache;
  }

  /**
   * Find a user by username
   * @param {string} username 
   * @returns {Promise<Object|null>}
   */
  async findByUsername(username) {
    try {
      const cols = await this.getUserColumns();
      const extraTenant = (cols.has('kode_kecamatan') && cols.has('kode_kelurahan'))
        ? ', kode_kecamatan, kode_kelurahan'
        : '';
      const extraPwd = cols.has('must_change_password') ? ', must_change_password' : '';
      const [rows] = await pool.execute(
        `SELECT id, username, password_hash, nama, role, rt, rw, status, created_at, nama_posyandu, jabatan, nomor_sk${extraTenant}${extraPwd} FROM users WHERE username = ?`,
        [username]
      );
      return rows.length > 0 ? rows[0] : null;
    } catch (err) {
      // Graceful fallback if extra columns do not exist in older table schema
      try {
        const [rows] = await pool.execute(
          'SELECT id, username, password_hash, nama, role, status, created_at FROM users WHERE username = ?',
          [username]
        );
        if (rows.length > 0) {
          return { ...rows[0], rt: null, rw: null, nama_posyandu: null, jabatan: null, nomor_sk: null };
        }
      } catch (innerErr) {
        console.error('[userRepository.findByUsername] Error:', innerErr.message);
      }
      return null;
    }
  }

  /**
   * Find a user by ID
   * @param {number} id 
   * @returns {Promise<Object|null>}
   */
  async findById(id) {
    try {
      const cols = await this.getUserColumns();
      const extraTenant = (cols.has('kode_kecamatan') && cols.has('kode_kelurahan'))
        ? ', kode_kecamatan, kode_kelurahan'
        : '';
      const [rows] = await pool.execute(
        `SELECT id, username, nama, role, rt, rw, status, created_at, nama_posyandu, jabatan, nomor_sk${extraTenant} FROM users WHERE id = ?`,
        [id]
      );
      return rows.length > 0 ? rows[0] : null;
    } catch (err) {
      try {
        const [rows] = await pool.execute(
          'SELECT id, username, nama, role, status, created_at FROM users WHERE id = ?',
          [id]
        );
        if (rows.length > 0) {
          return { ...rows[0], rt: null, rw: null, nama_posyandu: null, jabatan: null, nomor_sk: null };
        }
      } catch (innerErr) {
        console.error('[userRepository.findById] Error:', innerErr.message);
      }
      return null;
    }
  }

  /**
   * Find all family members registered under a specific No KK
   * @param {string} no_kk 
   * @returns {Promise<Array>}
   */
  async findFamilyMembersByNoKK(no_kk) {
    if (!no_kk) return [];
    try {
      const [rows] = await pool.execute(
        `SELECT id, nik, no_kk, nama, jenis_kelamin, tempat_lahir, tanggal_lahir, 
                agama, status_perkawinan, 
                COALESCE(status_hubungan_keluarga, hubungan_keluarga, 'Anggota') AS status_hubungan_keluarga, 
                pekerjaan, pendidikan_terakhir, golongan_darah, rt, rw, status_kependudukan, no_telepon
         FROM warga 
         WHERE no_kk = ? AND (status_kependudukan != 'Meninggal' OR status_kependudukan IS NULL)
         ORDER BY 
           CASE status_hubungan_keluarga 
             WHEN 'Kepala Keluarga' THEN 1 
             WHEN 'Suami' THEN 2 
             WHEN 'Istri' THEN 3 
             WHEN 'Anak' THEN 4 
             ELSE 5 
           END, 
           tanggal_lahir ASC`,
        [no_kk]
      );
      return rows;
    } catch (err) {
      try {
        const [fallbackRows] = await pool.execute(
          'SELECT * FROM warga WHERE no_kk = ? ORDER BY id ASC',
          [no_kk]
        );
        return fallbackRows.map(r => ({
          ...r,
          status_hubungan_keluarga: r.status_hubungan_keluarga || r.hubungan_keluarga || 'Anggota'
        }));
      } catch (innerErr) {
        console.warn('[userRepository.findFamilyMembersByNoKK] Error:', innerErr.message);
        return [];
      }
    }
  }

  /**
   * Check if a No KK exists in kartu_keluarga
   * @param {string} no_kk 
   * @returns {Promise<Object|null>}
   */
  async findKartuKeluarga(no_kk) {
    const [rows] = await pool.execute(
      'SELECT id, no_kk, kepala_keluarga, alamat, rt, rw, kelurahan, kecamatan, kota FROM kartu_keluarga WHERE no_kk = ?',
      [no_kk]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Create a new user account with hierarchy & scope
   * @param {Object} data 
   * @returns {Promise<Object>}
   */
  async createUser(data) {
    const cols = await this.getUserColumns();
    const {
      username,
      password_hash,
      nama,
      role = 'warga',
      rt = null,
      rw = null,
      nama_posyandu = null,
      jabatan = null,
      nomor_sk = null,
      created_by_user_id = null,
      status = 'active',
      kode_kecamatan = null,
      kode_kelurahan = null,
      must_change_password = undefined
    } = data;

    const insertCols = ['username', 'password_hash', 'nama', 'role', 'rt', 'rw', 'nama_posyandu', 'jabatan', 'nomor_sk', 'created_by_user_id', 'status'];
    const insertVals = [username, password_hash, nama, role, rt, rw, nama_posyandu, jabatan, nomor_sk, created_by_user_id, status];

    if (cols.has('kode_kecamatan') && kode_kecamatan) {
      insertCols.push('kode_kecamatan');
      insertVals.push(String(kode_kecamatan).trim());
    }
    if (cols.has('kode_kelurahan') && kode_kelurahan) {
      insertCols.push('kode_kelurahan');
      insertVals.push(String(kode_kelurahan).trim());
    }
    if (cols.has('must_change_password') && must_change_password !== undefined) {
      insertCols.push('must_change_password');
      insertVals.push(must_change_password ? 1 : 0);
    }

    const placeholders = insertCols.map(() => '?').join(', ');
    const [result] = await pool.execute(
      `INSERT INTO users (${insertCols.join(', ')}) VALUES (${placeholders})`,
      insertVals
    );

    return {
      id: result.insertId,
      username,
      nama,
      role,
      rt,
      rw,
      nama_posyandu,
      jabatan,
      nomor_sk,
      kode_kecamatan: kode_kecamatan || null,
      kode_kelurahan: kode_kelurahan || null,
      status
    };
  }

  /**
   * List users based on caller's hierarchical scope
   * @param {Object} currentUser 
   * @param {Object} filters
   * @returns {Promise<Array>}
   */
  async findUsersByScope(currentUser, filters = {}) {
    const cols = await this.getUserColumns();
    const hasTenant = cols.has('kode_kelurahan') && cols.has('kode_kecamatan');
    const { role: userRole, rt: userRT, rw: userRW } = currentUser;
    const normalizedRole = userRole === 'admin' ? 'admin_kelurahan' : userRole;

    const tenantSelect = hasTenant
      ? ', u.kode_kecamatan, u.kode_kelurahan, wk.nama_kelurahan, wkec.nama_kecamatan'
      : '';
    const tenantJoin = hasTenant
      ? `
      LEFT JOIN wilayah_kelurahan wk ON u.kode_kelurahan = wk.kode_kelurahan
      LEFT JOIN wilayah_kecamatan wkec ON u.kode_kecamatan = wkec.kode_kecamatan`
      : '';

    let query = `
      SELECT u.id, u.username, u.nama, u.role, u.rt, u.rw, u.nama_posyandu, u.jabatan, u.nomor_sk, u.status, u.created_at,
             creator.nama AS created_by_name${tenantSelect}
      FROM users u
      LEFT JOIN users creator ON u.created_by_user_id = creator.id${tenantJoin}
      WHERE 1=1
    `;
    const params = [];

    // Scope rules
    if (normalizedRole === 'superadmin' || normalizedRole === 'walikota') {
      // Sees all users
    } else if (normalizedRole === 'camat') {
      query += ` AND u.role NOT IN ('superadmin', 'walikota')`;
      if (hasTenant && currentUser.kode_kecamatan) {
        query += ` AND u.kode_kecamatan = ?`;
        params.push(currentUser.kode_kecamatan);
      }
    } else if (normalizedRole === 'admin_kelurahan' || normalizedRole === 'lurah') {
      query += ` AND u.role NOT IN ('superadmin', 'walikota', 'camat')`;
      if (hasTenant && currentUser.kode_kelurahan) {
        query += ` AND u.kode_kelurahan = ?`;
        params.push(currentUser.kode_kelurahan);
      }
    } else if (normalizedRole === 'ketua_rw' || normalizedRole === 'admin_rw') {
      query += ` AND u.rw = ? AND u.role NOT IN ('superadmin', 'walikota', 'camat', 'lurah', 'admin_kelurahan')`;
      params.push(userRW);
    } else if (normalizedRole === 'ketua_rt') {
      query += ` AND u.rt = ? AND u.rw = ? AND u.role = 'warga'`;
      params.push(userRT, userRW);
    } else {
      return [];
    }

    // Optional query filters
    if (hasTenant && filters.kode_kecamatan && filters.kode_kecamatan !== 'ALL') {
      query += ` AND u.kode_kecamatan = ?`;
      params.push(filters.kode_kecamatan);
    }
    if (hasTenant && filters.kode_kelurahan && filters.kode_kelurahan !== 'ALL') {
      query += ` AND u.kode_kelurahan = ?`;
      params.push(filters.kode_kelurahan);
    }
    if (filters.role) {
      query += ` AND u.role = ?`;
      params.push(filters.role);
    }
    if (filters.rt) {
      query += ` AND u.rt = ?`;
      params.push(filters.rt);
    }
    if (filters.rw) {
      query += ` AND u.rw = ?`;
      params.push(filters.rw);
    }
    if (filters.status) {
      query += ` AND u.status = ?`;
      params.push(filters.status);
    }
    if (filters.search) {
      query += ` AND (u.nama LIKE ? OR u.username LIKE ? OR u.jabatan LIKE ?)`;
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }

    query += ` ORDER BY u.created_at DESC`;

    try {
      const [rows] = await pool.execute(query, params);
      return rows;
    } catch (_joinErr) {
      // Fallback if wilayah tables are not yet seeded in local DB
      let fallbackSql = `
        SELECT u.id, u.username, u.nama, u.role, u.rt, u.rw, u.nama_posyandu, u.jabatan, u.nomor_sk, u.status, u.created_at,
               creator.nama AS created_by_name${hasTenant ? ', u.kode_kecamatan, u.kode_kelurahan' : ''}
        FROM users u
        LEFT JOIN users creator ON u.created_by_user_id = creator.id
        WHERE 1=1
      `;
      const idxWhere = query.indexOf('WHERE 1=1');
      if (idxWhere !== -1) {
        fallbackSql = fallbackSql.replace('WHERE 1=1', query.slice(idxWhere));
      }
      const [rows] = await pool.execute(fallbackSql, params);
      return rows;
    }
  }

  /**
   * Update full profile details of a user
   * @param {number} id 
   * @param {Object} data 
   */
  async updateUser(id, data) {
    const cols = await this.getUserColumns();
    const fields = [];
    const params = [];

    const allowedCols = [
      'username', 'nama', 'role', 'rt', 'rw', 'nama_posyandu', 'jabatan', 'nomor_sk', 'status', 'password_hash',
      'kode_kecamatan', 'kode_kelurahan', 'must_change_password'
    ];
    for (const col of allowedCols) {
      if (data[col] !== undefined && cols.has(col)) {
        fields.push(`${col} = ?`);
        params.push(data[col]);
      }
    }

    if (fields.length === 0) return true;

    params.push(id);
    await pool.execute(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
    return true;
  }

  /**
   * Delete a user account and safely decouple from warga table
   * @param {number} id 
   */
  async deleteUser(id) {
    try {
      await pool.execute('UPDATE warga SET user_id = NULL WHERE user_id = ?', [id]);
    } catch (e) {}

    const [result] = await pool.execute('DELETE FROM users WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  /**
   * Update status of a user
   * @param {number} id 
   * @param {string} status 
   */
  async updateStatus(id, status) {
    await pool.execute('UPDATE users SET status = ? WHERE id = ?', [status, id]);
    return true;
  }

  /**
   * Update password hash of a user
   * @param {number} id 
   * @param {string} password_hash 
   */
  async updatePassword(id, password_hash) {
    await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash, id]);
    return true;
  }
}

module.exports = new UserRepository();
