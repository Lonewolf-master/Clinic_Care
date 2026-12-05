import { FieldErrors } from '../http/errors.js';
import { pagination, parseDate } from '../http/validate.js';
import { ICD10_FORMAT, findIcd10 } from '../services/icd10-service.js';
import { bool, rejectUnknown, text, uuid } from './common.js';

export const ENCOUNTER_TYPES = ['OPD', 'ANC', 'EMERGENCY', 'FOLLOW_UP', 'PROCEDURE'];
export const SOAP_MAX = 4000;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function validateId(params, name = 'id') {
  const e = new FieldErrors();
  const id = uuid(params[name], name, e);
  e.throwIfAny();
  return id;
}

/** INT-CLN-01: patientId, encounterType, appointmentId?. doctorId is the caller (never taken from the body). */
export function validateCreateEncounter(body) {
  const e = new FieldErrors();
  if (!isObject(body)) { e.add('body', 'INVALID_OBJECT'); e.throwIfAny(); }
  rejectUnknown(body, ['patientId', 'encounterType', 'appointmentId'], e);
  const patientId = uuid(body.patientId, 'patientId', e);
  let encounterType;
  if (body.encounterType === undefined) e.add('encounterType', 'REQUIRED');
  else if (!ENCOUNTER_TYPES.includes(body.encounterType)) e.add('encounterType', 'ENCOUNTER_TYPE_VALUE');
  else encounterType = body.encounterType;
  const appointmentId = body.appointmentId === undefined || body.appointmentId === null ? null : uuid(body.appointmentId, 'appointmentId', e);
  e.throwIfAny();
  return { patientId, encounterType, appointmentId };
}

/** List filters: patientId, doctorId, status, encounterType, from, to, page, pageSize. */
export function validateListEncounters(query) {
  const e = new FieldErrors();
  const filter = { ...pagination(query, e) };
  for (const name of ['patientId', 'doctorId']) if (query[name] !== undefined) filter[name] = uuid(query[name], name, e);
  if (query.status !== undefined) {
    if (['OPEN', 'FINALIZED'].includes(query.status)) filter.status = query.status;
    else e.add('status', 'ENCOUNTER_STATUS_VALUE');
  }
  if (query.encounterType !== undefined) {
    if (ENCOUNTER_TYPES.includes(query.encounterType)) filter.encounterType = query.encounterType;
    else e.add('encounterType', 'ENCOUNTER_TYPE_VALUE');
  }
  for (const name of ['from', 'to']) {
    if (query[name] === undefined) continue;
    const d = parseDate(query[name]);
    if (d) filter[name] = d;
    else e.add(name, 'INVALID_DATE');
  }
  e.throwIfAny();
  return filter;
}

/**
 * INT-CLN-02: each SOAP section optional, ≤ 4 000 characters, null clears it; at least one present.
 * Text is kept as written (not trimmed: clinical formatting matters) and never echoed in errors.
 */
export function validateSoap(params, body) {
  const id = validateId(params);
  const e = new FieldErrors();
  if (!isObject(body)) { e.add('body', 'INVALID_OBJECT'); e.throwIfAny(); }
  const fields = ['soapSubjective', 'soapObjective', 'soapAssessment', 'soapPlan'];
  rejectUnknown(body, fields, e);
  const input = {};
  for (const f of fields) {
    if (!(f in body)) continue;
    const v = body[f];
    if (v === null || (typeof v === 'string' && v.trim() === '')) input[f] = null;
    else if (typeof v !== 'string') e.add(f, 'INVALID_VALUE');
    else if (v.length > SOAP_MAX) e.add(f, 'SOAP_TOO_LONG');
    else input[f] = v;
  }
  if (!e.any && Object.keys(input).length === 0) e.add('body', 'NOTHING_TO_UPDATE');
  e.throwIfAny();
  return { id, input };
}

const VITALS = {
  temperature: { min: 25, max: 45, decimals: 1 },
  bpSystolic: { min: 40, max: 300, integer: true },
  bpDiastolic: { min: 20, max: 200, integer: true },
  pulseRate: { min: 20, max: 300, integer: true },
  respiratoryRate: { min: 4, max: 80, integer: true },
  o2Saturation: { min: 50, max: 100, decimals: 1 },
  weightKg: { min: 0.3, max: 500, decimals: 2 },
  heightCm: { min: 20, max: 260, decimals: 1 },
};

/** FR-CLN-04: any subset of the measurements (at least one); BP needs both values, systolic > diastolic. */
export function validateVitals(params, body) {
  const id = validateId(params);
  const e = new FieldErrors();
  if (!isObject(body)) { e.add('body', 'INVALID_OBJECT'); e.throwIfAny(); }
  rejectUnknown(body, Object.keys(VITALS), e);
  const input = {};
  for (const [f, rule] of Object.entries(VITALS)) {
    const v = body[f];
    if (v === undefined || v === null) { input[f] = null; continue; }
    if (typeof v !== 'number' || !Number.isFinite(v) || (rule.integer && !Number.isInteger(v))) { e.add(f, rule.integer ? 'INVALID_INTEGER' : 'INVALID_NUMBER'); continue; }
    if (v < rule.min || v > rule.max) { e.add(f, 'OUT_OF_PLAUSIBLE_RANGE'); continue; }
    input[f] = rule.decimals ? Number(v.toFixed(rule.decimals)) : v;
  }
  if ((input.bpSystolic === null) !== (input.bpDiastolic === null)) e.add(input.bpSystolic === null ? 'bpSystolic' : 'bpDiastolic', 'BP_PAIR');
  else if (input.bpSystolic !== null && input.bpSystolic <= input.bpDiastolic) e.add('bpSystolic', 'BP_ORDER');
  if (!e.any && Object.values(input).every((v) => v === null)) e.add('body', 'VITALS_REQUIRED');
  e.throwIfAny();
  return { id, input };
}

/**
 * Diagnosis: icd10Code (ICD-10 format), icd10Description (defaults to the catalogue title when the
 * code is in the bundled catalogue; required otherwise), isPrimary (default false).
 */
export function validateDiagnosis(params, body) {
  const id = validateId(params);
  const e = new FieldErrors();
  if (!isObject(body)) { e.add('body', 'INVALID_OBJECT'); e.throwIfAny(); }
  rejectUnknown(body, ['icd10Code', 'icd10Description', 'isPrimary'], e);
  let icd10Code;
  if (body.icd10Code === undefined) e.add('icd10Code', 'REQUIRED');
  else if (typeof body.icd10Code !== 'string' || !ICD10_FORMAT.test(body.icd10Code.trim().toUpperCase())) e.add('icd10Code', 'ICD10_FORMAT');
  else icd10Code = body.icd10Code.trim().toUpperCase();
  const known = icd10Code ? findIcd10(icd10Code) : null;
  const icd10Description = text(body, 'icd10Description', e, { max: 255, required: !known }) ?? known?.description;
  const isPrimary = bool(body, 'isPrimary', e, { required: false }) ?? false;
  e.throwIfAny();
  return { id, input: { icd10Code, icd10Description, isPrimary } };
}

/** Admin unlock: unlockReason required, ≤ 1 000. */
export function validateUnlock(params, body) {
  const id = validateId(params);
  const e = new FieldErrors();
  rejectUnknown(body ?? {}, ['unlockReason'], e);
  const unlockReason = text(body ?? {}, 'unlockReason', e, { max: 1000 });
  e.throwIfAny();
  return { id, unlockReason };
}

/** ICD-10 search: q (1–100 characters), limit 1–50 (default 10). */
export function validateIcd10Search(query) {
  const e = new FieldErrors();
  const q = typeof query.q === 'string' ? query.q.trim() : '';
  if (!q) e.add('q', 'REQUIRED');
  else if (q.length > 100) e.add('q', 'TOO_LONG');
  let limit = 10;
  if (query.limit !== undefined) {
    const n = Number(query.limit);
    if (!Number.isInteger(n) || n < 1 || n > 50) e.add('limit', 'LIMIT_RANGE');
    else limit = n;
  }
  e.throwIfAny();
  return { q, limit };
}
