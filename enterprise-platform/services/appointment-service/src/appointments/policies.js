import { TOPICS } from '../events/event-bus.js';
import { enqueueNotification } from '../events/outbox.js';
import { buildReminderPayload } from '../events/payloads.js';
import { AppError } from '../http/errors.js';
import { clinicInstant } from '../time.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Same-patient / same-date duplicate check — CMP-APT-002, OD-M2-01 (DUPLICATE_SAME_DAY_MODE).
 *
 *   WARN  (default) 409 DUPLICATE_PATIENT_APPOINTMENT unless the caller resends with
 *                   confirmDuplicate: true — the overrideable warning.
 *   BLOCK           409 always.
 *
 * Counts the patient's other appointments that day that are still live or done
 * (CANCELLED / NO_SHOW are ignored). An advisory lock on (patient, date) makes the
 * check safe against two simultaneous bookings for the same patient: the second
 * waits, then sees the first once it commits. Run it inside the booking/reschedule
 * transaction after the row is written, excluding that row. Returns the existing ids
 * when a confirmed duplicate goes ahead, else [].
 */
export async function checkSameDayDuplicate(client, { patientId, appointmentDate, excludeAppointmentId = null, confirmDuplicate, mode }) {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`patient-day:${patientId}:${appointmentDate}`]);
  const { rows } = await client.query(
    `SELECT appointment_id FROM appointments
      WHERE patient_id = $1 AND appointment_date = $2 AND status NOT IN ('CANCELLED', 'NO_SHOW')
        AND ($3::uuid IS NULL OR appointment_id <> $3::uuid)
      ORDER BY created_at`,
    [patientId, appointmentDate, excludeAppointmentId],
  );
  if (!rows.length) return [];
  const existingAppointmentIds = rows.map((r) => r.appointment_id);
  if (mode === 'BLOCK' || confirmDuplicate !== true) {
    throw new AppError(409, 'DUPLICATE_PATIENT_APPOINTMENT',
      mode === 'BLOCK'
        ? 'The patient already has an appointment on this date'
        : 'The patient already has an appointment on this date; resend with confirmDuplicate: true to book anyway',
      { existingAppointmentIds, overridable: mode !== 'BLOCK' });
  }
  return existingAppointmentIds;
}

/**
 * Queues `appointment.reminder_due` for delivery 24h before the slot (FRS FR-APT-10, OD-M2-09).
 * Built now, while the request still has the caller's token for the patient lookup,
 * and held in the outbox until it falls due. Skipped when ENABLE_REMINDER_24H=false,
 * when the patient has no phone, or when the slot is less than 24h away (the booking
 * SMS already covers it). Returns whether a reminder was queued.
 */
export async function scheduleReminder(client, { appointment, patient, doctor, config, correlationId, now = new Date() }) {
  if (!config.policies.enableReminder24h || !patient || !doctor) return false;
  const dueAt = new Date(clinicInstant(appointment.appointmentDate, appointment.timeSlot, config.clinicTz).getTime() - DAY_MS);
  if (dueAt <= now) return false;
  return enqueueNotification(client, {
    topic: TOPICS.REMINDER_DUE,
    payload: buildReminderPayload({ appointment, patient, doctor, clinic: config.clinic }),
    correlationId,
    availableAt: dueAt,
    logger: { info() {} },
  });
}
