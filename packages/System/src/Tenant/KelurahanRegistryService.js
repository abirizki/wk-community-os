const { IdentityValidator } = require('../Authentication/IdentityValidator');

const DEFAULT_MODULES = [
  'citizen',
  'family',
  'administrativeservice',
  'letter',
  'complaint',
  'aspiration',
  'pbb',
  'posyandu',
  'health',
  'education'
];

/**
 * Multi-tenant Kelurahan registry keyed by 10-digit Kemendagri territory code
 * so two kelurahan with identical names in different regions never collide.
 * @class
 */
class KelurahanRegistryService {
  /**
   * Creates a kelurahan registry service.
   * @param {Object} [repository] - Optional storage with `items` Map.
   */
  constructor(repository) {
    this.repository = repository || { items: new Map() };
    this.items = this.repository.items || new Map();
  }

  /**
   * Registers a new kelurahan tenant keyed by its 10-digit Kemendagri code.
   * @param {Object} payload - Kelurahan registration details.
   * @returns {Object} Created tenant record.
   */
  registerKelurahan(payload) {
    const code = String(payload.kemendagriCode || '').trim();
    if (!IdentityValidator.isValidKemendagriCode(code)) {
      throw new Error(`Invalid Kemendagri code '${code}': must be 10 digits.`);
    }
    if (!payload.name || String(payload.name).trim().length === 0) {
      throw new Error('Kelurahan name is required.');
    }
    if (this.items.has(code)) {
      throw new Error(`Kelurahan with Kemendagri code '${code}' is already registered.`);
    }

    const now = new Date().toISOString();
    const record = {
      tenantId: `kel-${code}`,
      kemendagriCode: code,
      name: String(payload.name).trim(),
      district: payload.district || '',
      city: payload.city || '',
      province: payload.province || '',
      mode: payload.mode || 'PRODUCTION',
      status: 'ONBOARDING',
      enabledModules: Array.isArray(payload.enabledModules) ? [...payload.enabledModules] : [...DEFAULT_MODULES],
      profile: {
        address: (payload.profile && payload.profile.address) || '',
        letterhead: (payload.profile && payload.profile.letterhead) || '',
        phone: (payload.profile && payload.profile.phone) || '',
        email: (payload.profile && payload.profile.email) || ''
      },
      bootstrapAdminUserId: payload.bootstrapAdminUserId || null,
      onboardingSteps: {
        passwordChanged: false,
        profileCompleted: false,
        territoriesConfigured: false,
        stakeholdersProvisioned: false
      },
      onboardingProgress: 0,
      createdAt: now,
      updatedAt: now
    };

    this.items.set(code, record);
    return record;
  }

  /**
   * Retrieves a kelurahan record by 10-digit Kemendagri code.
   * @param {string} kemendagriCode - 10-digit code.
   * @returns {Object|null} Kelurahan record.
   */
  getByCode(kemendagriCode) {
    return this.items.get(String(kemendagriCode || '').trim()) || null;
  }

  /**
   * Retrieves a kelurahan record by tenantId (`kel-<10-digit>`).
   * @param {string} tenantId - Tenant identifier.
   * @returns {Object|null} Kelurahan record.
   */
  getById(tenantId) {
    for (const item of this.items.values()) {
      if (item.tenantId === tenantId) {
        return item;
      }
    }
    return null;
  }

  /**
   * Lists registered kelurahan with optional filters.
   * @param {Object} [filters={}] - Optional status, mode, city, province, or name substring.
   * @returns {Array<Object>} Matching kelurahan records.
   */
  list(filters = {}) {
    const result = [];
    for (const item of this.items.values()) {
      if (filters.status && item.status !== filters.status) continue;
      if (filters.mode && item.mode !== filters.mode) continue;
      if (filters.city && item.city !== filters.city) continue;
      if (filters.province && item.province !== filters.province) continue;
      if (filters.name && !item.name.toLowerCase().includes(String(filters.name).toLowerCase())) continue;
      result.push(item);
    }
    return result;
  }

  /**
   * Updates a kelurahan's operational profile (address, letterhead, contact).
   * @param {string} kemendagriCode - 10-digit code.
   * @param {Object} profilePatch - Profile fields.
   * @returns {Object} Updated kelurahan record.
   */
  updateProfile(kemendagriCode, profilePatch) {
    const record = this.getByCode(kemendagriCode);
    if (!record) {
      throw new Error(`Kelurahan '${kemendagriCode}' not found.`);
    }
    record.profile = Object.assign({}, record.profile, profilePatch);
    record.updatedAt = new Date().toISOString();
    this.items.set(record.kemendagriCode, record);
    return record;
  }

  /**
   * Updates enabled feature modules for a kelurahan tenant.
   * @param {string} kemendagriCode - 10-digit code.
   * @param {Array<string>} modules - Module identifiers.
   * @returns {Object} Updated kelurahan record.
   */
  setEnabledModules(kemendagriCode, modules) {
    const record = this.getByCode(kemendagriCode);
    if (!record) {
      throw new Error(`Kelurahan '${kemendagriCode}' not found.`);
    }
    record.enabledModules = Array.isArray(modules) ? [...modules] : [];
    record.updatedAt = new Date().toISOString();
    this.items.set(record.kemendagriCode, record);
    return record;
  }

  /**
   * Marks an onboarding milestone and recalculates percentage progress.
   * @param {string} kemendagriCode - 10-digit code.
   * @param {string} stepKey - Step key in `onboardingSteps`.
   * @param {boolean} [completed=true] - Completion state.
   * @returns {Object} Updated kelurahan record.
   */
  updateOnboardingStep(kemendagriCode, stepKey, completed = true) {
    const record = this.getByCode(kemendagriCode);
    if (!record) {
      throw new Error(`Kelurahan '${kemendagriCode}' not found.`);
    }
    if (!Object.prototype.hasOwnProperty.call(record.onboardingSteps, stepKey)) {
      throw new Error(`Unknown onboarding step '${stepKey}'.`);
    }
    record.onboardingSteps[stepKey] = Boolean(completed);
    const values = Object.values(record.onboardingSteps);
    const done = values.filter(Boolean).length;
    record.onboardingProgress = Math.round((done / values.length) * 100);
    record.updatedAt = new Date().toISOString();
    this.items.set(record.kemendagriCode, record);
    return record;
  }

  /**
   * Transitions a kelurahan from ONBOARDING to ACTIVE (or READY in TRIAL mode).
   * @param {string} kemendagriCode - 10-digit code.
   * @param {Object} [options={}] - Options (`force: boolean`).
   * @returns {Object} Updated kelurahan record.
   */
  activateKelurahan(kemendagriCode, options = {}) {
    const record = this.getByCode(kemendagriCode);
    if (!record) {
      throw new Error(`Kelurahan '${kemendagriCode}' not found.`);
    }
    const steps = record.onboardingSteps;
    if (!options.force && (!steps.profileCompleted || !steps.territoriesConfigured || !steps.stakeholdersProvisioned)) {
      throw new Error('Cannot activate kelurahan before profile, territories, and stakeholders are completed.');
    }
    record.status = record.mode === 'TRIAL' ? 'READY' : 'ACTIVE';
    record.activatedAt = new Date().toISOString();
    record.updatedAt = record.activatedAt;
    this.items.set(record.kemendagriCode, record);
    return record;
  }
}

module.exports = { KelurahanRegistryService, DEFAULT_MODULES };
