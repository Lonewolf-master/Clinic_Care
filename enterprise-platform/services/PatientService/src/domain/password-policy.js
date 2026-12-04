// WHAT: Enforces the patient portal password strength and byte-length policy.
// COVERS: portal credential safety
// USES: validation errors
import { validationError } from './errors.js';

export function validatePassword(password) {
  const bytes = Buffer.byteLength(String(password ?? ''), 'utf8');
  if (bytes < 8 || bytes > 72 || !/\p{L}/u.test(password) || !/\d/.test(password)) {
    throw validationError([{ field: 'password', code: 'INVALID_FORMAT', message: 'Password must be 8–72 bytes and contain a letter and a number.' }]);
  }
  return password;
}
