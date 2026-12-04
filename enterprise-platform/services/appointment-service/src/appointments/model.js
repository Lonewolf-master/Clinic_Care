import { toHHMM } from '../http/validate.js';

export const APPOINTMENT_STATUSES = Object.freeze([
  'SCHEDULED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW',
]);

export const CANCELLATION_REASONS = Object.freeze([
  'PATIENT_REQUEST', 'DOCTOR_UNAVAILABLE', 'NO_SHOW_LATE', 'RESCHEDULED', 'OTHER',
]);

/** DB row → API shape (camelCase, HH:MM time slots, ISO timestamps). */
export function toAppointment(row) {
  return {
    appointmentId: row.appointment_id,
    patientId: row.patient_id,
    doctorId: row.doctor_id,
    appointmentDate: row.appointment_date,
    timeSlot: toHHMM(row.time_slot),
    appointmentType: row.appointment_type,
    reason: row.reason,
    status: row.status,
    isWalkIn: row.is_walk_in,
    cancellationReason: row.cancellation_reason,
    bookedBy: row.booked_by,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}
