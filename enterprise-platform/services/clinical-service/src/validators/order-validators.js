import { FieldErrors } from '../http/errors.js';
import { isUuid, parseDate } from '../http/validate.js';
import { rejectUnknown, text, uuid } from './common.js';
import { validateId } from './encounter-validators.js';

export const MAX_ITEMS = 50;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const LAB_URGENCY = ['ROUTINE', 'URGENT', 'STAT'];
const REFERRAL_URGENCY = ['ROUTINE', 'URGENT', 'EMERGENCY'];

function body(raw, allowed) {
  const e = new FieldErrors();
  if (!isObject(raw)) { e.add('body', 'INVALID_OBJECT'); e.throwIfAny(); }
  rejectUnknown(raw, allowed, e);
  return e;
}

/** Text helper reporting nested field names (items[0].dosage). */
const nested = (e, prefix) => ({ add: (f, k) => e.add(`${prefix}${f}`, k) });

const ITEM_FIELDS = { drugName: 200, dosage: 200, frequency: 200, duration: 200, route: 100 };

/**
 * INT-CLN-03. items[1..50]: drugId (formulary id, required by pharmacy-svc — deviation from api.md's
 * optional drugId), drugName, dosage, frequency, duration, route (required), notes (optional). Each drug once.
 * Limits match the pharmacy consumer so an accepted prescription is never dead-lettered.
 */
export function validatePrescription(params, raw) {
  const id = validateId(params);
  const e = body(raw, ['items']);
  const items = [];
  if (!Array.isArray(raw.items) || raw.items.length === 0) e.add('items', raw.items === undefined || Array.isArray(raw.items) ? 'ITEMS_REQUIRED' : 'INVALID_VALUE');
  else if (raw.items.length > MAX_ITEMS) e.add('items', 'TOO_MANY_ITEMS');
  else {
    const seen = new Set();
    raw.items.forEach((item, i) => {
      const p = `items[${i}].`;
      if (!isObject(item)) { e.add(`items[${i}]`, 'INVALID_OBJECT'); return; }
      const ie = nested(e, p);
      rejectUnknown(item, ['drugId', ...Object.keys(ITEM_FIELDS), 'notes'], ie);
      const drugId = uuid(item.drugId, 'drugId', ie);
      if (drugId && seen.has(drugId)) e.add(`${p}drugId`, 'DUPLICATE_DRUG');
      if (drugId) seen.add(drugId);
      const out = { drugId };
      for (const [f, max] of Object.entries(ITEM_FIELDS)) out[f] = text(item, f, ie, { max });
      out.notes = text(item, 'notes', ie, { max: 1000, required: false, nullable: true }) ?? null;
      items.push(out);
    });
  }
  e.throwIfAny();
  return { id, items };
}

/**
 * INT-CLN-04. testId (laboratory catalogue id, required by laboratory-svc — deviation from api.md),
 * testName (taken from the catalogue when laboratory-svc is configured), urgency, clinicalNotes ≤ 1 000.
 */
export function validateLabRequest(params, raw) {
  const id = validateId(params);
  const e = body(raw, ['testId', 'testName', 'urgency', 'clinicalNotes']);
  const testId = uuid(raw.testId, 'testId', e);
  const testName = text(raw, 'testName', e, { max: 255, required: false });
  let urgency = 'ROUTINE';
  if (raw.urgency !== undefined) {
    if (LAB_URGENCY.includes(raw.urgency)) urgency = raw.urgency;
    else e.add('urgency', 'URGENCY_VALUE');
  }
  const clinicalNotes = text(raw, 'clinicalNotes', e, { max: 1000, required: false, nullable: true }) ?? null;
  e.throwIfAny();
  return { id, input: { testId, testName, urgency, clinicalNotes } };
}

/** FR-CLN-07. referredTo (facility / specialist), reason, urgency, notes. */
export function validateReferral(params, raw) {
  const id = validateId(params);
  const e = body(raw, ['referredTo', 'reason', 'urgency', 'notes']);
  const referredTo = text(raw, 'referredTo', e, { max: 255 });
  const reason = text(raw, 'reason', e, { max: 2000 });
  let urgency = 'ROUTINE';
  if (raw.urgency !== undefined) {
    if (REFERRAL_URGENCY.includes(raw.urgency)) urgency = raw.urgency;
    else e.add('urgency', 'REFERRAL_URGENCY_VALUE');
  }
  const notes = text(raw, 'notes', e, { max: 2000, required: false, nullable: true }) ?? null;
  e.throwIfAny();
  return { id, input: { referredTo, reason, urgency, notes } };
}

/**
 * lab.result.validated.v1 from laboratory-svc (PHI-free). Envelope eventId + eventType; data (or payload):
 * labRequestId (required), validatedAt / resultAvailableAt, validatedBy.
 */
export function validateLabResultEvent(raw) {
  const e = new FieldErrors();
  if (typeof raw?.eventId !== 'string' || !raw.eventId.trim() || raw.eventId.length > 100) e.add('eventId', raw?.eventId === undefined ? 'REQUIRED' : 'INVALID_VALUE');
  if (raw?.eventType !== 'lab.result.validated.v1') e.add('eventType', raw?.eventType === undefined ? 'REQUIRED' : 'EVENT_TYPE');
  const d = raw?.data ?? raw?.payload;
  if (!isObject(d)) { e.add('data', d === undefined ? 'REQUIRED' : 'INVALID_OBJECT'); e.throwIfAny(); }
  const labRequestId = uuid(d.labRequestId, 'data.labRequestId', e);
  const when = d.validatedAt ?? d.resultAvailableAt;
  let resultAvailableAt = new Date();
  if (when !== undefined) {
    resultAvailableAt = parseDate(when);
    if (!resultAvailableAt) e.add('data.validatedAt', 'INVALID_DATE');
  }
  let validatedBy = null;
  if (d.validatedBy !== undefined && d.validatedBy !== null) {
    if (isUuid(d.validatedBy)) validatedBy = d.validatedBy.toLowerCase();
    else e.add('data.validatedBy', 'INVALID_UUID');
  }
  e.throwIfAny();
  return { eventId: raw.eventId, eventType: raw.eventType, data: { labRequestId, resultAvailableAt, validatedBy } };
}
