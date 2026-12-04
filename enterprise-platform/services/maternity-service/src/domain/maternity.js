import { randomUUID } from 'node:crypto';

export const ANC_OBSERVATION_FIELDS = new Set([
  'weightKg', 'bloodPressure', 'fundalHeightCm', 'foetalHeartRateBpm', 'presentation',
  'foetalMovements', 'oedema', 'urineProtein', 'urineGlucose', 'haemoglobin',
]);
export const PARTOGRAPH_FIELDS = new Set([
  'cervicalDilation', 'foetalDescent', 'uterineContractions', 'maternalPulse',
  'foetalHeartRate', 'liquor', 'moulding', 'oxytocin', 'drugs', 'urine',
]);

export class DomainError extends Error {
  constructor(status, code, message, fields = []) {
    super(message);
    Object.assign(this, { status, code, fields });
  }
}

function isRealDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function nowDate(timeZone, now) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function addUtcDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function validateEnrollment(input, { timeZone, now = new Date() }) {
  const fields = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new DomainError(400, 'ERR_VALIDATION', 'A JSON object is required.', [{ field: 'body', code: 'REQUIRED' }]);
  }
  if (!isRealDate(input.lmpDate)) fields.push({ field: 'lmpDate', code: 'REQUIRED', message: 'A valid LMP date is required.' });
  else if (input.lmpDate >= nowDate(timeZone, now)) {
    fields.push({ field: 'lmpDate', code: 'INVALID_DATE', message: 'LMP must be in the past.' });
  }
  const calculateEdd = input.calculateEdd === true;
  if (input.eddDate !== undefined && !isRealDate(input.eddDate)) {
    fields.push({ field: 'eddDate', code: 'INVALID_DATE', message: 'EDD must be a valid ISO date.' });
  }
  if (input.eddDate === undefined && !calculateEdd) {
    fields.push({ field: 'eddDate', code: 'REQUIRED', message: 'Provide EDD or explicitly request LMP + 280 day calculation.' });
  }
  if (input.eddDate !== undefined && calculateEdd) {
    fields.push({ field: 'eddDate', code: 'CONFLICT', message: 'Provide EDD or request calculation, not both.' });
  }
  if (!Number.isInteger(input.gravidity) || input.gravidity < 1) {
    fields.push({ field: 'gravidity', code: 'INVALID_VALUE', message: 'Gravidity must be an integer of at least 1.' });
  }
  if (!Number.isInteger(input.parity) || input.parity < 0) {
    fields.push({ field: 'parity', code: 'INVALID_VALUE', message: 'Parity must be a non-negative integer.' });
  }
  if (input.bloodGroup !== undefined && input.bloodGroup !== null && typeof input.bloodGroup !== 'string') {
    fields.push({ field: 'bloodGroup', code: 'INVALID_TYPE', message: 'Blood group must be text or null.' });
  }
  if (input.rhesusFactor !== undefined && input.rhesusFactor !== null && typeof input.rhesusFactor !== 'string') {
    fields.push({ field: 'rhesusFactor', code: 'INVALID_TYPE', message: 'Rhesus factor must be text or null.' });
  }
  if (input.previousObstetricHistory !== undefined && input.previousObstetricHistory !== null &&
    typeof input.previousObstetricHistory !== 'string') {
    fields.push({ field: 'previousObstetricHistory', code: 'INVALID_TYPE', message: 'Previous history must be text or null.' });
  }
  if (fields.length) throw new DomainError(400, 'ERR_VALIDATION', 'Enrollment fields are invalid.', fields);
  const eddDate = input.eddDate ?? addUtcDays(input.lmpDate, 280);
  if (eddDate <= input.lmpDate) {
    throw new DomainError(400, 'ERR_VALIDATION', 'EDD must be later than LMP.', [
      { field: 'eddDate', code: 'INVALID_DATE', message: 'EDD must be later than LMP.' },
    ]);
  }
  const allowed = new Set([
    'patientId', 'lmpDate', 'eddDate', 'calculateEdd', 'gravidity', 'parity',
    'bloodGroup', 'rhesusFactor', 'previousObstetricHistory',
  ]);
  const unknown = Object.keys(input).filter((key) => !allowed.has(key));
  if (unknown.length) {
    throw new DomainError(400, 'ERR_VALIDATION', 'Unknown enrollment fields.', unknown.map((field) => ({
      field, code: 'UNKNOWN_FIELD', message: 'Unknown field.',
    })));
  }
  return {
    pregnancyId: randomUUID(),
    patientId: input.patientId,
    enrollmentDate: nowDate(timeZone, now),
    lmpDate: input.lmpDate,
    eddDate,
    eddProvenance: input.eddDate ? 'CLINICIAN_ENTERED' : 'LMP_PLUS_280',
    gravidity: input.gravidity,
    parity: input.parity,
    bloodGroup: input.bloodGroup ?? null,
    rhesusFactor: input.rhesusFactor ?? null,
    previousObstetricHistory: input.previousObstetricHistory ?? null,
  };
}

function isScalar(value) {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

export function validateObservations(value, allowedFields, fieldName) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError(400, 'ERR_VALIDATION', `${fieldName} must be an object.`, [
      { field: fieldName, code: 'INVALID_TYPE', message: `${fieldName} must be an object.` },
    ]);
  }
  const fields = Object.keys(value);
  const errors = [];
  for (const field of fields) {
    if (!allowedFields.has(field)) errors.push({ field: `${fieldName}.${field}`, code: 'UNKNOWN_FIELD', message: 'Unknown field.' });
    else if (!isScalar(value[field])) errors.push({ field: `${fieldName}.${field}`, code: 'INVALID_TYPE', message: 'Observation values must be scalar or null.' });
  }
  if (errors.length) throw new DomainError(400, 'ERR_VALIDATION', 'Observation fields are invalid.', errors);
  return value;
}

export function parseTimestamp(value, field = 'visitDate') {
  if (typeof value !== 'string' || !/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value) || Number.isNaN(Date.parse(value))) {
    throw new DomainError(400, 'ERR_VALIDATION', `${field} must be an ISO 8601 timestamp with timezone.`, [
      { field, code: 'INVALID_DATE', message: 'Provide an ISO 8601 timestamp with timezone.' },
    ]);
  }
  return new Date(value).toISOString();
}

export function gestationalAgeWeeksFromLmp(lmpDate, onDate) {
  const day = new Date(onDate).getTime() - new Date(`${lmpDate}T00:00:00.000Z`).getTime();
  return Math.floor(day / 604800000);
}

export function validateRisk(riskFlag, riskDescription) {
  if (typeof riskFlag !== 'boolean') {
    throw new DomainError(400, 'ERR_VALIDATION', 'riskFlag must be a boolean.', [
      { field: 'riskFlag', code: 'INVALID_TYPE', message: 'riskFlag must be a boolean.' },
    ]);
  }
  if (riskFlag && (typeof riskDescription !== 'string' || !riskDescription.trim())) {
    throw new DomainError(400, 'ERR_VALIDATION', 'Risk description is required when riskFlag is true.', [
      { field: 'riskDescription', code: 'REQUIRED', message: 'Provide a risk description.' },
    ]);
  }
  if (!riskFlag && riskDescription != null) {
    throw new DomainError(400, 'ERR_VALIDATION', 'Risk description requires riskFlag=true.', [
      { field: 'riskDescription', code: 'CONFLICT', message: 'Risk description requires riskFlag=true.' },
    ]);
  }
}

export function validateIdempotencyKey(value) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^[\x21-\x7e]{1,128}$/.test(value)) {
    throw new DomainError(400, 'ERR_VALIDATION', 'Idempotency-Key must be 1–128 printable ASCII characters.', [
      { field: 'Idempotency-Key', code: 'INVALID_FORMAT', message: 'Invalid idempotency key.' },
    ]);
  }
  return value;
}
