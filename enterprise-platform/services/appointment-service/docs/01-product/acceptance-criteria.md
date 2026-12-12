# Acceptance Criteria — Module M2 (`CMP-APT-001` – `CMP-APT-013`)

Every feature implemented by an agent must satisfy these exact acceptance criteria (combining `CC-M2-CONS-v1.1` §4 & §12.1 and `CC-M2-SPEC-v1.0` §2 & §9).

---

## 1. Per-Requirement Acceptance Criteria

### `CMP-APT-001` — Appointment Booking
- Given an authenticated `Nurse` or `Admin` and an existing `ACTIVE` patient in M1 + valid `Doctor` in Identity Service:
  - Submitting `patientId`, `doctorId`, `appointmentDate`, `timeSlot`, `appointmentType`, and optional `reason` (≤ 500 chars) creates an `Appointment` with status `SCHEDULED` and returns `201 Created`.
  - Unknown `patientId` returns `404 PATIENT_NOT_FOUND` (never creates orphan appointment).
  - Unknown or non-Doctor `doctorId` returns `404 DOCTOR_NOT_FOUND`.
  - Confirmation is shown in the UI and the appointment immediately appears on the doctor's calendar.

### `CMP-APT-002` — Date, Schedule & Conflict Validation
- Past `appointmentDate` (before clinic today) is rejected.
- `appointmentDate` matching an Admin-configured closure/holiday date returns `400 BLOCKED_DATE`.
- `appointmentDate` on a non-working day or `timeSlot` outside `[startTime, endTime)`, inside `breakPeriods`, misaligned with `slotDurationMin`, or unknown `appointmentType` returns `400 INVALID_SLOT`.
- Booking when the same doctor already has a `SCHEDULED` or `CHECKED_IN` appointment on that date/slot returns `400 SLOT_UNAVAILABLE`.
- Same-patient/same-date duplicate booking triggers a warning (exact hard-block vs overrideable warning governed by `OD-M2-01`).

### `CMP-APT-003` — Appointment Rescheduling & History
- Given an existing editable appointment and an authenticated `Nurse` or `Admin`:
  - Rescheduling validates the new date/slot against the same rules as `CMP-APT-002`.
  - Active appointment displays the new `appointmentDate` and `timeSlot`.
  - Prior `appointmentDate`, `timeSlot`, actor (`changedBy`), and timestamp (`changedAt`) are preserved in `AppointmentHistory` (or audit trail per `OD-M2-17`).
  - A modified-appointment notification request is emitted when notification policy is enabled.

### `CMP-APT-004` — Appointment Cancellation
- Cancelling without a valid `cancellationReason` is rejected (`400 MISSING_REASON`).
- Valid cancellation of `SCHEDULED` or `CHECKED_IN` appointment sets status to `CANCELLED`, stores `cancellationReason`, retains the record (never physically deleted), frees the time slot for new bookings, and requests cancellation SMS if patient has a phone number.
- Cancelling a `CHECKED_IN` appointment also transitions its `QueueEntry` to `CANCELLED` and resequences remaining `WAITING` entries (`BR-APT-09` in SPEC).
- Cancelling an `IN_PROGRESS` appointment (or terminal `CANCELLED`/`COMPLETED`/`NO_SHOW`) returns `400 INVALID_STATUS_TRANSITION`.
- SMS gateway failure is logged and **never** rolls back the cancellation.

### `CMP-APT-005` — Schedule & Calendar Views
- Daily schedule lists appointments ordered chronologically by `timeSlot` and updates when new bookings arrive.
- Visual calendar supports **Day**, **Week**, and **Month** views (range query max 31 days).
- Calendar renders time slot, appointment type, and color-coded status chip for all 6 statuses (`SCHEDULED`, `CHECKED_IN`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `NO_SHOW`); Doctor/Nurse views may also display patient name.
- `Nurse`/`Cashier` can filter by doctor; Cashier receives only appointment date, time, type, and status, with no patient/doctor/appointment identifiers, walk-in flag, or reason. Admin calendar access is excluded. `Doctor` defaults to and is restricted to own schedule.

### `CMP-APT-006` — Check-In & Sequential Queue Numbering
- `Nurse` (or `Admin` per SPEC) checking in a `SCHEDULED` appointment transitions Appointment → `CHECKED_IN` and creates exactly one linked `QueueEntry` (`WAITING`, `entryType = APPOINTMENT`).
- Non-`SCHEDULED` appointment check-in returns `400 INVALID_STATUS_TRANSITION`.
- Sequential daily queue number/position resets to `1` each calendar day within approved scope (`OD-M2-03`).
- Concurrent check-ins never receive duplicate queue numbers/positions.

### `CMP-APT-007` — Walk-In Queue Entry
- An existing registered patient without a prior appointment can be added to a doctor's queue (`entryType = WALK_IN`, `status = WAITING`) at the tail of the queue.
- Non-existent `patientId` returns `404 PATIENT_NOT_FOUND` (user is prompted to register patient in M1 first).
- Walk-in entries are visually badged differently from scheduled appointment entries and exempt from slot conflict checks.
- Walk-in creates a minimal `Appointment (isWalkIn = true, status = CHECKED_IN)` + `QueueEntry` per SPEC (final optionality confirmed via `OD-M2-05`).

### `CMP-APT-008` — Live Doctor Waiting Queue Display
- Doctor sees only own queue (`403 FORBIDDEN` if querying another `doctorId` per `SPEC BR-APT-10`); Nurse/Admin can select any doctor.
- Each row shows: queue number/position, privacy-truncated patient name (`FirstName L.`, e.g., `"Ngwa Miracleanne Fomunyam"` → `"Ngwa M."`), entry type (`APPOINTMENT`/`WALK_IN`), arrival/check-in time, status, and estimated wait time (`estimatedWaitMinutes`).
- Connected tablets receive authenticated SSE notifications and refresh within ≤ 2 seconds of check-in/call/cancel (`TC-APT-006`). When streaming is unavailable, the UI clearly reports this and keeps explicit manual refresh available.
- On 10-inch Android tablets, text is ≥ 14pt with high-contrast status chips (`SRS-USE-01`).

### `CMP-APT-009` — Queue Progression & Call Next Patient
- Only valid forward state transitions are accepted; backward or skipped transitions are rejected with current state and valid next states.
- Doctor calling next patient checks that the doctor owns the queue (`403 FORBIDDEN` otherwise) and does **not** already have an `IN_PROGRESS` / `IN_CONSULTATION` patient (`400 ANOTHER_IN_PROGRESS` per `SPEC BR-APT-04`).
- Transitioning to active consultation publishes `appointment.started` / `queue.consultation_started` so Clinical Service (`M3`) permits encounter creation.
- Receiving `encounter.finalised` transitions both `QueueEntry` and `Appointment` to `COMPLETED` and publishes `appointment.completed`.

### `CMP-APT-010` — Cancel Queue Entry
- An authorised Nurse can cancel a `WAITING` queue entry (`status → CANCELLED`).
- Cancelled entry disappears from the active waiting queue, remains visible in daily queue history with audit metadata, and remaining `WAITING` entries resequence (`[1,2,3]` → `[1,2]`).

### `CMP-APT-011` — No-Show Recording
- Before the appointment's date + time slot has passed (or before grace period if configured under `OD-M2-12`), marking `NO_SHOW` is rejected with `400 APPOINTMENT_IN_FUTURE`.
- After the slot passes, Nurse/Admin can transition `SCHEDULED → NO_SHOW`, recording actor and timestamp in the audit log.
- Non-`SCHEDULED` appointments cannot be marked `NO_SHOW` (`400 INVALID_STATUS_TRANSITION`).

### `CMP-APT-012` — Notification Triggers & Privacy
- For approved triggers (booking, reschedule, cancellation, optional 24h reminder, optional `queue.called`), `appointment-svc` emits one event per action containing no clinical fields (`reason`, diagnoses, notes, medications excluded).
- Missing patient phone skips SMS dispatch cleanly and logs the skip without error.

### `CMP-APT-013` — Schedule Configuration
- `Admin` can read and update `workingDays`, `startTime`, `endTime`, `slotDurationMin`, `breakPeriods`, `appointmentTypes`, and `blockedDates`.
- Non-Admin `PUT /api/schedule-config` returns `403 FORBIDDEN`.
- Existing appointments are never mutated when `slotDurationMin` changes.

---

## 2. Bilingual & Offline Acceptance Criteria
- Switching user profile language between **English (`en`)** and **French (`fr`)** updates all M2 UI labels, validation errors, and status chips (`PLANIFIÉ`, `ENREGISTRÉ`, `EN COURS`, `TERMINÉ`, `ANNULÉ`, `ABSENT`, `EN ATTENTE`).
- Dates render as `DD/MM/YYYY` in UI while traveling as ISO 8601 in REST/event payloads.
- When LAN connectivity drops, cached appointments remain viewable, live queue displays `"Sync required for live queue"`, and offline write behavior strictly obeys the approved `OD-M2-08` policy.
