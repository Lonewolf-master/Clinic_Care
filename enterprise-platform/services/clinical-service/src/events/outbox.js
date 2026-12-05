/**
 * Transactional outbox, write side (SRS-INT-25..29, AGENTS.md §8.9). Call with the transaction
 * client of the change the event describes, so both commit or neither does. Delivery is done by the
 * dispatcher (next batch); until then rows wait as PENDING and nothing is lost.
 */
import { open, seal } from '../crypto/secret-box.js';

export const EVENT_SOURCE = 'clinical-svc';

/**
 * Events that carry clinical text (lab clinicalNotes, prescription notes) are stored sealed with the PHI
 * key ({ sealed }) so the outbox table never holds PHI in clear; the dispatcher opens them when sending.
 */
export const openPayload = (payload, key) => (payload && typeof payload.sealed === 'string' ? JSON.parse(open(key, payload.sealed)) : payload);

export async function enqueueEvent(client, { eventType, payload, correlationId = null, sealKey = null }) {
  const { rows: [row] } = await client.query(
    `INSERT INTO outbox_events (event_type, correlation_id, payload) VALUES ($1, $2, $3) RETURNING outbox_id`,
    [eventType, correlationId, JSON.stringify(sealKey ? { sealed: seal(sealKey, JSON.stringify(payload)) } : payload)],
  );
  return row.outbox_id;
}

/**
 * Audit entry for identity-svc (POST /api/v1/internal/audit-logs, NFR-SEC-03), queued in the same
 * transaction. `details` must be PHI-free. The outbox id becomes the entry's eventId (idempotent append).
 */
export function enqueueAudit(client, { actor, action, resourceType, resourceId = null, outcome = 'SUCCESS', details = null }) {
  return enqueueEvent(client, {
    eventType: 'audit.recorded.v1',
    correlationId: actor.correlationId ?? null,
    payload: {
      userId: actor.userId, role: actor.role, action, resourceType, resourceId,
      sourceIp: actor.sourceIp ?? 'unknown', outcome, details,
    },
  });
}
