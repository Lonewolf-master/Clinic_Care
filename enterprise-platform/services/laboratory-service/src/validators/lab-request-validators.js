import { FieldErrors, notFound } from '../http/errors.js';
import { isUuid, pagination, parseDate } from '../http/validate.js';
import { rejectUnknown, text } from './common.js';

export const STATUSES = ['REQUESTED', 'SPECIMEN_RECEIVED', 'IN_PROGRESS', 'RESULT_PENDING_VALIDATION', 'VALIDATED', 'AVAILABLE', 'CANCELLED'];
export const URGENCIES = ['ROUTINE', 'URGENT', 'STAT'];
const CLOCK_SKEW_MS = 5 * 60_000;

/**
 * Optional reviewed-revision precondition: the `resultEnteredAt` the caller displayed (null when no result was
 * shown). Absent means no check (existing callers keep working). Compared under the row lock in the service.
 */
function expectedRevision(body, e) {
  if (!body || !('expectedResultEnteredAt' in body)) return undefined;
  const v = body.expectedResultEnteredAt;
  if (v === null) return null;
  const d = parseDate(v);
  if (!d) { e.add('expectedResultEnteredAt', 'INVALID_DATE'); return undefined; }
  return d;
}

export function validateLabRequestId(params) {
  if (!isUuid(params.id)) throw notFound('LAB_REQUEST_NOT_FOUND');
  return params.id.toLowerCase();
}

/** INT-LAB-01: status, urgency, patientId, encounterId, page, limit (alias pageSize; max 100). */
export function validateWorklist(query) {
  const e = new FieldErrors();
  const { page, pageSize } = pagination({ ...query, pageSize: query.pageSize ?? query.limit }, e);
  if (query.status !== undefined && !STATUSES.includes(query.status)) e.add('status', 'STATUS_FILTER');
  if (query.urgency !== undefined && !URGENCIES.includes(query.urgency)) e.add('urgency', 'URGENCY_VALUE');
  for (const f of ['patientId', 'encounterId']) if (query[f] !== undefined && !isUuid(query[f])) e.add(f, 'INVALID_UUID');
  e.throwIfAny();
  return {
    page, pageSize, status: query.status, urgency: query.urgency,
    patientId: query.patientId?.toLowerCase(), encounterId: query.encounterId?.toLowerCase(),
  };
}

/**
 * INT-LAB-02 body. SPECIMEN_RECEIVED: specimenType?, specimenCollectedAt?, collectorId?;
 * IN_PROGRESS: nothing; CANCELLED: cancellationReason. `specimenReceivedAt` (api.md example) is
 * accepted for compatibility but ignored: the server sets it (FR-LAB-02).
 */
export function validateStatusUpdate(params, body) {
  const id = validateLabRequestId(params);
  const e = new FieldErrors();
  rejectUnknown(body, ['status', 'specimenType', 'specimenCollectedAt', 'specimenReceivedAt', 'collectorId', 'cancellationReason'], e);
  const status = body?.status;
  if (status === undefined) e.add('status', 'REQUIRED');
  else if (!['SPECIMEN_RECEIVED', 'IN_PROGRESS', 'CANCELLED'].includes(status)) e.add('status', 'STATUS_VALUE');
  const input = { status };
  if (status === 'SPECIMEN_RECEIVED') {
    input.specimenType = text(body, 'specimenType', e, { max: 100, required: false, nullable: true }) ?? undefined;
    if (body.specimenCollectedAt !== undefined && body.specimenCollectedAt !== null) {
      const at = parseDate(body.specimenCollectedAt);
      if (!at) e.add('specimenCollectedAt', 'INVALID_DATE');
      else if (at.getTime() > Date.now() + CLOCK_SKEW_MS) e.add('specimenCollectedAt', 'IN_FUTURE');
      else input.specimenCollectedAt = at;
    }
    if (body.collectorId !== undefined && body.collectorId !== null) {
      if (!isUuid(body.collectorId)) e.add('collectorId', 'INVALID_UUID');
      else input.collectorId = body.collectorId.toLowerCase();
    }
  }
  if (status === 'CANCELLED') input.cancellationReason = text(body, 'cancellationReason', e, { max: 500 });
  e.throwIfAny();
  return { id, input };
}

/** lab.request.created.v1 (events.md). Accepts `data` (events.md) or `payload` (platform envelope). */
export function validateLabRequestEvent(body) {
  const e = new FieldErrors();
  if (typeof body?.eventId !== 'string' || !body.eventId.trim() || body.eventId.length > 100) e.add('eventId', body?.eventId === undefined ? 'REQUIRED' : 'INVALID_VALUE');
  if (body?.eventType !== 'lab.request.created.v1') e.add('eventType', body?.eventType === undefined ? 'REQUIRED' : 'EVENT_TYPE');
  const d = body?.data ?? body?.payload;
  if (d === null || typeof d !== 'object' || Array.isArray(d)) {
    e.add('data', d === undefined ? 'REQUIRED' : 'INVALID_OBJECT');
    e.throwIfAny();
  }
  const data = {};
  for (const name of ['labRequestId', 'encounterId', 'patientId', 'testId', 'requestedBy']) {
    if (d[name] === undefined) e.add(`data.${name}`, 'REQUIRED');
    else if (!isUuid(d[name])) e.add(`data.${name}`, 'INVALID_UUID');
    else data[name] = d[name].toLowerCase();
  }
  data.urgency = d.urgency ?? 'ROUTINE';
  if (!URGENCIES.includes(data.urgency)) e.add('data.urgency', 'URGENCY_VALUE');
  const when = d.requestedAt ?? body.occurredAt ?? body.timestamp;
  data.requestedAt = when === undefined ? new Date() : parseDate(when);
  if (!data.requestedAt) e.add('data.requestedAt', 'INVALID_DATE');
  data.clinicalNotes = null;
  if (d.clinicalNotes !== undefined && d.clinicalNotes !== null) {
    if (typeof d.clinicalNotes !== 'string') e.add('data.clinicalNotes', 'INVALID_VALUE');
    else if (d.clinicalNotes.length > 1000) e.add('data.clinicalNotes', 'TOO_LONG');
    else data.clinicalNotes = d.clinicalNotes;
  }
  e.throwIfAny();
  return { eventId: body.eventId, eventType: body.eventType, data };
}

/**
 * INT-LAB-03 body: resultValue and/or resultFileUrl (a file-attachment result may have no value),
 * resultNotes (api.md calls it clinicalNotes — both accepted; kept apart from the doctor's order notes),
 * outOfRangeAcknowledged. Values are never echoed back in errors (SRS-SEC-12).
 */
export function validateResultEntry(params, body) {
  const id = validateLabRequestId(params);
  const e = new FieldErrors();
  rejectUnknown(body, ['resultValue', 'resultFileUrl', 'resultNotes', 'clinicalNotes', 'outOfRangeAcknowledged', 'expectedResultEnteredAt'], e);
  const input = { expectedResultEnteredAt: expectedRevision(body, e) };
  const str = (field, max) => {
    const v = body?.[field];
    if (v === undefined || v === null) return undefined;
    if (typeof v !== 'string' || !v.trim()) { e.add(field, 'INVALID_VALUE'); return undefined; }
    if (v.length > max) { e.add(field, 'TOO_LONG'); return undefined; }
    return v.trim();
  };
  input.resultValue = str('resultValue', 2000);
  input.resultFileUrl = str('resultFileUrl', 500);
  if (input.resultFileUrl !== undefined) {
    let ok = false;
    try { ok = ['http:', 'https:'].includes(new URL(input.resultFileUrl).protocol); } catch { ok = false; }
    if (!ok) { e.add('resultFileUrl', 'INVALID_URL'); input.resultFileUrl = undefined; }
  }
  input.resultNotes = str('resultNotes', 1000) ?? str('clinicalNotes', 1000);
  const ack = body?.outOfRangeAcknowledged;
  if (ack !== undefined && typeof ack !== 'boolean') e.add('outOfRangeAcknowledged', 'INVALID_BOOLEAN');
  input.outOfRangeAcknowledged = ack === true;
  if (!e.any && input.resultValue === undefined && input.resultFileUrl === undefined) e.add('resultValue', 'RESULT_REQUIRED');
  e.throwIfAny();
  return { id, input };
}

/** INT-LAB-04 body: validationNotes (optional, ≤ 1000) and the optional expectedResultEnteredAt precondition. */
export function validateValidation(params, body) {
  const id = validateLabRequestId(params);
  const e = new FieldErrors();
  rejectUnknown(body, ['validationNotes', 'expectedResultEnteredAt'], e);
  const validationNotes = text(body ?? {}, 'validationNotes', e, { max: 1000, required: false, nullable: true }) ?? null;
  const expectedResultEnteredAt = expectedRevision(body, e);
  e.throwIfAny();
  return { id, input: { validationNotes, expectedResultEnteredAt } };
}
