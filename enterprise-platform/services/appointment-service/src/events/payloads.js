/**
 * Event payload builders — CC-M2-SPEC-v1.0 §6.1.
 *
 * BR-APT-08 / SRS-SEC-13: notification (SMS) payloads may only carry
 * appointment logistics. Every builder copies an explicit allow-list of
 * fields, so `reason`, diagnoses, notes or medications can never leak in,
 * whatever the caller passes.
 */

/** Fields allowed in payloads that reach the Notification Service. */
export const NOTIFICATION_ALLOWED_FIELDS = Object.freeze([
  'appointmentId',
  'patientId',
  'patientName',
  'patientPhone',
  'doctorName',
  'appointmentDate',
  'timeSlot',
  'clinicName',
  'clinicPhone',
  'cancellationReason',
]);

function pick(source, fields) {
  const out = {};
  for (const f of fields) if (source[f] !== undefined) out[f] = source[f];
  return out;
}

function notificationPayload(fields, extraAllowed = []) {
  const allowed = NOTIFICATION_ALLOWED_FIELDS.filter(
    (f) => f !== 'cancellationReason' || extraAllowed.includes(f),
  );
  return pick(fields, allowed);
}

/** `appointment.booked` → Notification Service. */
export function buildBookedPayload({ appointment, patient, doctor, clinic }) {
  return notificationPayload({
    appointmentId: appointment.appointmentId,
    patientId: appointment.patientId,
    patientName: patient.patientName,
    patientPhone: patient.patientPhone ?? null,
    doctorName: doctor.doctorName,
    appointmentDate: appointment.appointmentDate,
    timeSlot: appointment.timeSlot,
    clinicName: clinic.name,
    clinicPhone: clinic.phone,
  });
}

/**
 * `appointment.rescheduled` → Notification Service (CMP-APT-003, SRS FR-NOT-01; events.md §2).
 * Same allow-list as booking plus the previous slot; the reschedule note is never included.
 */
export function buildRescheduledPayload({ appointment, old, patient, doctor, clinic }) {
  return {
    ...notificationPayload({
      appointmentId: appointment.appointmentId,
      patientId: appointment.patientId,
      patientName: patient.patientName,
      patientPhone: patient.patientPhone ?? null,
      doctorName: doctor.doctorName,
      appointmentDate: appointment.appointmentDate,
      timeSlot: appointment.timeSlot,
      clinicName: clinic.name,
      clinicPhone: clinic.phone,
    }),
    oldAppointmentDate: old.date,
    oldTimeSlot: old.time,
  };
}

/** `appointment.cancelled` → Notification Service. */
export function buildCancelledPayload({ appointment, patient, doctor, clinic }) {
  return notificationPayload(
    {
      appointmentId: appointment.appointmentId,
      patientId: appointment.patientId,
      patientName: patient?.patientName,
      patientPhone: patient?.patientPhone ?? null,
      doctorName: doctor?.doctorName,
      appointmentDate: appointment.appointmentDate,
      timeSlot: appointment.timeSlot,
      cancellationReason: appointment.cancellationReason,
      clinicName: clinic.name,
      clinicPhone: clinic.phone,
    },
    ['cancellationReason'],
  );
}

/** `appointment.checked_in` → Clinical Service. */
export function buildCheckedInPayload({ appointmentId, patientId, doctorId, queueEntryId }) {
  return { appointmentId, patientId, doctorId, queueEntryId };
}

/** `appointment.started` → Clinical Service. */
export function buildStartedPayload({ appointmentId, patientId, doctorId, queueEntryId, calledAt }) {
  return { appointmentId, patientId, doctorId, queueEntryId, calledAt };
}

/** `appointment.completed` → Reporting Service. `waitTime`/`duration` are whole seconds. */
export function buildCompletedPayload({ appointmentId, duration, waitTime }) {
  return { appointmentId, duration, waitTime };
}
