import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';

/** bcrypt only uses the first 72 bytes; longer passwords are refused rather than silently truncated. */
const MAX_BYTES = 72;

/**
 * SRS-BRL-08: ≥ 8 characters with ≥ 1 uppercase letter, ≥ 1 digit and ≥ 1 special character
 * (anything that is not a letter or digit). Returns an i18n key, or null when the password is acceptable.
 */
export function passwordProblem(password) {
  if (typeof password !== 'string' || password.length === 0) return 'REQUIRED';
  if (Buffer.byteLength(password, 'utf8') > MAX_BYTES) return 'PASSWORD_TOO_LONG';
  const ok = password.length >= 8 && /\p{Lu}/u.test(password) && /\d/.test(password) && /[^\p{L}\p{N}]/u.test(password);
  return ok ? null : 'PASSWORD_RULES';
}

/** SRS-SEC-08: bcrypt with cost ≥ 12 (enforced in config). */
export const hashPassword = (password, cost) => bcrypt.hash(password, cost);

export const verifyPassword = (password, hash) => bcrypt.compare(password, hash);

/**
 * A fixed hash to compare against when the username does not exist, so a wrong username
 * takes as long as a wrong password and response time does not reveal which was wrong (SRS-ERR-07).
 */
let dummyHash;
export async function burnTime(password, cost) {
  dummyHash ??= await bcrypt.hash('Unused-dummy-password-1!', cost);
  await bcrypt.compare(typeof password === 'string' ? password : '', dummyHash);
}

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnpqrstuvwxyz';
const DIGIT = '23456789';
const SPECIAL = '!@#$%*-_+=?';
const pick = (set) => set[randomInt(set.length)];

/** One-time temporary password (SRS-SEC-09): 16 characters, meets SRS-BRL-08, no look-alike characters. */
export function generateTemporaryPassword() {
  const all = UPPER + LOWER + DIGIT + SPECIAL;
  const chars = [pick(UPPER), pick(LOWER), pick(DIGIT), pick(SPECIAL), ...Array.from({ length: 12 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
