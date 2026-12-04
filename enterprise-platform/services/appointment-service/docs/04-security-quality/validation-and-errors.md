# Input Validation & Error Catalog — Module M2

Consolidated from `CC-M2-SPEC-v1.0` §4 & §7 and `CC-M2-CONS-v1.1` §11.

---

## 1. Validation Rules by Operation

| Operation | Validation Rule | HTTP | Error Code |
|---|---|---|---|
| **Booking / Reschedule** | `patientId`, `doctorId`, `appointmentDate` (`YYYY-MM-DD`), `timeSlot` (`HH:MM`), `appointmentType` required | `400` | `VALIDATION_ERROR` |
| **Booking / Reschedule** | `reason` optional, max length `500` chars | `400` | `VALIDATION_ERROR` |
| **Booking / Reschedule** | `appointmentDate < clinicToday` → `"Date must be in the future"` | `400` | `INVALID_DATE` / `BLOCKED_DATE` |
| **Booking / Reschedule** | `appointmentDate` in `schedule_config.blockedDates` | `400` | `BLOCKED_DATE` |
| **Booking / Reschedule** | Non-working day, outside `[startTime, endTime)`, inside `breakPeriods`, misaligned with `slotDurationMin`, or invalid `appointmentType` | `400` | `INVALID_SLOT` |
| **Booking / Reschedule** | Same doctor already has `SCHEDULED` or `CHECKED_IN` appointment at same date & slot | `400` | `SLOT_UNAVAILABLE` |
| **Booking / Reschedule** | Same patient already has appointment on same date (`OD-M2-01`) | `409` / Warning | `DUPLICATE_PATIENT_APPOINTMENT` *(if hard-blocked or unconfirmed warning)*. Implemented: `details: { existingAppointmentIds, overridable }`; resend with `confirmDuplicate: true` in `WARN` mode. A slot clash (`SLOT_UNAVAILABLE`) is reported first. |
| **Booking / Walk-in** | `patientId` not found or inactive in Patient Service (`M1`) | `404` | `PATIENT_NOT_FOUND` |
| **Booking / Walk-in** | `doctorId` not found or user lacks `Doctor` role in Identity Service | `404` | `DOCTOR_NOT_FOUND` |
| **Calendar Query** | `from`/`to` date range exceeds `31` days | `400` | `INVALID_DATE_RANGE` |
| **Check-In** | `appointmentId` does not exist | `404` | `APPOINTMENT_NOT_FOUND` |
| **Check-In** | Appointment status is not `SCHEDULED` | `400` | `INVALID_STATUS_TRANSITION` |
| **Cancel Appointment** | `cancellationReason` missing or invalid (`OD-M2-07`) | `400` | `MISSING_REASON` |
| **Cancel Appointment** | Appointment is `IN_PROGRESS`, `CANCELLED`, `COMPLETED`, or `NO_SHOW` | `400` | `INVALID_STATUS_TRANSITION` |
| **Mark No-Show** | Appointment status is not `SCHEDULED` | `400` | `INVALID_STATUS_TRANSITION` |
| **Mark No-Show** | Scheduled `appointmentDate + timeSlot` (+ grace period per `OD-M2-12`) has not yet passed | `400` | `APPOINTMENT_IN_FUTURE` |
| **Call Next Patient** | Queue entry does not belong to calling Doctor | `403` | `FORBIDDEN` |
| **Call Next Patient** | Queue entry status is not `WAITING` (or `CALLED` if 2-step enabled) | `400` | `INVALID_STATUS_TRANSITION` |
| **Call Next Patient** | Doctor already has an `IN_PROGRESS` entry | `400` | `ANOTHER_IN_PROGRESS` |
| **Query Queue** | Doctor requests `doctorId != jwt.userId` | `403` | `FORBIDDEN` |
| **Any DB Write Error** | Unexpected PostgreSQL exception | `500` | `INTERNAL_ERROR` *(safe generic message only; log details server-side)* |

---

## 2. Localized Error Messages (`SRS-LOC-01`)

Frontend and/or API localization maps every `error.code` above to both **English** and **French** user-facing messages (e.g., `SLOT_UNAVAILABLE`: *"Doctor has an existing appointment at this time slot"* / *"Le médecin a déjà un rendez-vous à ce créneau"*).
