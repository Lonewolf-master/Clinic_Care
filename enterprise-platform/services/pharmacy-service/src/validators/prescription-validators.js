import { FieldErrors, notFound } from '../http/errors.js';
import { isUuid, pagination, parseDate } from '../http/validate.js';
import { int, rejectUnknown, text } from './common.js';

const STATUSES = ['PENDING', 'DISPENSED', 'PARTIALLY_DISPENSED', 'CANCELLED'];
export const MAX_ITEMS = 50;

export function validatePrescriptionId(params) {
  if (!isUuid(params.id)) throw notFound('PRESCRIPTION_NOT_FOUND');
  return params.id.toLowerCase();
}

/** INT-PHA-01: status (default PENDING), page, pageSize. */
export function validateListPrescriptions(query) {
  const e = new FieldErrors();
  const { page, pageSize } = pagination(query, e);
  const status = query.status ?? 'PENDING';
  if (!STATUSES.includes(status)) e.add('status', 'STATUS_FILTER');
  e.throwIfAny();
  return { status, page, pageSize };
}

/** INT-PHA-02 body: items[{ drugId, quantityDispensed > 0, batchNumber? }], each drug once. */
export function validateDispense(params, body) {
  const id = validatePrescriptionId(params);
  const e = new FieldErrors();
  rejectUnknown(body, ['items'], e);
  const raw = body?.items;
  const items = [];
  if (!Array.isArray(raw) || raw.length === 0) e.add('items', 'ITEMS_REQUIRED');
  else if (raw.length > MAX_ITEMS) e.add('items', 'TOO_LONG');
  else {
    const seen = new Set();
    raw.forEach((item, i) => {
      const f = (name) => `items[${i}].${name}`;
      if (item === null || typeof item !== 'object' || Array.isArray(item)) { e.add(`items[${i}]`, 'INVALID_OBJECT'); return; }
      for (const key of Object.keys(item)) if (!['drugId', 'quantityDispensed', 'batchNumber'].includes(key)) e.add(f(key), 'UNKNOWN_FIELD');
      const sub = new FieldErrors();
      const quantity = int(item, 'quantityDispensed', sub, { min: 1, messageKey: 'POSITIVE_INTEGER' });
      const batchNumber = text(item, 'batchNumber', sub, { max: 100, required: false, nullable: true }) ?? null;
      let drugId;
      if (item.drugId === undefined) e.add(f('drugId'), 'REQUIRED');
      else if (!isUuid(item.drugId)) e.add(f('drugId'), 'INVALID_UUID');
      else {
        drugId = item.drugId.toLowerCase();
        if (seen.has(drugId)) e.add(f('drugId'), 'DUPLICATE_ITEM');
        seen.add(drugId);
      }
      for (const fe of sub.list) e.add(f(fe.field), fe.messageKey);
      items.push({ drugId, quantityDispensed: quantity, batchNumber });
    });
  }
  e.throwIfAny();
  return { id, items };
}

/** Cancel body: { reason } (required, ≤ 500). */
export function validateCancel(params, body) {
  const id = validatePrescriptionId(params);
  const e = new FieldErrors();
  rejectUnknown(body, ['reason'], e);
  const reason = text(body, 'reason', e, { max: 500 });
  e.throwIfAny();
  return { id, reason };
}

const optionalText = (obj, name, prefix, e, max) => {
  const v = obj[name];
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string' || v.length > max) { e.add(`${prefix}${name}`, typeof v === 'string' ? 'TOO_LONG' : 'INVALID_VALUE'); return null; }
  return v;
};

/**
 * prescription.created.v1 envelope (events.md). The body may carry `data` (events.md) or `payload`
 * (platform outbox envelope). Item text fields are kept as sent (PHI, never logged).
 */
export function validatePrescriptionEvent(body) {
  const e = new FieldErrors();
  if (typeof body?.eventId !== 'string' || !body.eventId.trim() || body.eventId.length > 100) e.add('eventId', body?.eventId === undefined ? 'REQUIRED' : 'INVALID_VALUE');
  if (body?.eventType !== 'prescription.created.v1') e.add('eventType', body?.eventType === undefined ? 'REQUIRED' : 'EVENT_TYPE');
  const d = body?.data ?? body?.payload;
  if (d === null || typeof d !== 'object' || Array.isArray(d)) {
    e.add('data', d === undefined ? 'REQUIRED' : 'INVALID_OBJECT');
    e.throwIfAny();
  }
  const data = {};
  for (const name of ['prescriptionId', 'encounterId', 'patientId', 'prescribedBy']) {
    if (d[name] === undefined) e.add(`data.${name}`, 'REQUIRED');
    else if (!isUuid(d[name])) e.add(`data.${name}`, 'INVALID_UUID');
    else data[name] = d[name].toLowerCase();
  }
  // Optional (OD-PHA-007): clinical-svc cannot resolve names while OD-CLN-006 is open.
  data.patientName = text(d, 'patientName', { add: (f, k) => e.add(`data.${f}`, k) }, { max: 200, required: false, nullable: true }) ?? null;
  const at = d.prescribedAt === undefined ? undefined : parseDate(d.prescribedAt);
  if (!at) e.add('data.prescribedAt', d.prescribedAt === undefined ? 'REQUIRED' : 'INVALID_DATE');
  data.prescribedAt = at;
  if (!Array.isArray(d.items) || d.items.length === 0) e.add('data.items', 'ITEMS_REQUIRED');
  else if (d.items.length > MAX_ITEMS) e.add('data.items', 'TOO_LONG');
  else {
    data.items = d.items.map((item, i) => {
      const p = `data.items[${i}].`;
      if (item === null || typeof item !== 'object' || Array.isArray(item)) { e.add(`data.items[${i}]`, 'INVALID_OBJECT'); return null; }
      if (!isUuid(item.drugId)) e.add(`${p}drugId`, item.drugId === undefined ? 'REQUIRED' : 'INVALID_UUID');
      if (typeof item.drugName !== 'string' || !item.drugName.trim() || item.drugName.length > 200) e.add(`${p}drugName`, item.drugName === undefined ? 'REQUIRED' : 'INVALID_VALUE');
      return {
        drugId: String(item.drugId).toLowerCase(), drugName: item.drugName,
        dosage: optionalText(item, 'dosage', p, e, 200), frequency: optionalText(item, 'frequency', p, e, 200),
        duration: optionalText(item, 'duration', p, e, 200), route: optionalText(item, 'route', p, e, 100),
        notes: optionalText(item, 'notes', p, e, 1000),
      };
    });
  }
  e.throwIfAny();
  return { eventId: body.eventId, eventType: body.eventType, data };
}
