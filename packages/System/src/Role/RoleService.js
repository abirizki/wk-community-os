/**
 * Provides minimal role-based access control for the System package,
 * with optional role aliases for canonical SuperAdmin unification.
 * @class
 */
class RoleService {
  /**
   * Creates a role service.
   */
  constructor() {
    this.roles = new Map();
    this.aliases = new Map();
  }

  /**
   * Registers a role with its permitted actions.
   * @param {string} roleName - Role name.
   * @param {Array<string>} permissions - Permissions list.
   */
  register(roleName, permissions) {
    this.roles.set(roleName, new Set(permissions || []));
  }

  /**
   * Maps an alias role name to a canonical role name so both resolve
   * the same permissions without altering existing role registrations.
   * @param {string} aliasRole - Legacy or alias role name.
   * @param {string} canonicalRole - Target canonical role name.
   */
  registerAlias(aliasRole, canonicalRole) {
    this.aliases.set(aliasRole, canonicalRole);
  }

  /**
   * Unifies the standard SuperAdmin role variants (`SUPER_ADMIN`, `SystemAdministrator`,
   * `ADMINISTRATOR`) under a single canonical role (defaults to `SUPER_ADMIN`).
   * Permissions already registered for any variant are merged into the canonical role,
   * and the remaining variants are registered as aliases that resolve to it.
   * @param {string} [canonicalRole='SUPER_ADMIN'] - Canonical role name.
   * @returns {Set<string>} Unified permission set assigned to the canonical role.
   */
  registerSuperAdminAliases(canonicalRole = 'SUPER_ADMIN') {
    const superAdminRoles = ['SUPER_ADMIN', 'SystemAdministrator', 'ADMINISTRATOR'];
    const unified = new Set(this.roles.get(canonicalRole) || []);
    for (const roleName of superAdminRoles) {
      if (roleName === canonicalRole) {
        continue;
      }
      const permissions = this.roles.get(roleName);
      if (permissions) {
        permissions.forEach((permission) => unified.add(permission));
      }
      this.registerAlias(roleName, canonicalRole);
    }
    if (unified.size > 0) {
      this.roles.set(canonicalRole, unified);
    }
    return unified;
  }

  /**
   * Resolves a role name through registered aliases if no direct permissions exist.
   * @param {string} roleName - Role name.
   * @returns {string} Resolved role name.
   */
  resolveRole(roleName) {
    if (this.roles.has(roleName)) {
      return roleName;
    }
    return this.aliases.get(roleName) || roleName;
  }

  /**
   * Checks whether a role (or its canonical alias) has a permission.
   * @param {string} roleName - Role name.
   * @param {string} permissionName - Permission name.
   * @returns {boolean} True when granted.
   */
  hasPermission(roleName, permissionName) {
    const direct = this.roles.get(roleName);
    if (direct && direct.has(permissionName)) {
      return true;
    }
    const aliased = this.aliases.get(roleName);
    if (aliased) {
      const target = this.roles.get(aliased);
      return Boolean(target && target.has(permissionName));
    }
    return false;
  }

  /**
   * Returns the full role map.
   * @returns {Map} Role definitions.
   */
  getRoles() {
    return this.roles;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { RoleService };
}
