import { encryptPhi } from '../crypto/phi.js';
import { withTransaction } from '../db/pool.js';
import { enqueueAudit, enqueueEvent } from '../events/outbox.js';
import { FieldErrors, businessRule } from '../http/errors.js';
import { toLabRequest, toPrescription, toReferral } from '../models/orders.js';
import { insertLabRequest, insertPrescription, insertReferral, listOrders, markLabResultAvailable } from '../repositories/order-repository.js';
import { openEncounterForWrite } from './encounter-service.js';

/**
 * INT-CLN-03 / FR-CLN-05. Saved with the encounter locked OPEN; prescription.created.v1 to pharmacy-svc is
 * queued in the same transaction (at-least-once, deduplicated there by eventId). Item notes may be clinical
 * text, so the queued payload is sealed.
 */
export async function createPrescription({ pool, config }, encounterId, items, actor) {
  return withTransaction(pool, async (client) => {
    const enc = await openEncounterForWrite(client, encounterId);
    const row = await insertPrescription(client, { encounterId, patientId: enc.patient_id, prescribedBy: actor.userId, items });
    const p = toPrescription(row);
    await enqueueEvent(client, {
      eventType: 'prescription.created.v1', correlationId: actor.correlationId ?? null, sealKey: config.phiKey,
      payload: { prescriptionId: p.prescriptionId, encounterId, patientId: p.patientId, prescribedBy: p.prescribedBy, prescribedAt: p.prescribedAt, items },
    });
    await enqueueAudit(client, {
      actor, action: 'PRESCRIPTION_CREATED', resourceType: 'PRESCRIPTION', resourceId: p.prescriptionId,
      details: { encounterId, patientId: p.patientId, itemCount: items.length },
    });
    return p;
  });
}

/**
 * INT-CLN-04 / FR-CLN-06. The test is confirmed in the laboratory catalogue first (unknown → 422,
 * withdrawn → 422, laboratory-svc down → 503) and its catalogue name is stored. Without
 * LABORATORY_SVC_URL the request's testName is required and used as given.
 */
export async function createLabRequest({ pool, config, labCatalogue }, encounterId, input, actor, ctx) {
  const test = labCatalogue ? await labCatalogue.findTest(input.testId, ctx) : undefined;
  if (test === null) throw businessRule('UNKNOWN_LAB_TEST', { details: { reason: 'UNKNOWN_LAB_TEST', testId: input.testId } });
  if (test && !test.isActive) throw businessRule('LAB_TEST_INACTIVE', { details: { reason: 'LAB_TEST_INACTIVE', testId: input.testId } });
  const testName = test?.testName ?? input.testName;
  if (!testName) {
    const e = new FieldErrors();
    e.add('testName', 'REQUIRED');
    e.throwIfAny();
  }
  return withTransaction(pool, async (client) => {
    const enc = await openEncounterForWrite(client, encounterId);
    const row = await insertLabRequest(client, {
      encounterId, patientId: enc.patient_id, requestedBy: actor.userId, testId: input.testId, testName,
      urgency: input.urgency, clinicalNotes: encryptPhi(config.phiKey, input.clinicalNotes),
    });
    const lr = toLabRequest(row, config.phiKey);
    await enqueueEvent(client, {
      eventType: 'lab.request.created.v1', correlationId: actor.correlationId ?? null, sealKey: config.phiKey,
      payload: {
        labRequestId: lr.labRequestId, encounterId, patientId: lr.patientId, requestedBy: lr.requestedBy, requestedAt: lr.requestedAt,
        testId: lr.testId, testName, urgency: lr.urgency, ...(lr.clinicalNotes ? { clinicalNotes: lr.clinicalNotes } : {}),
      },
    });
    await enqueueAudit(client, {
      actor, action: 'LAB_REQUEST_CREATED', resourceType: 'LAB_REQUEST', resourceId: lr.labRequestId,
      details: { encounterId, patientId: lr.patientId, testId: lr.testId, urgency: lr.urgency, testVerified: Boolean(test) },
    });
    return lr;
  });
}

/** FR-CLN-07. Reason and notes are clinical text: encrypted at rest, never audited. */
export async function createReferral({ pool, config }, encounterId, input, actor) {
  return withTransaction(pool, async (client) => {
    await openEncounterForWrite(client, encounterId);
    const row = await insertReferral(client, {
      encounterId, referredTo: input.referredTo, urgency: input.urgency, createdBy: actor.userId,
      reason: encryptPhi(config.phiKey, input.reason), notes: encryptPhi(config.phiKey, input.notes),
    });
    await enqueueAudit(client, {
      actor, action: 'REFERRAL_CREATED', resourceType: 'REFERRAL', resourceId: row.referral_id, details: { encounterId, urgency: row.urgency },
    });
    return toReferral(row, config.phiKey);
  });
}

/**
 * lab.result.validated.v1 consumer (events.md, FR-CLN-08). Applied once per eventId; marks the lab request
 * AVAILABLE (also on a finalized encounter: results arrive after the visit). The values stay in
 * laboratory-svc, where the doctor reads them. An unknown labRequestId is acknowledged and ignored
 * (the request came from somewhere else), so the producer does not retry forever.
 */
export async function receiveLabResult({ pool }, { eventId, eventType, data }) {
  return withTransaction(pool, async (client) => {
    const { rowCount } = await client.query(
      'INSERT INTO processed_events (event_id, event_type) VALUES ($1, $2) ON CONFLICT DO NOTHING', [eventId, eventType],
    );
    if (!rowCount) return { applied: false, duplicate: true };
    const row = await markLabResultAvailable(client, data);
    return { applied: Boolean(row), duplicate: false, ...(row ? {} : { ignored: 'UNKNOWN_OR_ALREADY_AVAILABLE' }) };
  });
}

/** Encounter view extras: orders on the encounter (FR-CLN-05..08). */
export async function encounterOrders(client, row, key) {
  const o = await listOrders(client, row.encounter_id);
  return {
    prescriptions: o.prescriptions.map(toPrescription),
    labRequests: o.labRequests.map((r) => toLabRequest(r, key)),
    referrals: o.referrals.map((r) => toReferral(r, key)),
  };
}
