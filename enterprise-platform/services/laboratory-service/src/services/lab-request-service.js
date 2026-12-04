import { ROLES } from '../auth/roles.js';
import { encryptPhi } from '../crypto/phi.js';
import { withTransaction } from '../db/pool.js';
import { enqueueAudit } from '../events/outbox.js';
import { AppError, FieldErrors, businessRule, notFound } from '../http/errors.js';
import { toLabRequest, toLabRequestSummary } from '../models/lab-request.js';
import { NOW, findLabRequest, insertLabRequest, listLabRequests as listRows, updateLabRequest } from '../repositories/lab-request-repository.js';
import { findTest } from '../repositories/test-repository.js';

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
