// WHAT: Validates patient portal credentials, OTPs, and own-profile updates.
// COVERS: Phase 7 portal input contracts
// USES: zod and validation errors
import { z } from 'zod';
import { validateRegistration, validateUpdate } from './patient-schema.js';
import { validationError } from './errors.js';

export function validatePortalRegistration(input, options) {
  const { password, ...patientInput } = input ?? {};
  const patient = validateRegistration(patientInput, options);
  if (typeof password !== 'string') throw validationError([{ field: 'password', code: 'REQUIRED', message: 'Password is required.' }]);
  return { patient, password };
}
export function validateLogin(input) {
  const result = z.object({ clinicIdOrPhone: z.string().min(1), password: z.string().min(1) }).safeParse(input);
  if (!result.success) throw validationError([{ field: 'clinicIdOrPhone', code: 'REQUIRED', message: 'Credentials are required.' }]);
  return result.data;
}
export function validateOtp(input) {
  const result = z.object({ clinicIdOrPhone: z.string().min(1), purpose: z.enum(['PHONE_VERIFICATION', 'PASSWORD_RESET']), code: z.string().regex(/^\d{6}$/).optional() }).safeParse(input);
  if (!result.success) throw validationError([{ field: 'code', code: 'INVALID_FORMAT', message: 'Invalid code request.' }]);
  return result.data;
}
const allowed = ['phoneNumber', 'alternatePhone', 'address', 'nextOfKinName', 'nextOfKinPhone', 'preferredLanguage'];
export function validatePortalProfile(input) {
  const unknown = Object.keys(input ?? {}).filter((key) => !allowed.includes(key) && key !== 'currentPassword' && key !== 'patientId');
  if (unknown.length) throw validationError(unknown.map((field) => ({ field, code: field === 'patientId' ? 'READ_ONLY_FIELD' : 'UNKNOWN_FIELD', message: 'Field is not allowed.' })));
  if (input?.patientId) throw validationError([{ field: 'patientId', code: 'READ_ONLY_FIELD', message: 'Identity comes from your token.' }]);
  if (!Object.keys(input ?? {}).some((key) => allowed.includes(key))) throw validationError([{ field: 'body', code: 'REQUIRED', message: 'At least one field is required.' }]);
  const profileFields = Object.fromEntries(Object.entries(input ?? {}).filter(([key]) => allowed.includes(key)));
  return { ...validateUpdate(profileFields), ...(input.currentPassword ? { currentPassword: input.currentPassword } : {}) };
}
