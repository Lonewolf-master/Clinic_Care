import { withTransaction } from '../db/pool.js';
import { TOPICS, publishInBackground, publishNotification } from '../events/event-bus.js';
import { buildCancelledPayload, buildCompletedPayload } from '../events/payloads.js';
import { badRequest, notFound, validationError } from '../http/errors.js';
import { isUuid, toHHMM } from '../http/validate.js';
import { lockDoctorDay } from '../queue/queue.js';
import { hasPassed } from '../time.js';
import { CANCELLATION_REASONS, toAppointment } from './model.js';

const appointmentNotFound = () => notFound('APPOINTMENT_NOT_FOUND', 'Appointment does not exist');
const CANCELLABLE = ['SCHEDULED', 'CHECKED_IN'];

async function findAppointment(pool, appointmentId) {
  if (!isUuid(appointmentId)) throw appointmentNotFound();
  const { rows: [row] } = await pool.query('SELECT * FROM appointments WHERE appointment_id = $1', [appointmentId]);
  if (!row) throw appointmentNotFound();
  return row;
}

async function audit(client, { entityType, entityId, action, actorId, details }) {
  await client.query(
    `INSERT INTO audit_logs (entity_type, entity_id, action, actor_id, details) VALUES ($1, $2, $3, $4, $5)`,
    [entityType, entityId, action, actorId, JSON.stringify(details ?? {})],
  );
}

/**
 * PUT /api/appointments/{id}/cancel — INT-APT-05 [PROPOSED], FR-APT-04,
 * BR-APT-03 (no cancelling IN_PROGRESS), BR-APT-06 (reason mandatory),
 * BR-APT-09 (queue closes the gap).
 */
export async function cancelAppointment(deps, appointmentId, body, user, token) {
  const { pool, eventBus, queueHub } = deps;
  const reason = body?.cancellationReason;
  if (!CANCELLATION_REASONS.includes(reason)) {
    throw badRequest('MISSING_REASON', `cancellationReason is required and must be one of ${CANCELLATION_REASONS.join(', ')}`);
  }
  const found = await findAppointment(pool, appointmentId);

  const { appointment, cancelledEntry } = await withTransaction(pool, async (client) => {
    await lockDoctorDay(client, found.doctor_id, found.appointment_date);
    const { rows: [row] } = await client.query(
      'SELECT * FROM appointments WHERE appointment_id = $1 FOR UPDATE', [appointmentId],
    );
    if (!CANCELLABLE.includes(row.status)) {
      throw badRequest('INVALID_STATUS_TRANSITION', `Cannot cancel an appointment that is ${row.status}`);
    }
    const { rows: [updated] } = await client.query(
      `UPDATE appointments SET status = 'CANCELLED', cancellation_reason = $2
        WHERE appointment_id = $1 RETURNING *`,
      [appointmentId, reason],
    );

    let entry = null;
    if (row.status === 'CHECKED_IN') {
      ({ rows: [entry] } = await client.query(
        `UPDATE queue_entries SET status = 'CANCELLED'
          WHERE appointment_id = $1 AND status = 'WAITING' RETURNING *`,
        [appointmentId],
      ));
      if (entry) {
        // BR-APT-09: everyone behind the cancelled patient moves forward one place.
        await client.query(
          `UPDATE queue_entries SET position = position - 1
            WHERE doctor_id = $1 AND queue_date = $2 AND status <> 'CANCELLED' AND position > $3`,
          [entry.doctor_id, entry.queue_date, entry.position],
        );
      }
    }

    await audit(client, {
      entityType: 'APPOINTMENT', entityId: appointmentId, action: 'CANCELLED', actorId: user.userId,
      details: { previousStatus: row.status, cancellationReason: reason },
    });
    return { appointment: toAppointment(updated), cancelledEntry: entry };
  });

  if (cancelledEntry) queueHub.notify(cancelledEntry.doctor_id, cancelledEntry.queue_date, 'cancelled');
  publishCancelled(deps, appointment, token);

  return {
    appointmentId,
    status: 'CANCELLED',
    cancellationReason: reason,
    cancelledAt: appointment.updatedAt,
  };
}

/**
 * Looks up the phone and doctor name after the response has gone, so a slow
 * Patient/Identity Service cannot delay the cancellation. If the lookup fails
 * the patient counts as having no phone and nothing is sent.
 */
function publishCancelled({ patientClient, identityClient, eventBus, config }, appointment, token) {
  const lookups = Promise.all([
    patientClient.getPatient(appointment.patientId, { token }).catch(() => null),
    identityClient.getDoctor(appointment.doctorId, { token }).catch(() => null),
  ]);
  lookups.then(([patient, doctor]) => publishNotification(
    eventBus, TOPICS.CANCELLED, buildCancelledPayload({ appointment, patient, doctor, clinic: config.clinic }),
  ));
}

/** PUT /api/appointments/{id}/no-show — INT-APT-06 [PROPOSED], FR-APT-05, BR-APT-07. */
export async function markNoShow(deps, appointmentId, user) {
  const { pool, config } = deps;
  const found = await findAppointment(pool, appointmentId);
  if (found.status !== 'SCHEDULED') {
    throw badRequest('INVALID_STATUS_TRANSITION', `Only SCHEDULED appointments can be marked no-show (this one is ${found.status})`);
  }
  if (!hasPassed(found.appointment_date, toHHMM(found.time_slot), config.clinicTz)) {
    throw badRequest('APPOINTMENT_IN_FUTURE', 'The appointment date and time slot have not passed yet');
  }

  const updated = await withTransaction(pool, async (client) => {
    const { rows: [row] } = await client.query(
      `UPDATE appointments SET status = 'NO_SHOW'
        WHERE appointment_id = $1 AND status = 'SCHEDULED' RETURNING *`,
      [appointmentId],
    );
    if (!row) throw badRequest('INVALID_STATUS_TRANSITION', 'Appointment status changed; it is no longer SCHEDULED');
    await audit(client, {
      entityType: 'APPOINTMENT', entityId: appointmentId, action: 'NO_SHOW', actorId: user.userId,
      details: { appointmentDate: row.appointment_date, timeSlot: toHHMM(row.time_slot) },
    });
    return row;
  });

  return { appointmentId, status: 'NO_SHOW', recordedAt: updated.updated_at.toISOString() };
}

/**
 * Consumes `encounter.finalised` from the Clinical Service (§6.2): marks the
 * appointment and its queue entry COMPLETED and reports wait/consult times
 * (seconds) to the Reporting Service. Safe to receive more than once.
 */
export async function finaliseEncounter(deps, payload) {
  const { pool, eventBus, queueHub } = deps;
  const { appointmentId, encounterId, finalisedAt } = payload ?? {};
  const errors = [];
  if (!isUuid(appointmentId)) errors.push({ field: 'appointmentId', message: 'must be a UUID' });
  if (typeof encounterId !== 'string' || !encounterId) errors.push({ field: 'encounterId', message: 'is required' });
  if (typeof finalisedAt !== 'string' || Number.isNaN(Date.parse(finalisedAt))) {
    errors.push({ field: 'finalisedAt', message: 'must be an ISO 8601 timestamp' });
  }
  if (errors.length) throw validationError(errors);

  const found = await findAppointment(pool, appointmentId);
  if (found.status === 'COMPLETED') return { appointmentId, status: 'COMPLETED', alreadyCompleted: true };

  const result = await withTransaction(pool, async (client) => {
    await lockDoctorDay(client, found.doctor_id, found.appointment_date);
    const { rows: [row] } = await client.query(
      'SELECT * FROM appointments WHERE appointment_id = $1 FOR UPDATE', [appointmentId],
    );
    if (row.status === 'COMPLETED') return null;
    if (row.status !== 'IN_PROGRESS') {
      throw badRequest('INVALID_STATUS_TRANSITION', `Cannot complete an appointment that is ${row.status}`);
    }
    await client.query(`UPDATE appointments SET status = 'COMPLETED' WHERE appointment_id = $1`, [appointmentId]);
    const { rows: [entry] } = await client.query(
      `UPDATE queue_entries SET status = 'COMPLETED', completed_at = $2
        WHERE appointment_id = $1 AND status = 'IN_PROGRESS' RETURNING *`,
      [appointmentId, finalisedAt],
    );
    await audit(client, {
      entityType: 'APPOINTMENT', entityId: appointmentId, action: 'COMPLETED',
      actorId: found.doctor_id, details: { encounterId },
    });
    return entry;
  });
  if (result === null) return { appointmentId, status: 'COMPLETED', alreadyCompleted: true };

  const entry = result;
  const seconds = (a, b) => (a && b ? Math.max(0, Math.round((b.getTime() - a.getTime()) / 1000)) : null);
  const waitTime = seconds(entry?.checked_in_at, entry?.called_at);
  const duration = seconds(entry?.called_at, entry?.completed_at);

  publishInBackground(eventBus, TOPICS.COMPLETED, buildCompletedPayload({ appointmentId, duration, waitTime }));
  if (entry) queueHub.notify(entry.doctor_id, entry.queue_date, 'completed');

  return { appointmentId, status: 'COMPLETED', waitTime, duration };
}
