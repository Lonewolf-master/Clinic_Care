import { recordAudit, recordHistory } from '../audit/records.js';
import { withTransaction } from '../db/pool.js';
import { TOPICS } from '../events/event-bus.js';
import { enqueueNotification } from '../events/outbox.js';
import { buildBookedPayload } from '../events/payloads.js';
import { badRequest, validationError } from '../http/errors.js';
import { Errors, isDate, isTime, isUuid, toMinutes } from '../http/validate.js';
import { getScheduleConfig } from '../schedule/schedule-config.js';
import { clinicNow, weekdayOf } from '../time.js';
import { toAppointment } from './model.js';
import { checkSameDayDuplicate, scheduleReminder } from './policies.js';

const UNIQUE_VIOLATION = '23505';
export const SLOT_UNAVAILABLE_MESSAGE = 'Doctor has an existing appointment at this time slot';

/** Shape checks for the INT-APT-01 request body. */
function validateBookingBody(body) {
  const e = new Errors();
  const b = body && typeof body === 'object' ? body : {};
  if (!isUuid(b.patientId)) e.add('patientId', 'must be a UUID');
  if (!isUuid(b.doctorId)) e.add('doctorId', 'must be a UUID');
  if (!isDate(b.appointmentDate)) e.add('appointmentDate', 'must be a valid YYYY-MM-DD date');
  if (!isTime(b.timeSlot)) e.add('timeSlot', 'must be HH:MM (24h)');
  if (typeof b.appointmentType !== 'string' || !b.appointmentType.trim()) {
    e.add('appointmentType', 'is required');
  }
  if (b.reason != null && (typeof b.reason !== 'string' || b.reason.length > 500)) {
    e.add('reason', 'must be text of at most 500 characters');
  }
  if (b.confirmDuplicate != null && typeof b.confirmDuplicate !== 'boolean') e.add('confirmDuplicate', 'must be true or false');
  if (e.any) throw validationError(e.list);
  return {
    confirmDuplicate: b.confirmDuplicate === true,
    patientId: b.patientId.toLowerCase(),
    doctorId: b.doctorId.toLowerCase(),
    appointmentDate: b.appointmentDate,
    timeSlot: b.timeSlot,
    appointmentType: b.appointmentType.trim(),
    reason: typeof b.reason === 'string' && b.reason.trim() ? b.reason.trim() : null,
  };
}

/** BR-APT-02: not in the past, not a blocked date. */
export function checkBookableDate(appointmentDate, schedule, today) {
  if (appointmentDate < today) {
    throw badRequest('BLOCKED_DATE', 'appointmentDate is in the past');
  }
  if (schedule.blockedDates.includes(appointmentDate)) {
    throw badRequest('BLOCKED_DATE', 'appointmentDate is a configured holiday or closure date');
  }
}

/**
 * INVALID_SLOT checks: a working day, inside working hours, on a slot
 * boundary counted from startTime, not overlapping a break, and (for today)
 * not already passed.
 */
export function checkValidSlot({ appointmentDate, timeSlot }, schedule, now) {
  const invalid = (why) => badRequest('INVALID_SLOT', `timeSlot is not a valid slot: ${why}`);
  if (!schedule.workingDays.includes(weekdayOf(appointmentDate))) throw invalid('the clinic is closed that day');

  const start = toMinutes(timeSlot);
  const end = start + schedule.slotDurationMin;
  const open = toMinutes(schedule.startTime);
  const close = toMinutes(schedule.endTime);
  if (start < open || end > close) throw invalid('outside working hours');
  if ((start - open) % schedule.slotDurationMin !== 0) throw invalid('not on a slot boundary');

  const inBreak = schedule.breakPeriods.some((p) => start < toMinutes(p.to) && end > toMinutes(p.from));
  if (inBreak) throw invalid('falls in a break period');

  if (appointmentDate === now.date && timeSlot <= now.time) throw invalid('the time has already passed');
}

export function checkAppointmentType(appointmentType, schedule) {
  if (!schedule.appointmentTypes.includes(appointmentType)) {
    throw validationError([{ field: 'appointmentType', message: `must be one of ${schedule.appointmentTypes.join(', ')}` }]);
  }
}

/**
 * POST /api/appointments — INT-APT-01, FR-APT-01, BR-APT-01, BR-APT-02.
 * Validation order follows procedures.md Step 4.
 */
export async function bookAppointment(deps, body, user, token) {
  const { pool, config, patientClient, identityClient, outbox } = deps;
  const input = validateBookingBody(body);
  const schedule = await getScheduleConfig(pool);
  const now = clinicNow(config.clinicTz);

  checkBookableDate(input.appointmentDate, schedule, now.date);
  checkValidSlot(input, schedule, now);
  checkAppointmentType(input.appointmentType, schedule);
  const patient = await patientClient.getPatient(input.patientId, { token });
  const doctor = await identityClient.getDoctor(input.doctorId, { token });

  let row;
  try {
    row = await withTransaction(pool, async (client) => {
      // The partial unique index uq_appointments_doctor_slot_active is the
      // conflict check: it is atomic, so concurrent bookings cannot both win.
      const { rows: [inserted] } = await client.query(
        `INSERT INTO appointments
           (patient_id, doctor_id, appointment_date, time_slot, appointment_type, reason, status, is_walk_in, booked_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'SCHEDULED', FALSE, $7)
         RETURNING *`,
        [input.patientId, input.doctorId, input.appointmentDate, input.timeSlot,
          input.appointmentType, input.reason, user.userId],
      );
      const appointmentId = inserted.appointment_id;
      // After the insert, so a slot clash (hard error) is reported before the overridable duplicate warning.
      const duplicates = await checkSameDayDuplicate(client, {
        patientId: input.patientId, appointmentDate: input.appointmentDate, excludeAppointmentId: appointmentId,
        confirmDuplicate: input.confirmDuplicate, mode: config.policies.duplicateSameDayMode,
      });
      await recordHistory(client, {
        appointmentId, changeType: 'BOOKED', actor: user, newDate: input.appointmentDate, newTime: input.timeSlot,
      });
      await recordAudit(client, {
        entityType: 'APPOINTMENT', entityId: appointmentId, action: 'BOOKED', actor: user,
        details: {
          doctorId: input.doctorId, appointmentDate: input.appointmentDate, timeSlot: input.timeSlot,
          ...(duplicates.length ? { duplicateConfirmed: true, existingAppointmentIds: duplicates } : {}),
        },
      });
      const appointment = toAppointment(inserted);
      await enqueueNotification(client, {
        topic: TOPICS.BOOKED,
        payload: buildBookedPayload({ appointment, patient, doctor, clinic: config.clinic }),
        correlationId: user.correlationId,
      });
      await scheduleReminder(client, { appointment, patient, doctor, config, correlationId: user.correlationId });
      return inserted;
    });
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) throw badRequest('SLOT_UNAVAILABLE', SLOT_UNAVAILABLE_MESSAGE);
    throw err;
  }

  outbox.wake();
  return toAppointment(row);
}
