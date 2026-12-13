import { ROLES } from '../auth/roles.js';
import { encryptPhi } from '../crypto/phi.js';
import { withTransaction } from '../db/pool.js';
import { enqueueAudit, enqueueEvent } from '../events/outbox.js';
import { AppError, FieldErrors, businessRule, notFound } from '../http/errors.js';
import { toLabRequest, toLabRequestSummary } from '../models/lab-request.js';
import { NOW, findLabRequest, insertLabRequest, listLabRequests as listRows, updateLabRequest } from '../repositories/lab-request-repository.js';
import { findTest } from '../repositories/test-repository.js';
import { classifyResult, isOutOfRange } from './reference-range.js';

/** state-machines.md T2–T4, T7–T9 (T5/T6 are the validation step). */
export const TRANSITIONS = Object.freeze({
  REQUESTED: ['SPECIMEN_RECEIVED', 'CANCELLED'],
  SPECIMEN_RECEIVED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['RESULT_PENDING_VALIDATION', 'CANCELLED'],
  RESULT_PENDING_VALIDATION: ['VALIDATED'],
  VALIDATED: ['AVAILABLE'],
  AVAILABLE: [],
  CANCELLED: [],
});

export const invalidTransition = (from, to) => businessRule('INVALID_TRANSITION', { params: { from, to }, details: { rule: 'SM-LAB-01', from, to } });

/** What a role may see of a request (SRS-BRL-04, api.md): DOCTOR only released results, ADMIN no PHI. */
export function viewFor(row, actor, key) {
  if (actor.role === ROLES.DOCTOR && row.status !== 'AVAILABLE') return null;
  return toLabRequest(row, { key, includePhi: actor.role !== ROLES.ADMIN });
}

/**
 * lab.request.created.v1 consumer (events.md, SRS-INT-28). Applied once per eventId and once per
 * labRequestId. The test's code, name and reference range are snapshotted now (OD-LAB-003 Option 2).
 * An unknown testId is refused (422) so the producer can dead-letter it.
 */
export async function receiveLabRequest({ pool, config }, { eventId, eventType, data }) {
  return withTransaction(pool, async (client) => {
    const { rowCount } = await client.query(
      'INSERT INTO processed_events (event_id, event_type) VALUES ($1, $2) ON CONFLICT DO NOTHING', [eventId, eventType],
    );
    if (!rowCount) return { applied: false, duplicate: true };
    const test = await findTest(client, data.testId);
    if (!test) {
      const e = new FieldErrors();
      e.add('data.testId', 'UNKNOWN_TEST');
      e.throwIfAny();
    }
    const inserted = await insertLabRequest(client, {
      ...data, testCode: test.test_code, testName: test.test_name,
      refRangeLow: test.ref_range_low, refRangeHigh: test.ref_range_high, refRangeUnit: test.ref_range_unit,
      clinicalNotes: encryptPhi(config.phiKey, data.clinicalNotes),
    });
    return { applied: inserted, duplicate: !inserted };
  });
}

/**
 * INT-LAB-01 worklist, filtered by role (SRS-BRL-04): DOCTOR sees AVAILABLE only. Without a status
 * filter, CANCELLED requests are hidden (OD-LAB-004 Option 1). Entries never carry PHI.
 */
export async function listLabRequests({ pool }, query, actor) {
  const filter = { ...query };
  if (actor.role === ROLES.DOCTOR) {
    if (query.status && query.status !== 'AVAILABLE') return { items: [], pagination: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 } };
    filter.statuses = ['AVAILABLE'];
  } else if (query.status) filter.statuses = [query.status];
  else filter.excludeStatuses = ['CANCELLED'];
  const { rows, total } = await listRows(pool, filter);
  return { items: rows.map(toLabRequestSummary), pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
}

/**
 * GET /lab-requests/{id}. A DOCTOR asking for an unreleased request gets 404 (its existence is not
 * revealed). Returning PHI is audited (LAB_REQUEST_VIEWED); the ADMIN metadata view is not PHI.
 */
export async function getLabRequest({ pool, config }, id, actor) {
  return withTransaction(pool, async (client) => {
    const row = await findLabRequest(client, id);
    const view = row && viewFor(row, actor, config.phiKey);
    if (!view) throw notFound('LAB_REQUEST_NOT_FOUND');
    if (actor.role !== ROLES.ADMIN) {
      await enqueueAudit(client, { actor, action: 'LAB_REQUEST_VIEWED', resourceType: 'LAB_REQUEST', resourceId: id });
    }
    return view;
  });
}

/**
 * INT-LAB-02 — specimen receipt (T2), start processing (T3, OD-LAB-005: may also happen automatically
 * on first result entry) and cancellation (T7–T9, reason required). ADMIN may only cancel.
 * specimenReceivedAt is always the server's time (FR-LAB-02); the client supplies the collection time.
 */
export async function updateStatus({ pool, config }, id, input, actor) {
  if (actor.role === ROLES.ADMIN && input.status !== 'CANCELLED') throw new AppError(403, 'ERR_FORBIDDEN', 'ADMIN_CANCEL_ONLY');
  return withTransaction(pool, async (client) => {
    const row = await findLabRequest(client, id, { forUpdate: true });
    if (!row) throw notFound('LAB_REQUEST_NOT_FOUND');
    if (!TRANSITIONS[row.status].includes(input.status)) throw invalidTransition(row.status, input.status);

    const changes = { status: input.status };
    if (input.status === 'SPECIMEN_RECEIVED') {
      Object.assign(changes, {
        specimenReceivedAt: NOW, labTechnicianId: actor.userId,
        specimenType: input.specimenType ?? (await findTest(client, row.test_id)).specimen_type,
        specimenCollectedAt: input.specimenCollectedAt ?? null, collectorId: input.collectorId ?? null,
      });
    } else if (input.status === 'IN_PROGRESS') {
      changes.labTechnicianId = actor.userId;
    } else {
      Object.assign(changes, { cancelledAt: NOW, cancelledBy: actor.userId, cancellationReason: input.cancellationReason });
    }
    const updated = await updateLabRequest(client, id, changes);
    await enqueueAudit(client, {
      actor, action: input.status === 'CANCELLED' ? 'LAB_REQUEST_CANCELLED' : 'LAB_REQUEST_STATUS_CHANGED',
      resourceType: 'LAB_REQUEST', resourceId: id, details: { from: row.status, to: input.status },
    });
    return viewFor(updated, actor, config.phiKey);
  });
}

/**
 * Reviewed-revision precondition (result entry, correction and validation). `expected` is the resultRevision the
 * caller displayed: undefined skips the check, 0 means "no result yet". A database trigger (migration 005) increments
 * result_revision on every result change by any writer, including an older service version, under the row lock
 * (FOR UPDATE), so two writes never share a revision and a stale correction or an unreviewed release is refused.
 */
function assertResultRevision(row, expected) {
  if (expected === undefined) return;
  if ((row.result_revision ?? 0) !== expected) {
    throw new AppError(409, 'ERR_CONFLICT', 'RESULT_CHANGED', { details: { reason: 'RESULT_CHANGED', status: row.status } });
  }
}

const rangeOf = (row) => ({
  low: row.ref_range_low === null ? null : Number(row.ref_range_low),
  high: row.ref_range_high === null ? null : Number(row.ref_range_high),
  unit: row.ref_range_unit,
});

/**
 * INT-LAB-03 / FR-LAB-03 — enter or correct a result. Allowed while SPECIMEN_RECEIVED (moves to
 * IN_PROGRESS first, OD-LAB-005), IN_PROGRESS, or RESULT_PENDING_VALIDATION (correction before
 * validation). The status becomes RESULT_PENDING_VALIDATION.
 * SRS-ERR-06: an out-of-range numeric result without `outOfRangeAcknowledged: true` is NOT saved;
 * the caller gets a warning (200, saved: false) and must resubmit with the acknowledgement, which is
 * then audited as LAB_RESULT_OUT_OF_RANGE_OVERRIDE. The value itself is never echoed or audited (SRS-SEC-12).
 */
export async function enterResult({ pool, config }, id, input, actor) {
  return withTransaction(pool, async (client) => {
    let row = await findLabRequest(client, id, { forUpdate: true });
    if (!row) throw notFound('LAB_REQUEST_NOT_FOUND');
    if (!['SPECIMEN_RECEIVED', 'IN_PROGRESS', 'RESULT_PENDING_VALIDATION'].includes(row.status)) {
      throw businessRule('RESULT_NOT_EDITABLE', { params: { status: row.status }, details: { rule: 'SM-LAB-01', status: row.status } });
    }
    assertResultRevision(row, input.expectedResultRevision);
    const range = rangeOf(row);
    const flag = classifyResult(input.resultValue, range);
    if (isOutOfRange(flag) && !input.outOfRangeAcknowledged) {
      return {
        saved: false, warning: 'RESULT_OUT_OF_RANGE', resultFlag: flag,
        refRangeLow: range.low, refRangeHigh: range.high, refRangeUnit: range.unit,
        messageKey: 'OUT_OF_RANGE',
      };
    }
    const correction = row.status === 'RESULT_PENDING_VALIDATION';
    if (row.status === 'SPECIMEN_RECEIVED') {
      row = await updateLabRequest(client, id, { status: 'IN_PROGRESS', labTechnicianId: actor.userId });
      await enqueueAudit(client, { actor, action: 'LAB_REQUEST_STATUS_CHANGED', resourceType: 'LAB_REQUEST', resourceId: id, details: { from: 'SPECIMEN_RECEIVED', to: 'IN_PROGRESS', automatic: true } });
    }
    const key = config.phiKey;
    const updated = await updateLabRequest(client, id, {
      status: 'RESULT_PENDING_VALIDATION',
      resultValue: encryptPhi(key, input.resultValue ?? null),
      resultFileUrl: encryptPhi(key, input.resultFileUrl ?? null),
      resultNotes: encryptPhi(key, input.resultNotes ?? null),
      resultFlag: flag,
      outOfRangeAcknowledged: isOutOfRange(flag),
      resultEnteredAt: NOW,
      resultEnteredBy: actor.userId,
      // result_revision is advanced by the database trigger (migration 005), for every writer.
    });
    await enqueueAudit(client, { actor, action: correction ? 'LAB_RESULT_CORRECTED' : 'LAB_RESULT_ENTERED', resourceType: 'LAB_REQUEST', resourceId: id, details: { resultFlag: flag } });
    if (isOutOfRange(flag)) {
      await enqueueAudit(client, {
        actor, action: 'LAB_RESULT_OUT_OF_RANGE_OVERRIDE', resourceType: 'LAB_REQUEST', resourceId: id,
        details: { resultFlag: flag, referenceRangeLow: range.low, referenceRangeHigh: range.high, referenceRangeUnit: range.unit },
      });
    }
    return { saved: true, labRequest: viewFor(updated, actor, key) };
  });
}

/**
 * INT-LAB-04 / FR-LAB-04 / SRS-BRL-04 — the validation gate. RESULT_PENDING_VALIDATION → VALIDATED
 * (validatedBy / validatedAt) → AVAILABLE (T6, automatic) in one transaction, then
 * lab.result.validated.v1 (PHI-free, events.md) is queued in the same commit, so the doctor is only
 * ever notified of a validated result. Audit LAB_RESULT_VALIDATED.
 */
export async function validateResult({ pool, config }, id, input, actor) {
  return withTransaction(pool, async (client) => {
    const row = await findLabRequest(client, id, { forUpdate: true });
    if (!row) throw notFound('LAB_REQUEST_NOT_FOUND');
    if (row.status !== 'RESULT_PENDING_VALIDATION') {
      throw businessRule('NOT_PENDING_VALIDATION', { params: { status: row.status }, details: { rule: 'SRS-BRL-04', status: row.status } });
    }
    assertResultRevision(row, input.expectedResultRevision);
    const validated = await updateLabRequest(client, id, {
      status: 'VALIDATED', validatedBy: actor.userId, validatedAt: NOW,
      validationNotes: encryptPhi(config.phiKey, input.validationNotes ?? null),
    });
    const released = await updateLabRequest(client, id, { status: 'AVAILABLE', releasedAt: NOW });
    await enqueueEvent(client, {
      eventType: 'lab.result.validated.v1',
      correlationId: actor.correlationId,
      payload: {
        labRequestId: id, encounterId: row.encounter_id, patientId: row.patient_id, testId: row.test_id, testName: row.test_name,
        requestedBy: row.requested_by, validatedAt: validated.validated_at.toISOString(), validatedBy: actor.userId,
      },
    });
    await enqueueAudit(client, {
      actor, action: 'LAB_RESULT_VALIDATED', resourceType: 'LAB_REQUEST', resourceId: id,
      details: { resultFlag: row.result_flag, outOfRangeAcknowledged: row.out_of_range_acknowledged, resultEnteredBy: row.result_entered_by },
    });
    return viewFor(released, actor, config.phiKey);
  });
}

const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FLAG_LABEL = { NORMAL: 'Normal', CRITICAL_LOW: 'CRITICAL LOW', CRITICAL_HIGH: 'CRITICAL HIGH', NOT_APPLICABLE: '' };

/**
 * FR-LAB-05 — printable report (OD-LAB-002: server-side HTML, print to PDF from the browser).
 * Released (AVAILABLE) results only. Patient name / date of birth are not held here (OD-LAB-009):
 * the patient ID is printed. The validator's name comes from identity-svc when reachable.
 * Audit LAB_REPORT_GENERATED. Everything printed is HTML-escaped.
 */
export async function generateReport({ pool, config, identity }, id, actor) {
  const row = await withTransaction(pool, async (client) => {
    const r = await findLabRequest(client, id);
    if (!r) throw notFound('LAB_REQUEST_NOT_FOUND');
    if (r.status !== 'AVAILABLE') {
      throw businessRule('REPORT_NOT_AVAILABLE', { params: { status: r.status }, details: { rule: 'SRS-BRL-04', status: r.status } });
    }
    await enqueueAudit(client, { actor, action: 'LAB_REPORT_GENERATED', resourceType: 'LAB_REQUEST', resourceId: id });
    return r;
  });
  const v = toLabRequest(row, { key: config.phiKey, includePhi: true });
  const validator = (await identity?.displayName(row.validated_by)) ?? row.validated_by;
  const range = v.referenceRange.low === null && v.referenceRange.high === null
    ? '—' : `${v.referenceRange.low ?? ''} – ${v.referenceRange.high ?? ''} ${v.referenceRange.unit ?? ''}`.trim();
  const line = (label, value) => `<tr><th>${escapeHtml(label)}</th><td>${value}</td></tr>`;
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Laboratory report ${escapeHtml(v.testCode)}</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;margin:2rem;color:#111}h1{font-size:1.3rem;margin:0}.clinic{margin-bottom:1.5rem}
table{border-collapse:collapse;width:100%;margin-top:1rem}th,td{border:1px solid #999;padding:.45rem .6rem;text-align:left;vertical-align:top}
th{width:30%;background:#f3f3f3}.flag{font-weight:bold;color:#b00020}footer{margin-top:2rem;font-size:.8rem;color:#555}
@media print{body{margin:1cm}}
</style></head><body>
<div class="clinic"><h1>${escapeHtml(config.clinicName)}</h1><div>${escapeHtml(config.clinicAddress)}</div></div>
<h2>Laboratory result report</h2>
<table>
${line('Patient ID', escapeHtml(v.patientId))}
${line('Test', `${escapeHtml(v.testName)} (${escapeHtml(v.testCode)})`)}
${line('Result', `${escapeHtml(v.resultValue ?? '')}${v.resultFlag && FLAG_LABEL[v.resultFlag] ? ` <span class="flag">${escapeHtml(FLAG_LABEL[v.resultFlag])}</span>` : ''}`)}
${v.resultFileUrl ? line('Attachment', escapeHtml(v.resultFileUrl)) : ''}
${line('Reference range', escapeHtml(range))}
${line('Specimen', escapeHtml(v.specimenType ?? ''))}
${line('Lab notes', escapeHtml(v.resultNotes ?? ''))}
${line('Interpreting notes', escapeHtml(v.validationNotes ?? ''))}
${line('Result entered', escapeHtml(v.resultEnteredAt))}
${line('Validated by', escapeHtml(validator))}
${line('Validated at', escapeHtml(v.validatedAt))}
</table>
<footer>Lab request ${escapeHtml(v.labRequestId)} · generated ${escapeHtml(new Date().toISOString())} · Confidential: contains patient health information.</footer>
</body></html>
`;
  return html;
}
