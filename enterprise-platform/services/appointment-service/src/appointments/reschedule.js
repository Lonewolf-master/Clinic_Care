import { recordAudit, recordHistory } from '../audit/records.js';
import { ROLES } from '../auth/permissions.js';
import { withTransaction } from '../db/pool.js';
import { TOPICS } from '../events/event-bus.js';
import { enqueueNotification, supersedeReminder } from '../events/outbox.js';
import { buildRescheduledPayload } from '../events/payloads.js';
import { badRequest, forbidden, notFound, validationError } from '../http/errors.js';
import { Errors, isDate, isTime, isUuid, toHHMM } from '../http/validate.js';
import { getScheduleConfig } from '../schedule/schedule-config.js';
import { clinicNow } from '../time.js';
import { SLOT_UNAVAILABLE_MESSAGE, checkBookableDate, checkValidSlot } from './booking.js';
import { toAppointment } from './model.js';
import { checkSameDayDuplicate, scheduleReminder } from './policies.js';

const UNIQUE_VIOLATION = '23505';
const appointmentNotFound = () => notFound('APPOINTMENT_NOT_FOUND', 'Appointment does not exist');

function validateRescheduleBody(body) {
  const e = new Errors();
  const b = body && typeof body === 'object' ? body : {};
  if (!isDate(b.appointmentDate)) e.add('appointmentDate', 'must be a valid YYYY-MM-DD date');
  if (!isTime(b.timeSlot)) e.add('timeSlot', 'must be HH:MM (24h)');
  if (b.reason != null && (typeof b.reason !== 'string' || b.reason.length > 500)) {
    e.add('reason', 'must be text of at most 500 characters');
  }
  if (b.confirmDuplicate != null && typeof b.confirmDuplicate !== 'boolean') e.add('confirmDuplicate', 'must be true or false');
  if (e.any) throw validationError(e.list);
  return {
    confirmDuplicate: b.confirmDuplicate === true,
    appointmentDate: b.appointmentDate,
    timeSlot: b.timeSlot,
    reason: typeof b.reason === 'string' && b.reason.trim() ? b.reason.trim() : null,
  };
}

/**
 * PUT /api/appointments/{id}/reschedule — CMP-APT-003 (FRS FR-APT-03), SRS FR-NOT-01. [PROPOSED route, api.md §3]
 *
 * Moves a SCHEDULED appointment to a new date/slot, validated exactly like a booking
 * (CMP-APT-002: past/blocked date, working day/hours, breaks, slot boundary, doctor conflict).
 * The old and new slot, actor and time go to appointment_history; the slot change
 * is a single UPDATE guarded by uq_appointments_doctor_slot_active, so a concurrent
 * booking of the target slot cannot also succeed. Same doctor only — CMP-APT-003
 * covers date/time; changing doctor is not in the approved requirement.
 * CHECKED_IN appointments are not reschedulable (workflows.md §2 leaves it to policy).
 */
export async function rescheduleAppointment(deps, appointmentId, body, user, token) {
  const { pool, config, patientClient, identityClient, outbox } = deps;
  if (!isUuid(appointmentId)) throw appointmentNotFound();
  const input = validateRescheduleBody(body);

  const { rows: [found] } = await pool.query('SELECT * FROM appointments WHERE appointment_id = $1', [appointmentId]);
  if (!found) throw appointmentNotFound();
  if (found.status !== 'SCHEDULED') {
    throw badRequest('INVALID_STATUS_TRANSITION', `Only SCHEDULED appointments can be rescheduled (this one is ${found.status})`);
  }
  if (found.appointment_date === input.appointmentDate && toHHMM(found.time_slot) === input.timeSlot) {
    throw validationError([{ field: 'timeSlot', message: 'is the same as the current date and time slot' }]);
  }

  const schedule = await getScheduleConfig(pool);
  const now = clinicNow(config.clinicTz);
  checkBookableDate(input.appointmentDate, schedule, now.date);
  checkValidSlot(input, schedule, now);
  // integrations.md §1: patient and doctor are re-validated on reschedule.
  const patient = await patientClient.getPatient(found.patient_id, { token });
  const doctor = await identityClient.getDoctor(found.doctor_id, { token });

  let result;
  try {
    result = await withTransaction(pool, async (client) => {
      const { rows: [row] } = await client.query(
        'SELECT * FROM appointments WHERE appointment_id = $1 FOR UPDATE', [appointmentId],
      );
      if (row.status !== 'SCHEDULED') {
        throw badRequest('INVALID_STATUS_TRANSITION', `Only SCHEDULED appointments can be rescheduled (this one is ${row.status})`);
      }
      const old = { date: row.appointment_date, time: toHHMM(row.time_slot) };
      const { rows: [updated] } = await client.query(
        `UPDATE appointments SET appointment_date = $2, time_slot = $3
          WHERE appointment_id = $1 RETURNING *`,
        [appointmentId, input.appointmentDate, input.timeSlot],
      );
      // CMP-APT-002 applies to the new date too; checked after the update so a slot clash wins.
      const duplicates = await checkSameDayDuplicate(client, {
        patientId: row.patient_id, appointmentDate: input.appointmentDate, excludeAppointmentId: appointmentId,
        confirmDuplicate: input.confirmDuplicate, mode: config.policies.duplicateSameDayMode,
      });
      await recordHistory(client, {
        appointmentId, changeType: 'RESCHEDULED', actor: user, reason: input.reason,
        oldDate: old.date, oldTime: old.time, newDate: input.appointmentDate, newTime: input.timeSlot,
      });
      await recordAudit(client, {
        entityType: 'APPOINTMENT', entityId: appointmentId, action: 'RESCHEDULED', actor: user,
        details: {
          oldAppointmentDate: old.date, oldTimeSlot: old.time,
          newAppointmentDate: input.appointmentDate, newTimeSlot: input.timeSlot,
          ...(duplicates.length ? { duplicateConfirmed: true, existingAppointmentIds: duplicates } : {}),
        },
      });
      const appointment = toAppointment(updated);
      await enqueueNotification(client, {
        topic: TOPICS.RESCHEDULED,
        payload: buildRescheduledPayload({ appointment, old, patient, doctor, clinic: config.clinic }),
        correlationId: user.correlationId,
      });
      // The old slot's reminder no longer applies; queue one for the new slot.
      await supersedeReminder(client, appointmentId);
      await scheduleReminder(client, { appointment, patient, doctor, config, correlationId: user.correlationId });
      return { appointment, old };
    });
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) throw badRequest('SLOT_UNAVAILABLE', SLOT_UNAVAILABLE_MESSAGE);
    throw err;
  }

  const { appointment, old } = result;
  outbox.wake();

  return {
    appointmentId,
    status: appointment.status,
    appointmentDate: appointment.appointmentDate,
    timeSlot: appointment.timeSlot,
    previousAppointmentDate: old.date,
    previousTimeSlot: old.time,
    rescheduledAt: appointment.updatedAt,
  };
}

/**
 * GET /api/appointments/{id}/history — CMP-APT-003, OD-M2-17. [PROPOSED route, api.md §3]
 * Oldest first. A Doctor may read only appointments assigned to them (SRS-SEC-04).
 */
export async function getAppointmentHistory({ pool }, appointmentId, user) {
  if (!isUuid(appointmentId)) throw appointmentNotFound();
  const { rows: [appt] } = await pool.query(
    'SELECT doctor_id FROM appointments WHERE appointment_id = $1', [appointmentId],
  );
  if (!appt) throw appointmentNotFound();
  if (user.role === ROLES.DOCTOR && appt.doctor_id !== user.userId) {
    throw forbidden('Doctors can only view the history of their own appointments');
  }
  const { rows } = await pool.query(
    `SELECT * FROM appointment_history WHERE appointment_id = $1 ORDER BY changed_at, history_id`,
    [appointmentId],
  );
  return rows.map((r) => ({
    historyId: r.history_id,
    changeType: r.change_type,
    oldAppointmentDate: r.old_appointment_date,
    oldTimeSlot: r.old_time_slot ? toHHMM(r.old_time_slot) : null,
    newAppointmentDate: r.new_appointment_date,
    newTimeSlot: r.new_time_slot ? toHHMM(r.new_time_slot) : null,
    reason: r.reason,
    changedBy: r.changed_by,
    changedAt: r.changed_at.toISOString(),
  }));
}
