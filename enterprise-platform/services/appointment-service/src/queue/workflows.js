import { toAppointment } from '../appointments/model.js';
import { recordAudit, recordHistory } from '../audit/records.js';
import { withTransaction } from '../db/pool.js';
import { TOPICS } from '../events/event-bus.js';
import { enqueueEvent } from '../events/outbox.js';
import { buildCheckedInPayload, buildStartedPayload } from '../events/payloads.js';
import { badRequest, forbidden, notFound, validationError } from '../http/errors.js';
import { Errors, isUuid } from '../http/validate.js';
import { getScheduleConfig } from '../schedule/schedule-config.js';
import { clinicNow } from '../time.js';
import { cancelWaitingEntry, insertQueueEntry, lockDoctorDay } from './queue.js';

const UNIQUE_VIOLATION = '23505';

const appointmentNotFound = () => notFound('APPOINTMENT_NOT_FOUND', 'Appointment does not exist');
const queueEntryNotFound = () => notFound('QUEUE_ENTRY_NOT_FOUND', 'Queue entry does not exist');

/*
 * Lock order, used by every queue-changing workflow to avoid deadlocks:
 *   1. advisory lock for (doctorId, queueDate)   2. row locks (FOR UPDATE)
 */

/** Audit rows shared by check-in and walk-in (audit-and-observability.md §1). */
async function auditQueueJoin(client, { appointmentId, entry, user, isWalkIn }) {
  await recordHistory(client, { appointmentId, changeType: 'CHECKED_IN', actor: user });
  await recordAudit(client, {
    entityType: 'APPOINTMENT', entityId: appointmentId, action: 'CHECKED_IN', actor: user, details: { isWalkIn },
  });
  await recordAudit(client, {
    entityType: 'QUEUE_ENTRY', entityId: entry.queue_entry_id, action: 'QUEUE_CREATED', actor: user,
    details: { appointmentId, entryType: entry.entry_type, queueNumber: entry.queue_number, position: entry.position },
  });
}

/** PUT /api/appointments/{id}/checkin — INT-APT-03, CMP-APT-006. */
export async function checkIn(deps, appointmentId, user, token) {
  const { pool, config, patientClient, outbox, queueHub } = deps;
  if (!isUuid(appointmentId)) throw appointmentNotFound();

  const { rows: [found] } = await pool.query('SELECT * FROM appointments WHERE appointment_id = $1', [appointmentId]);
  if (!found) throw appointmentNotFound();
  // §6.3: the patient must still exist and be ACTIVE at check-in.
  await patientClient.getPatient(found.patient_id, { token });

  const today = clinicNow(config.clinicTz).date;
  const { appointment, entry } = await withTransaction(pool, async (client) => {
    await lockDoctorDay(client, found.doctor_id, found.appointment_date);
    const { rows: [row] } = await client.query(
      'SELECT * FROM appointments WHERE appointment_id = $1 FOR UPDATE', [appointmentId],
    );
    if (row.status !== 'SCHEDULED') {
      throw badRequest('INVALID_STATUS_TRANSITION', `Cannot check in an appointment that is ${row.status}`);
    }
    if (row.appointment_date !== today) {
      throw badRequest('INVALID_STATUS_TRANSITION', 'Patients can only be checked in on the day of their appointment');
    }
    const { rows: [updated] } = await client.query(
      `UPDATE appointments SET status = 'CHECKED_IN' WHERE appointment_id = $1 RETURNING *`, [appointmentId],
    );
    const queueEntry = await insertQueueEntry(client, {
      appointmentId, patientId: row.patient_id, doctorId: row.doctor_id, queueDate: row.appointment_date,
      entryType: 'APPOINTMENT', createdBy: user.userId,
    });
    await auditQueueJoin(client, { appointmentId, entry: queueEntry, user, isWalkIn: false });
    await enqueueEvent(client, {
      topic: TOPICS.CHECKED_IN,
      payload: buildCheckedInPayload({
        appointmentId, patientId: row.patient_id, doctorId: row.doctor_id, queueEntryId: queueEntry.queue_entry_id,
      }),
      correlationId: user.correlationId,
    });
    return { appointment: toAppointment(updated), entry: queueEntry };
  });

  outbox.wake();
  queueHub.notify(appointment.doctorId, entry.queue_date, 'checked_in');

  return {
    appointmentId,
    status: 'CHECKED_IN',
    queueEntryId: entry.queue_entry_id,
    queueNumber: entry.queue_number,
    queuePosition: entry.position,
    checkedInAt: entry.checked_in_at.toISOString(),
  };
}

/** POST /api/queue/walk-in — INT-APT-07 [PROPOSED], CMP-APT-007, SPEC BR-APT-05. */
export async function addWalkIn(deps, body, user, token) {
  const { pool, config, patientClient, identityClient, outbox, queueHub } = deps;
  const e = new Errors();
  const b = body && typeof body === 'object' ? body : {};
  if (!isUuid(b.patientId)) e.add('patientId', 'must be a UUID');
  if (!isUuid(b.doctorId)) e.add('doctorId', 'must be a UUID');
  if (typeof b.appointmentType !== 'string' || !b.appointmentType.trim()) e.add('appointmentType', 'is required');
  if (e.any) throw validationError(e.list);

  const patientId = b.patientId.toLowerCase();
  const doctorId = b.doctorId.toLowerCase();
  const appointmentType = b.appointmentType.trim();

  const schedule = await getScheduleConfig(pool);
  if (!schedule.appointmentTypes.includes(appointmentType)) {
    throw validationError([{ field: 'appointmentType', message: `must be one of ${schedule.appointmentTypes.join(', ')}` }]);
  }
  // BR-APT-05: walk-ins cannot create patients — they must already exist in M1.
  await patientClient.getPatient(patientId, { token });
  await identityClient.getDoctor(doctorId, { token });

  const now = clinicNow(config.clinicTz);
  const { appointment, entry } = await withTransaction(pool, async (client) => {
    await lockDoctorDay(client, doctorId, now.date);
    // Walk-ins have no booked slot, so BR-APT-01 does not apply (the unique
    // index excludes is_walk_in rows); timeSlot records the arrival time.
    const { rows: [row] } = await client.query(
      `INSERT INTO appointments
         (patient_id, doctor_id, appointment_date, time_slot, appointment_type, status, is_walk_in, booked_by)
       VALUES ($1, $2, $3, $4, $5, 'CHECKED_IN', TRUE, $6) RETURNING *`,
      [patientId, doctorId, now.date, now.time, appointmentType, user.userId],
    );
    const queueEntry = await insertQueueEntry(client, {
      appointmentId: row.appointment_id, patientId, doctorId, queueDate: now.date,
      entryType: 'WALK_IN', createdBy: user.userId,
    });
    await auditQueueJoin(client, { appointmentId: row.appointment_id, entry: queueEntry, user, isWalkIn: true });
    await enqueueEvent(client, {
      topic: TOPICS.CHECKED_IN,
      payload: buildCheckedInPayload({
        appointmentId: row.appointment_id, patientId, doctorId, queueEntryId: queueEntry.queue_entry_id,
      }),
      correlationId: user.correlationId,
    });
    return { appointment: toAppointment(row), entry: queueEntry };
  });

  outbox.wake();
  queueHub.notify(doctorId, now.date, 'walk_in');

  return {
    appointmentId: appointment.appointmentId,
    queueEntryId: entry.queue_entry_id,
    queueNumber: entry.queue_number,
    queuePosition: entry.position,
    isWalkIn: true,
    status: 'CHECKED_IN',
  };
}

/** PUT /api/queue/{queueEntryId}/call — INT-APT-08 [PROPOSED], CMP-APT-009, SPEC BR-APT-04. */
export async function callPatient(deps, queueEntryId, user) {
  const { pool, outbox, queueHub } = deps;
  if (!isUuid(queueEntryId)) throw queueEntryNotFound();

  const { rows: [found] } = await pool.query('SELECT * FROM queue_entries WHERE queue_entry_id = $1', [queueEntryId]);
  if (!found) throw queueEntryNotFound();
  if (found.doctor_id !== user.userId) throw forbidden('You can only call patients from your own queue');

  let result;
  try {
    result = await withTransaction(pool, async (client) => {
      await lockDoctorDay(client, found.doctor_id, found.queue_date);
      const { rows: [entry] } = await client.query(
        'SELECT * FROM queue_entries WHERE queue_entry_id = $1 FOR UPDATE', [queueEntryId],
      );
      if (entry.status !== 'WAITING') {
        throw badRequest('INVALID_STATUS_TRANSITION', `Queue entry is ${entry.status}, not WAITING`);
      }
      const { rows: busy } = await client.query(
        `SELECT 1 FROM queue_entries WHERE doctor_id = $1 AND queue_date = $2 AND status = 'IN_PROGRESS'`,
        [entry.doctor_id, entry.queue_date],
      );
      if (busy.length) throw anotherInProgress();

      const { rows: [called] } = await client.query(
        `UPDATE queue_entries SET status = 'IN_PROGRESS', called_at = NOW()
          WHERE queue_entry_id = $1 RETURNING *`,
        [queueEntryId],
      );
      const { rows: [appt] } = await client.query(
        `UPDATE appointments SET status = 'IN_PROGRESS' WHERE appointment_id = $1 RETURNING patient_id`,
        [entry.appointment_id],
      );
      await recordAudit(client, {
        entityType: 'QUEUE_ENTRY', entityId: queueEntryId, action: 'QUEUE_STARTED', actor: user,
        details: { appointmentId: entry.appointment_id, queueNumber: entry.queue_number },
      });
      await enqueueEvent(client, {
        topic: TOPICS.STARTED,
        payload: buildStartedPayload({
          appointmentId: called.appointment_id, patientId: appt.patient_id, doctorId: called.doctor_id,
          queueEntryId, calledAt: called.called_at.toISOString(),
        }),
        correlationId: user.correlationId,
      });
      return { called, patientId: appt.patient_id };
    });
  } catch (err) {
    // Backstop: the partial unique index enforces BR-APT-04 even if the check above were bypassed.
    if (err.code === UNIQUE_VIOLATION) throw anotherInProgress();
    throw err;
  }

  const { called, patientId } = result;
  const calledAt = called.called_at.toISOString();
  outbox.wake();
  queueHub.notify(called.doctor_id, called.queue_date, 'called');

  return { queueEntryId, status: 'IN_PROGRESS', appointmentId: called.appointment_id, patientId, calledAt };
}

/**
 * PUT /api/queue/{queueEntryId}/cancel — CMP-APT-010 (FRS FR-APT-09), SPEC BR-APT-09.
 * Only WAITING entries can be cancelled. The entry leaves the live queue but stays in
 * the day's history; everyone behind it moves forward one place.
 * The linked appointment is NOT changed: what should happen to it is an open
 * decision (see docs/06-decisions/open-decisions.md, "queue cancel → appointment").
 */
export async function cancelQueueEntry(deps, queueEntryId, user) {
  const { pool, queueHub } = deps;
  if (!isUuid(queueEntryId)) throw queueEntryNotFound();

  const { rows: [found] } = await pool.query('SELECT * FROM queue_entries WHERE queue_entry_id = $1', [queueEntryId]);
  if (!found) throw queueEntryNotFound();

  const cancelled = await withTransaction(pool, async (client) => {
    await lockDoctorDay(client, found.doctor_id, found.queue_date);
    const { rows: [entry] } = await client.query(
      'SELECT * FROM queue_entries WHERE queue_entry_id = $1 FOR UPDATE', [queueEntryId],
    );
    if (entry.status !== 'WAITING') {
      throw badRequest('INVALID_STATUS_TRANSITION', `Only WAITING queue entries can be cancelled (this one is ${entry.status})`);
    }
    const row = await cancelWaitingEntry(client, entry);
    await recordAudit(client, {
      entityType: 'QUEUE_ENTRY', entityId: queueEntryId, action: 'QUEUE_CANCELLED', actor: user,
      details: { appointmentId: entry.appointment_id, queueNumber: entry.queue_number, position: entry.position },
    });
    return row;
  });

  queueHub.notify(cancelled.doctor_id, cancelled.queue_date, 'cancelled');
  return {
    queueEntryId,
    status: 'CANCELLED',
    appointmentId: cancelled.appointment_id,
    queueNumber: cancelled.queue_number,
    cancelledAt: cancelled.updated_at.toISOString(),
  };
}

function anotherInProgress() {
  return badRequest('ANOTHER_IN_PROGRESS', 'Doctor already has another patient IN_PROGRESS — complete that encounter first');
}
