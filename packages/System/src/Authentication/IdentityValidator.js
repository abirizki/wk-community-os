/**
 * Validates and classifies Indonesian government identity numbers
 * (NIP, NIK, No. KK, Kemendagri Village Code) and legacy login identifiers.
 * @class
 */
class IdentityValidator {
  /**
   * Validates an 18-digit Indonesian ASN NIP.
   * @param {string} nip - NIP string.
   * @returns {boolean} True when valid 18-digit numeric string.
   */
  static isValidNip(nip) {
    return typeof nip === 'string' && /^\d{18}$/.test(nip.trim());
  }

  /**
   * Validates a 16-digit Indonesian NIK.
   * @param {string} nik - NIK string.
   * @returns {boolean} True when valid 16-digit numeric string.
   */
  static isValidNik(nik) {
    return typeof nik === 'string' && /^\d{16}$/.test(nik.trim());
  }

  /**
   * Validates a 16-digit Indonesian Kartu Keluarga (KK) number.
   * @param {string} kkNumber - KK number string.
   * @returns {boolean} True when valid 16-digit numeric string.
   */
  static isValidKkNumber(kkNumber) {
    return typeof kkNumber === 'string' && /^\d{16}$/.test(kkNumber.trim());
  }

  /**
   * Validates a 10-digit Kemendagri Kelurahan/Desa territory code.
   * @param {string} code - Territory code string.
   * @returns {boolean} True when valid 10-digit numeric string.
   */
  static isValidKemendagriCode(code) {
    return typeof code === 'string' && /^\d{10}$/.test(code.trim());
  }

  /**
   * Classifies a login identifier string.
   * @param {string} identifier - Raw login identifier.
   * @returns {'NIP'|'NIK_OR_KK'|'EMAIL'|'USERNAME'|'INVALID'} Detected type.
   */
  static detectIdentifierType(identifier) {
    if (typeof identifier !== 'string' || identifier.trim().length === 0) {
      return 'INVALID';
    }
    const trimmed = identifier.trim();
    if (/^\d{18}$/.test(trimmed)) return 'NIP';
    if (/^\d{16}$/.test(trimmed)) return 'NIK_OR_KK';
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'EMAIL';
    return 'USERNAME';
  }
}

module.exports = { IdentityValidator };
