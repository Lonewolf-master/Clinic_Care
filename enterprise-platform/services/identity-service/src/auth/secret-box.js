import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * AES-256-GCM for the MFA secret at rest (security-privacy.md: never stored in clear).
 * Key = MFA_ENCRYPTION_KEY (32 bytes, base64 / base64url / hex). Stored as v1.<iv>.<tag>.<ciphertext>.
 */
export function parseKey(value) {
  if (!value) return null;
  const candidates = [/^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, 'hex') : null, Buffer.from(value, 'base64url'), Buffer.from(value, 'base64')];
  const key = candidates.find((k) => k && k.length === 32);
  if (!key) throw new Error('MFA_ENCRYPTION_KEY must be 32 bytes (64 hex characters or base64)');
  return key;
}

export function seal(key, plaintext) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join('.');
}

export function open(key, sealed) {
  const parts = String(sealed).split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('unknown secret format');
  const [, encodedIv, encodedTag, encodedData] = parts;
  const iv = Buffer.from(encodedIv, 'base64url');
  const tag = Buffer.from(encodedTag, 'base64url');
  if (iv.length !== 12 || tag.length !== 16) throw new Error('invalid secret format');
  const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(encodedData, 'base64url')), decipher.final()]).toString('utf8');
}
