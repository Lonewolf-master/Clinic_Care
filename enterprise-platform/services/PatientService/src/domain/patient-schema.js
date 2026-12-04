// WHAT: Validates and normalizes staff patient inputs.
// COVERS: CMP-PAT-003, CMP-PAT-004, CMP-PAT-014, BR-PAT-03, OPEN(DEC-PAT-10)
// USES: zod, normalize.js and errors.js
import { z } from 'zod';
import { normalizePhone } from './normalize.js';
import { validationError } from './errors.js';

const optionalText = (max) => z.preprocess((value) => value === '' ? null : value,
  z.string().max(max).nullable().optional());
const phone = z.preprocess((value) => value === '' ? null : value, z.string().nullable().optional())
  .transform((value) => value == null ? value : normalizePhone(value))
  .refine((value) => value === undefined || value === null || Boolean(value), { message: 'INVALID_FORMAT' });
const name = (max) => z.string().trim().min(1).max(max).regex(/^[\p{L} -]+$/u).transform((value) => value.replace(/\s+/gu, ' '));
const optionalName = (max) => z.preprocess((v) => v === '' ? null : v,
  z.string().trim().max(max).regex(/^[\p{L} -]+$/u).transform((value) => value.replace(/\s+/gu, ' ')).nullable().optional());
export const READ_ONLY_FIELDS = ['patientId', 'clinicId', 'status', 'registrationChannel', 'registeredAt',
  'registeredBy', 'updatedAt', 'photoUrl', 'deactivationReason', 'clinicIdAssignedAt', 'provisionalPatientId'];
const registrationShape = {
  firstName: name(100), lastName: name(100),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sex: z.enum(['MALE', 'FEMALE', 'OTHER']),
  phoneNumber: z.string().transform((v) => normalizePhone(v) ?? '').refine(Boolean, 'INVALID_FORMAT'),
  nextOfKinName: name(200), nextOfKinPhone: z.string().transform((v) => normalizePhone(v) ?? '').refine(Boolean, 'INVALID_FORMAT'),
  villageNeighbourhood: z.string().trim().min(1).max(200),
  alternatePhone: phone,
  address: optionalText(500),
  emergencyContactName: optionalName(200),
  emergencyContactPhone: phone,
  email: z.preprocess((v) => v === '' ? null : v, z.string().email().max(254).nullable().optional()),
  nationalIdNumber: optionalText(50), insuranceNumber: optionalText(50),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN']).optional().default('UNKNOWN'),
  preferredLanguage: z.enum(['en', 'fr']).optional().default('en')
};
const registrationBase = z.object(registrationShape).strict();
function issuesToFields(error) {
  return error.issues.map((issue) => ({
    field: String(issue.path[0] ?? 'body'),
    code: issue.code === 'unrecognized_keys' ? 'UNKNOWN_FIELD'
      : issue.message === 'INVALID_FORMAT' ? 'INVALID_FORMAT'
        : issue.input === undefined ? 'REQUIRED'
          : ['sex', 'bloodGroup', 'preferredLanguage'].includes(issue.path[0]) && issue.code === 'invalid_value' ? 'INVALID_ENUM'
          : issue.code === 'too_big' ? 'TOO_LONG' : 'INVALID_FORMAT',
    message: 'Invalid value.'
  }));
}
export function validateRegistration(input, options = {}) {
  const extras = Object.keys(input ?? {}).filter((key) => !Object.hasOwn(registrationShape, key) && key !== 'duplicateResolution');
  const readonly = extras.filter((key) => READ_ONLY_FIELDS.includes(key));
  if (readonly.length) throw validationError(readonly.map((field) => ({ field, code: 'READ_ONLY_FIELD', message: 'This field is read-only.' })));
  const body = Object.fromEntries(Object.entries(input ?? {}).filter(([key]) => Object.hasOwn(registrationShape, key)));
  const parsed = registrationBase.safeParse(body);
  const fields = parsed.success ? [] : issuesToFields(parsed.error);
  if (extras.length && !readonly.length) fields.push(...extras.map((field) => ({ field, code: 'UNKNOWN_FIELD', message: 'Unknown field.' })));
  if (parsed.success) {
    const dob = new Date(`${parsed.data.dateOfBirth}T00:00:00Z`);
    const now = options.now ?? new Date();
    if (Number.isNaN(dob.valueOf()) || dob.toISOString().slice(0, 10) !== parsed.data.dateOfBirth) {
      fields.push({ field: 'dateOfBirth', code: 'INVALID_FORMAT', message: 'Invalid date.' });
    } else {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: options.timeZone ?? 'Africa/Douala' }).format(now);
      if (parsed.data.dateOfBirth > today) fields.push({ field: 'dateOfBirth', code: 'FUTURE_DATE', message: 'Date is in the future.' });
      const cutoff = new Date(`${today}T00:00:00Z`);
      cutoff.setUTCFullYear(cutoff.getUTCFullYear() - (options.maxAge ?? 150));
      if (dob < cutoff) fields.push({ field: 'dateOfBirth', code: 'TOO_OLD', message: 'Date is too old.' });
    }
  }
  if (fields.length) throw validationError(fields);
  return parsed.data;
}
export const UPDATE_FIELDS = ['firstName', 'lastName', 'phoneNumber', 'alternatePhone', 'address',
  'emergencyContactName', 'emergencyContactPhone', 'nextOfKinName', 'nextOfKinPhone',
  'villageNeighbourhood', 'email', 'nationalIdNumber', 'insuranceNumber', 'bloodGroup', 'preferredLanguage'];
export function validateUpdate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !Object.keys(input).length) {
    throw validationError([{ field: 'body', code: 'REQUIRED', message: 'At least one field is required.' }]);
  }
  const illegal = Object.keys(input).filter((key) => !UPDATE_FIELDS.includes(key));
  if (illegal.length) throw validationError(illegal.map((field) => ({
    field, code: ['dateOfBirth', 'sex', ...READ_ONLY_FIELDS].includes(field) ? 'READ_ONLY_FIELD' : 'UNKNOWN_FIELD',
    message: 'This field cannot be changed here.'
  })));
  const shape = Object.fromEntries(UPDATE_FIELDS.map((field) => [field, registrationShape[field]]).filter(([, schema]) => schema));
  shape.bloodGroup = z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN']).optional();
  shape.preferredLanguage = z.enum(['en', 'fr']).optional();
  for (const field of ['phoneNumber', 'nextOfKinPhone', 'nextOfKinName', 'firstName', 'lastName', 'villageNeighbourhood']) {
    if (Object.hasOwn(input, field) && (input[field] === '' || input[field] == null)) {
      throw validationError([{ field, code: 'REQUIRED', message: 'This field is required.' }]);
    }
  }
  const parsed = z.object(shape).partial().strict().safeParse(input);
  if (!parsed.success) throw validationError(issuesToFields(parsed.error));
  return parsed.data;
}
export function validateDeactivate(input) {
  const fields = [];
  if (!['INACTIVE', 'DECEASED'].includes(input?.status)) fields.push({ field: 'status', code: 'INVALID_ENUM', message: 'Invalid status.' });
  if (typeof input?.deactivationReason !== 'string' || !input.deactivationReason.trim()) fields.push({ field: 'deactivationReason', code: 'REQUIRED', message: 'A reason is required.' });
  else if (input.deactivationReason.length > 500) fields.push({ field: 'deactivationReason', code: 'TOO_LONG', message: 'Reason is too long.' });
  if (fields.length) throw validationError(fields);
  return { status: input.status, deactivationReason: input.deactivationReason.trim() };
}
