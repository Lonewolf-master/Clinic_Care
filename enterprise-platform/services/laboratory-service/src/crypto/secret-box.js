import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * AES-256-GCM for PHI at rest (SRS-SEC-06): result_value, result_file_url, clinical_notes.
 * Key = LAB_PHI_ENCRYPTION_KEY (32 bytes, base64 / base64url / hex). Stored as v1.<iv>.<tag>.<ciphertext>.
 */
export function parseKey(value) {
  if (!value) return null;
  const candidates = [/^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, 'hex') : null, Buffer.from(value, 'base64url'), Buffer.from(value, 'base64')];
  const key = candidates.find((k) => k && k.length === 32);
  if (!key) throw new Error('LAB_PHI_ENCRYPTION_KEY must be 32 bytes (64 hex characters or base64)');
  return key;
}

export function seal(key, plaintext) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join('.');
}

export function open(key, sealed) {
  const [version, iv, tag, data] = String(sealed).split('.');
  if (version !== 'v1') throw new Error('unknown secret format');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}
