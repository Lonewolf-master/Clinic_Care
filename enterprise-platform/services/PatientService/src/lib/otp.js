// WHAT: Generates random OTPs, stores HMAC digests, and compares safely.
// COVERS: OTP privacy and verification
// USES: Node crypto
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export function generateOtp() { return String(randomInt(0, 1_000_000)).padStart(6, '0'); }
export function hashOtp(code, secret) { return createHmac('sha256', secret).update(code).digest('hex'); }
export function verifyOtp(code, digest, secret) {
  const expected = Buffer.from(hashOtp(code, secret), 'hex');
  let actual;
  try { actual = Buffer.from(digest, 'hex'); } catch { return false; }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
