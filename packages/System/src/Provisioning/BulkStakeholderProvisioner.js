const { IdentityValidator } = require('../Authentication/IdentityValidator');

const COMMUNITY_KK_ROLES = new Set(['RT_HEAD', 'RT', 'RT_STAFF', 'RW_HEAD', 'RW', 'Posyandu']);
const SUPPORTED_ROLES = new Set([
  'LURAH',
  'SEKLUR',
  'KELURAHAN',
  'KELURAHAN_STAFF',
  'KELURAHAN_ADMIN',
  'OPERATOR',
  'RW_HEAD',
  'RW',
  'RT_HEAD',
  'RT',
  'RT_STAFF',
  'Posyandu',
  'HealthOfficer',
  'ReferringProvider',
  'ReceivingProvider',
  'OFFICER',
  'Verifier',
  'Validator',
  'EDUCATOR'
]);

/**
 * Bulk-provisions stakeholder accounts for a kelurahan using standardized
 * national identity keys (NIP for officials/ASN, No. KK for RT/RW/Posyandu),
 * with dry-run validation and dual password modes (PRODUCTION vs TRIAL/DEMO).
 * @class
 */
class BulkStakeholderProvisioner {
  /**
   * Creates a bulk stakeholder provisioner.
   * @param {Object} userService - System UserService instance.
   * @param {Object} [profileService=null] - Optional ProfileService instance.
   * @param {Object} [operatorService=null] - Optional OperatorService instance.
   */
  constructor(userService, profileService = null, operatorService = null) {
    this.userService = userService;
    this.profileService = profileService;
    this.operatorService = operatorService;
    this._seq = 0;
  }

  /**
   * Validates a batch of stakeholder rows without persisting any changes.
   * @param {string} kemendagriCode - 10-digit Kemendagri code of the target kelurahan.
   * @param {Array<Object>} rows - Input stakeholder rows.
   * @returns {Object} Dry-run validation summary `{ validCount, errorCount, validRows, errors }`.
   */
  dryRun(kemendagriCode, rows = []) {
    const code = String(kemendagriCode || '').trim();
    if (!IdentityValidator.isValidKemendagriCode(code)) {
      throw new Error(`Invalid Kemendagri code '${code}': must be 10 digits.`);
    }

    const validRows = [];
    const errors = [];
    const batchNips = new Set();
    const batchNiks = new Set();
    const batchEmails = new Set();
    const batchKkRoles = new Set();

    rows.forEach((row, index) => {
      const rowNum = index + 1;
      const rowErrors = [];
      const role = row && row.role ? String(row.role).trim() : '';
      const nip = row && row.nip ? String(row.nip).trim() : '';
      const kkNumber = row && row.kkNumber ? String(row.kkNumber).trim() : '';
      const nik = row && row.nik ? String(row.nik).trim() : '';
      const email = row && row.email ? String(row.email).trim().toLowerCase() : '';

      if (!role || !SUPPORTED_ROLES.has(role)) {
        rowErrors.push(`Unsupported or missing role '${role}'.`);
      }

      const isCommunityRole = COMMUNITY_KK_ROLES.has(role);
      if (isCommunityRole) {
        if (!kkNumber) {
          rowErrors.push(`Role '${role}' requires a 16-digit No. KK.`);
        } else if (!IdentityValidator.isValidKkNumber(kkNumber)) {
          rowErrors.push(`Invalid No. KK '${kkNumber}': must be 16 digits.`);
        } else {
          const kkRoleKey = `${code}:${kkNumber}:${role}`;
          const existingSame = this.userService.findByKkNumber(kkNumber).some((u) => {
            const uRole = u.role || (Array.isArray(u.roles) ? u.roles[0] : null);
            const uCode = u.tenantCode || null;
            return uRole === role && uCode === code;
          });
          if (existingSame || batchKkRoles.has(kkRoleKey)) {
            rowErrors.push(`Duplicate No. KK '${kkNumber}' for role '${role}' in kelurahan '${code}'.`);
          }
        }
        if (nik && !IdentityValidator.isValidNik(nik)) {
          rowErrors.push(`Invalid optional NIK '${nik}': must be 16 digits.`);
        }
      } else {
        // Officials/ASN: require NIP (18 digits) or NIK (16 digits for non-ASN/operator)
        if (!nip && !nik) {
          rowErrors.push(`Role '${role}' requires an 18-digit NIP (or 16-digit NIK for non-ASN).`);
        }
        if (nip) {
          if (!IdentityValidator.isValidNip(nip)) {
            rowErrors.push(`Invalid NIP '${nip}': must be 18 digits.`);
          } else if (this.userService.findByNip(nip) || batchNips.has(nip)) {
            rowErrors.push(`Duplicate NIP '${nip}'.`);
          }
        }
        if (nik) {
          if (!IdentityValidator.isValidNik(nik)) {
            rowErrors.push(`Invalid NIK '${nik}': must be 16 digits.`);
          } else if (this.userService.findByNik(nik) || batchNiks.has(nik)) {
            rowErrors.push(`Duplicate NIK '${nik}'.`);
          }
        }
      }

      if (nik && isCommunityRole && IdentityValidator.isValidNik(nik)) {
        if (this.userService.findByNik(nik) || batchNiks.has(nik)) {
          rowErrors.push(`Duplicate NIK '${nik}'.`);
        }
      }

      if (email && (this.userService.findByEmail(email) || batchEmails.has(email))) {
        rowErrors.push(`Duplicate email '${email}'.`);
      }

      if (rowErrors.length > 0) {
        errors.push({ row: rowNum, role, nip: nip || null, kkNumber: kkNumber || null, reasons: rowErrors });
      } else {
        if (nip) batchNips.add(nip);
        if (nik) batchNiks.add(nik);
        if (email) batchEmails.add(email);
        if (isCommunityRole && kkNumber) batchKkRoles.add(`${code}:${kkNumber}:${role}`);
        validRows.push({
          row: rowNum,
          role,
          roles: Array.isArray(row.roles) && row.roles.length > 0 ? [...row.roles] : [role],
          nip: nip || null,
          kkNumber: kkNumber || null,
          nik: nik || null,
          email: email || null,
          phone: row.phone ? String(row.phone).trim() : null,
          scope: Object.assign({ kelurahanId: `kel-${code}`, tenantCode: code }, row.scope || {})
        });
      }
    });

    return {
      kemendagriCode: code,
      validCount: validRows.length,
      errorCount: errors.length,
      validRows,
      errors
    };
  }

  /**
   * Provisions validated stakeholder accounts and returns a one-time handover credential list.
   * @param {string} kemendagriCode - 10-digit Kemendagri code.
   * @param {Array<Object>} rows - Input stakeholder rows.
   * @param {Object} [options={}] - Options (mode: 'PRODUCTION'|'TRIAL', uniformPassword, prefix, expiresInDays, skipInvalid).
   * @returns {Object} Provisioning result with one-time handover credentials.
   */
  provision(kemendagriCode, rows = [], options = {}) {
    const preview = this.dryRun(kemendagriCode, rows);
    if (preview.errorCount > 0 && !options.skipInvalid) {
      const err = new Error(`Dry-run validation failed with ${preview.errorCount} error(s).`);
      err.validation = preview;
      throw err;
    }

    const code = preview.kemendagriCode;
    const tenantId = `kel-${code}`;
    const mode = options.mode || 'PRODUCTION';
    const useUniformPassword = (mode === 'TRIAL' || mode === 'DEMO') && Boolean(options.uniformPassword);
    const prefix = options.prefix || 'BW';
    const expiresInDays = typeof options.expiresInDays === 'number' ? options.expiresInDays : 7;

    const credentials = [];

    for (const item of preview.validRows) {
      const userId = `usr-${code}-${String(++this._seq).padStart(3, '0')}`;
      const loginIdentifier = item.nip || item.kkNumber || item.nik;
      const identifierType = item.nip ? 'NIP' : (item.kkNumber ? 'KK' : 'NIK');

      const profilePayload = {
        role: item.role,
        scope: item.scope,
        phone: item.phone,
        contact: item.email || item.phone
      };

      const user = this.userService.registerUnique({
        id: userId,
        username: null,
        email: item.email,
        nip: item.nip,
        kkNumber: item.kkNumber,
        nik: item.nik,
        role: item.role,
        roles: item.roles,
        tenantId,
        tenantCode: code,
        scope: item.scope,
        accountType: 'STAKEHOLDER',
        status: 'active',
        activated: true,
        profile: profilePayload
      });

      const issued = this.userService.issueTemporaryPassword(user.id, {
        prefix,
        password: useUniformPassword ? options.uniformPassword : null,
        mustChangePassword: !useUniformPassword,
        expiresInDays: useUniformPassword ? 0 : expiresInDays
      });

      if (this.profileService && typeof this.profileService.save === 'function') {
        this.profileService.save(user.id, profilePayload);
      }

      if (item.role === 'OPERATOR' && this.operatorService && typeof this.operatorService.create === 'function') {
        this.operatorService.create({
          id: user.id,
          userId: user.id,
          nip: item.nip,
          nik: item.nik,
          scope: item.scope
        });
      }

      credentials.push({
        userId: user.id,
        loginIdentifier,
        identifierType,
        role: item.role,
        roles: item.roles,
        scope: item.scope,
        phone: item.phone,
        email: item.email,
        temporaryPassword: issued.temporaryPassword,
        mustChangePassword: Boolean(issued.user.mustChangePassword),
        expiresAt: issued.expiresAt
      });
    }

    return {
      kemendagriCode: code,
      tenantId,
      mode,
      provisionedCount: credentials.length,
      errorCount: preview.errorCount,
      credentials,
      errors: preview.errors
    };
  }
}

module.exports = { BulkStakeholderProvisioner, COMMUNITY_KK_ROLES, SUPPORTED_ROLES };
