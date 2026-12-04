import { open, seal } from './secret-box.js';

/**
 * Application-level PHI encryption (SRS-SEC-06, security-privacy.md §2). Values are sealed with
 * AES-256-GCM before they are written and opened after they are read; the database, its logs and
 * backups only ever see ciphertext. null stays null.
 */
export const encryptPhi = (key, value) => (value === null || value === undefined ? null : seal(key, String(value)));
export const decryptPhi = (key, value) => (value === null || value === undefined ? null : open(key, value));
