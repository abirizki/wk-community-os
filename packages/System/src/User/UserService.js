const { PasswordHasher } = require('../Authentication/PasswordHasher');
const { IdentityValidator } = require('../Authentication/IdentityValidator');

/**
 * Provides user lifecycle operations for the System package.
 * Supports legacy username/email/ID accounts alongside national identity
 * login via NIP (18-digit ASN), No. KK (16-digit RT/RW/Posyandu), and NIK (16-digit Citizen).
 * @class
 */
class UserService {
  /**
   * Creates a user service.
   * @param {Object} [repository] - Storage-like repository.
   * @param {Object} [passwordHasher] - Optional PasswordHasher implementation.
   */
  constructor(repository, passwordHasher = null) {
    this.repository = repository || { items: new Map() };
    this.items = this.repository.items || new Map();
    this.passwordHasher = passwordHasher || PasswordHasher;
  }

  /**
   * Creates a user record while preserving backward compatibility with legacy callers.
   * @param {Object} payload - User payload.
   * @returns {Object} Created user.
   */
  create(payload) {
    const user = {
      id: payload.id || `user-${Date.now()}`,
      username: payload.username,
      email: payload.email,
      status: payload.status || 'inactive',
      activated: Boolean(payload.activated),
      passwordPolicy: payload.passwordPolicy || 'default',
      profile: payload.profile || null,
      createdAt: new Date().toISOString()
    };

    const optionalFields = [
      'nip',
      'kkNumber',
      'nik',
      'role',
      'roles',
      'tenantId',
      'tenantCode',
      'scope',
      'accountType',
      'mustChangePassword',
      'tempPasswordExpiresAt'
    ];
    for (const field of optionalFields) {
      if (payload[field] !== undefined) {
        user[field] = payload[field];
      }
    }

    if (payload.passwordHash) {
      user.passwordHash = payload.passwordHash;
    } else if (payload.password && this.passwordHasher) {
      user.passwordHash = this.passwordHasher.hash(payload.password);
    }

    this.items.set(user.id, user);
    return user;
  }

  /**
   * Creates a user while enforcing identity format validation and uniqueness.
   * Allows multiple accounts on the same No. KK when they hold distinct roles
   * (e.g., Husband = RT_HEAD and Wife = Posyandu within one household).
   * @param {Object} payload - User payload.
   * @returns {Object} Created user.
   */
  registerUnique(payload) {
    if (payload.nip !== undefined && payload.nip !== null && payload.nip !== '') {
      if (!IdentityValidator.isValidNip(String(payload.nip))) {
        throw new Error(`Invalid NIP format '${payload.nip}': must be 18 digits.`);
      }
      if (this.findByNip(payload.nip)) {
        throw new Error(`NIP '${payload.nip}' is already registered.`);
      }
    }

    if (payload.nik !== undefined && payload.nik !== null && payload.nik !== '') {
      if (!IdentityValidator.isValidNik(String(payload.nik))) {
        throw new Error(`Invalid NIK format '${payload.nik}': must be 16 digits.`);
      }
      if (this.findByNik(payload.nik)) {
        throw new Error(`NIK '${payload.nik}' is already registered.`);
      }
    }

    if (payload.kkNumber !== undefined && payload.kkNumber !== null && payload.kkNumber !== '') {
      if (!IdentityValidator.isValidKkNumber(String(payload.kkNumber))) {
        throw new Error(`Invalid No. KK format '${payload.kkNumber}': must be 16 digits.`);
      }
      const sameKk = this.findByKkNumber(payload.kkNumber);
      const targetRole = payload.role || (Array.isArray(payload.roles) ? payload.roles[0] : null);
      const targetTenant = payload.tenantCode || payload.tenantId || null;
      const duplicateRoleInSameKk = sameKk.find((u) => {
        const uRole = u.role || (Array.isArray(u.roles) ? u.roles[0] : null);
        const uTenant = u.tenantCode || u.tenantId || null;
        return uRole === targetRole && uTenant === targetTenant;
      });
      if (duplicateRoleInSameKk) {
        throw new Error(`No. KK '${payload.kkNumber}' already has an account for role '${targetRole}'.`);
      }
    }

    if (payload.username && this.findByUsername(payload.username)) {
      throw new Error(`Username '${payload.username}' is already registered.`);
    }
    if (payload.email && this.findByEmail(payload.email)) {
      throw new Error(`Email '${payload.email}' is already registered.`);
    }

    return this.create(payload);
  }

  /**
   * Reads a user by ID.
   * @param {string} id - User ID.
   * @returns {Object|null} User record.
   */
  read(id) {
    return this.items.get(id) || null;
  }

  /**
   * Finds a user by 18-digit NIP.
   * @param {string} nip - ASN NIP.
   * @returns {Object|null} User record.
   */
  findByNip(nip) {
    if (!nip) return null;
    const normalized = String(nip).trim();
    for (const user of this.items.values()) {
      if (user.nip && String(user.nip).trim() === normalized) {
        return user;
      }
    }
    return null;
  }

  /**
   * Finds all users associated with a 16-digit No. KK.
   * @param {string} kkNumber - Kartu Keluarga number.
   * @returns {Array<Object>} Matching user records.
   */
  findByKkNumber(kkNumber) {
    if (!kkNumber) return [];
    const normalized = String(kkNumber).trim();
    const matches = [];
    for (const user of this.items.values()) {
      if (user.kkNumber && String(user.kkNumber).trim() === normalized) {
        matches.push(user);
      }
    }
    return matches;
  }

  /**
   * Finds a user by username (case-insensitive).
   * @param {string} username - Username.
   * @returns {Object|null} User record.
   */
  findByUsername(username) {
    if (!username) return null;
    const normalized = String(username).trim().toLowerCase();
    for (const user of this.items.values()) {
      if (user.username && String(user.username).trim().toLowerCase() === normalized) {
        return user;
      }
    }
    return null;
  }

  /**
   * Finds a user by email (case-insensitive).
   * @param {string} email - Email address.
   * @returns {Object|null} User record.
   */
  findByEmail(email) {
    if (!email) return null;
    const normalized = String(email).trim().toLowerCase();
    for (const user of this.items.values()) {
      if (user.email && String(user.email).trim().toLowerCase() === normalized) {
        return user;
      }
    }
    return null;
  }

  /**
   * Finds a user by 16-digit NIK.
   * @param {string} nik - NIK.
   * @returns {Object|null} User record.
   */
  findByNik(nik) {
    if (!nik) return null;
    const normalized = String(nik).trim();
    for (const user of this.items.values()) {
      if (user.nik && String(user.nik).trim() === normalized) {
        return user;
      }
    }
    return null;
  }

  /**
   * Resolves all candidate accounts matching an identifier (ID, NIP, NIK, No. KK, username, or email).
   * @param {string} identifier - Login identifier.
   * @returns {Array<Object>} Deduplicated candidate user list.
   */
  findAllByIdentifier(identifier) {
    if (!identifier) return [];
    const seen = new Set();
    const results = [];
    const pushIfNew = (user) => {
      if (user && !seen.has(user.id)) {
        seen.add(user.id);
        results.push(user);
      }
    };

    pushIfNew(this.read(identifier));
    pushIfNew(this.findByNip(identifier));
    pushIfNew(this.findByNik(identifier));
    pushIfNew(this.findByUsername(identifier));
    pushIfNew(this.findByEmail(identifier));
    for (const kkUser of this.findByKkNumber(identifier)) {
      pushIfNew(kkUser);
    }

    return results;
  }

  /**
   * Resolves a single user by ID, NIP, NIK, username, email, or No. KK.
   * @param {string} identifier - Login identifier.
   * @returns {Object|null} Matching user record.
   */
  findByIdentifier(identifier) {
    const matches = this.findAllByIdentifier(identifier);
    return matches.length > 0 ? matches[0] : null;
  }

  /**
   * Lists users matching optional filters.
   * @param {Object} [filters={}] - Filter criteria (tenantId, tenantCode, role, status, accountType).
   * @returns {Array<Object>} Matching users.
   */
  list(filters = {}) {
    const result = [];
    for (const user of this.items.values()) {
      if (filters.tenantId && user.tenantId !== filters.tenantId) continue;
      if (filters.tenantCode && user.tenantCode !== filters.tenantCode) continue;
      if (filters.status && user.status !== filters.status) continue;
      if (filters.accountType && user.accountType !== filters.accountType) continue;
      if (filters.role) {
        const roles = Array.isArray(user.roles) ? user.roles : (user.role ? [user.role] : []);
        if (!roles.includes(filters.role)) continue;
      }
      result.push(user);
    }
    return result;
  }

  /**
   * Updates a user record.
   * @param {string} id - User ID.
   * @param {Object} payload - Partial update.
   * @returns {Object|null} Updated user.
   */
  update(id, payload) {
    const current = this.items.get(id);
    if (!current) {
      return null;
    }
    const patch = Object.assign({}, payload);
    if (patch.password && this.passwordHasher) {
      patch.passwordHash = this.passwordHasher.hash(patch.password);
      delete patch.password;
    }
    const updated = Object.assign(current, patch);
    this.items.set(id, updated);
    return updated;
  }

  /**
   * Issues a one-time temporary password (human-friendly strong password by default)
   * and sets `mustChangePassword: true` with an expiry timestamp.
   * The plaintext password is returned once for delivery and never stored on the user record.
   * @param {string} id - Target user ID.
   * @param {Object} [options={}] - Options (prefix, password, expiresInDays, mustChangePassword).
   * @returns {Object|null} `{ user, temporaryPassword, expiresAt }` or null if user not found.
   */
  issueTemporaryPassword(id, options = {}) {
    const current = this.items.get(id);
    if (!current) {
      return null;
    }
    const temporaryPassword = options.password || this.passwordHasher.generateTemporaryPassword(options.prefix || 'BW');
    const mustChangePassword = options.mustChangePassword !== undefined ? Boolean(options.mustChangePassword) : true;
    const expiresInDays = typeof options.expiresInDays === 'number' ? options.expiresInDays : 7;
    const expiresAt = mustChangePassword && expiresInDays > 0
      ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

    const user = this.update(id, {
      passwordHash: this.passwordHasher.hash(temporaryPassword),
      mustChangePassword,
      tempPasswordExpiresAt: expiresAt,
      passwordUpdatedAt: new Date().toISOString()
    });

    return { user, temporaryPassword, expiresAt };
  }

  /**
   * Completes a user's password change (e.g., on first login), clearing temporary flags.
   * @param {string} id - User ID.
   * @param {string} newPassword - New plaintext password.
   * @returns {Object|null} Updated user.
   */
  completePasswordChange(id, newPassword) {
    return this.update(id, {
      passwordHash: this.passwordHasher.hash(newPassword),
      mustChangePassword: false,
      tempPasswordExpiresAt: null,
      passwordUpdatedAt: new Date().toISOString()
    });
  }

  /**
   * Sets a user's password hash.
   * @param {string} id - User ID.
   * @param {string} newPassword - New plaintext password.
   * @param {boolean} [mustChangePassword=false] - Force change on next login.
   * @returns {Object|null} Updated user.
   */
  setPassword(id, newPassword, mustChangePassword = false) {
    return this.update(id, {
      passwordHash: this.passwordHasher.hash(newPassword),
      mustChangePassword: Boolean(mustChangePassword),
      tempPasswordExpiresAt: null,
      passwordUpdatedAt: new Date().toISOString()
    });
  }

  /**
   * Deletes a user record.
   * @param {string} id - User ID.
   * @returns {boolean} True when deleted.
   */
  delete(id) {
    return this.items.delete(id);
  }

  /**
   * Activates a user.
   * @param {string} id - User ID.
   * @returns {Object|null} Updated user.
   */
  activate(id) {
    const current = this.items.get(id);
    if (!current) {
      return null;
    }
    current.status = 'active';
    current.activated = true;
    this.items.set(id, current);
    return current;
  }

  /**
   * Sets a user status.
   * @param {string} id - User ID.
   * @param {string} status - User status.
   * @returns {Object|null} Updated user.
   */
  setStatus(id, status) {
    const current = this.items.get(id);
    if (!current) {
      return null;
    }
    current.status = status;
    this.items.set(id, current);
    return current;
  }
}

module.exports = { UserService };
