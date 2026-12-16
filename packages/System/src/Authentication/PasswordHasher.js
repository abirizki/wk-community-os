const crypto = require('crypto');

const HUMAN_FRIENDLY_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const HUMAN_FRIENDLY_ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const HUMAN_FRIENDLY_DIGITS = '23456789';

/**
 * Pure Node.js password hashing, verification, and temporary password generator.
 * Uses crypto.scryptSync with per-password random 16-byte salts and timing-safe comparison.
 * @class
 */
class PasswordHasher {
  /**
   * Hashes a plaintext password using scrypt.
   * @param {string} password - Plaintext password.
   * @param {string|null} [salt=null] - Optional hex salt.
   * @returns {string} Encoded hash (`scrypt$<salt>$<derivedHex>`).
   */
  static hash(password, salt = null) {
    if (typeof password !== 'string' || password.length === 0) {
      throw new Error('Password must be a non-empty string.');
    }
    const actualSalt = salt || crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, actualSalt, 32).toString('hex');
    return `scrypt$${actualSalt}$${derived}`;
  }

  /**
   * Verifies a plaintext password against an encoded scrypt hash.
   * @param {string} password - Plaintext password attempt.
   * @param {string} storedHash - Encoded hash produced by PasswordHasher.hash().
   * @returns {boolean} True when valid.
   */
  static verify(password, storedHash) {
    if (typeof password !== 'string' || typeof storedHash !== 'string') {
      return false;
    }
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return false;
    }
    const [, salt, expectedHex] = parts;
    try {
      const actualBuf = crypto.scryptSync(password, salt, 32);
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      if (actualBuf.length !== expectedBuf.length) {
        return false;
      }
      return crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch (_err) {
      return false;
    }
  }

  /**
   * Generates a human-friendly strong temporary password without ambiguous characters (0/O/1/I/l).
   * Format: `<PREFIX>-<4 alnum chars>-<4 digits>` (e.g., `BW-K4M9-7284`).
   * @param {string} [prefix='BW'] - Short uppercase prefix (2-4 chars).
   * @returns {string} Generated temporary password.
   */
  static generateTemporaryPassword(prefix = 'BW') {
    const cleanPrefix = String(prefix || 'BW')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'BW';

    const pick = (charset, length) => {
      const bytes = crypto.randomBytes(length);
      let out = '';
      for (let i = 0; i < length; i++) {
        out += charset[bytes[i] % charset.length];
      }
      return out;
    };

    // Guarantee at least one uppercase letter in the middle block
    const block1 = pick(HUMAN_FRIENDLY_ALPHA, 1) + pick(HUMAN_FRIENDLY_ALNUM, 3);
    const block2 = pick(HUMAN_FRIENDLY_DIGITS, 4);
    return `${cleanPrefix}-${block1}-${block2}`;
  }
}

module.exports = { PasswordHasher };
