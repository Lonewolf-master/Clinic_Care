/**
 * Append-only business records (audit-and-observability.md §1, OD-M2-17):
 *   audit_logs          — compliance trail for every significant change
 *   appointment_history — per-appointment timeline, incl. old/new slot on reschedule (CMP-APT-003)
 *
 * Both are written inside the caller's transaction, so a change and its record
 * commit or roll back together. Rows are never updated or deleted.
 * `details` must hold IDs, codes and slots only — never names, phones or visit reasons (SRS-SEC-12).
 */

/** Actor used when another service (not a logged-in user) causes the change, e.g. encounter.finalised. */
export const SYSTEM_ROLE = 'System';

export async function recordAudit(client, { entityType, entityId, action, actor, details = {} }) {
  await client.query(
    `INSERT INTO audit_logs (entity_type, entity_id, action, actor_id, actor_role, correlation_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [entityType, entityId, action, actor.userId, actor.role ?? null, actor.correlationId ?? null, JSON.stringify(details)],
  );
}

export async function recordHistory(client, {
  appointmentId, changeType, actor, oldDate = null, oldTime = null, newDate = null, newTime = null, reason = null,
}) {
  await client.query(
    `INSERT INTO appointment_history
       (appointment_id, change_type, old_appointment_date, old_time_slot, new_appointment_date, new_time_slot,
        reason, changed_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [appointmentId, changeType, oldDate, oldTime, newDate, newTime, reason, actor.userId],
  );
}
