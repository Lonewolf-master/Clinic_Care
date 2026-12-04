# Workflows & Use Cases — Module M2

Combines `CC-M2-SPEC-v1.0` §3 and `CC-M2-CONS-v1.1` §3 (`UC-APT-01`, `UC-APT-02`, and combined E2E flows).

---

## 1. Workflow: Book a Scheduled Appointment (`UC-APT-01` / `SPEC §3.1`)

**Actors:** Nurse or Admin (Primary), Patient Service, Appointment Service, Notification Service  
**Precondition:** Caller holds valid `Nurse` or `Admin` JWT; patient already exists in `M1`.

1. Nurse/Admin opens Booking screen and searches patient by name, `clinicId`, `patientId`, or phone via `M1` lookup.
2. Nurse/Admin selects patient, `doctorId`, `appointmentDate` (`YYYY-MM-DD`), `timeSlot` (`HH:MM`), `appointmentType`, and optional `reason`.
3. `appointment-svc` validates:
   - Date is not in the past (`< clinic today`) and not in `blockedDates`.
   - Day is in `workingDays`, slot aligns with `slotDurationMin`, within `[startTime, endTime)`, outside `breakPeriods`, and `appointmentType` is active.
   - Patient exists & is `ACTIVE` in `M1`; Doctor exists & holds `Doctor` role in Identity Service.
   - **Doctor conflict check (`SPEC BR-APT-01`):** No existing `SCHEDULED` or `CHECKED_IN` appointment for same `doctorId` + `appointmentDate` + `timeSlot` → else reject `400 SLOT_UNAVAILABLE`.
   - **Same-patient/date duplicate check (`CMP-APT-002`, `OD-M2-01`):** Detect if patient already has an appointment on that date and surface warning/policy check.
4. `appointment-svc` persists `Appointment` (`status = SCHEDULED`, `isWalkIn = false`).
5. `appointment-svc` emits `appointment.booked` / `appointment.scheduled` (and schedules 24h reminder if approved under `OD-M2-09`).
6. Notification Service sends SMS if patient has phone (SMS failure logs error but **does not** undo booking).
7. UI displays confirmation (`DD/MM/YYYY`) and updates the calendar.

---

## 2. Workflow: Reschedule Appointment (`CMP-APT-003`)

**Actors:** Nurse or Admin  
1. Nurse/Admin locates an existing appointment (`SCHEDULED` — confirm if `CHECKED_IN` allowed under policy).
2. Selects new `appointmentDate` and/or `timeSlot` (and optional `doctorId` / reason).
3. `appointment-svc` runs full schedule & conflict validation (Step 1 rules) against the target slot.
4. Inside a transaction:
   - Captures `oldAppointmentDate`, `oldTimeSlot`, `changedBy`, `changedAt` in `AppointmentHistory`.
   - Updates `Appointment` with new date/time and `updatedAt`.
5. Emits modified-appointment notification event (`OD-M2-09`).
6. Calendar reflects updated slot while history preserves prior values.

---

## 3. Workflow: Scheduled Patient Check-In (`SPEC §3.2` / `CMP-APT-006`)

**Actors:** Nurse (or Admin per `SPEC`)  
1. Patient arrives at reception; Nurse searches patient by name, phone, or ID and selects today's `SCHEDULED` appointment.
2. Nurse clicks **Check In** (`PUT /api/appointments/{id}/checkin`).
3. Inside a transaction:
   - Transitions `Appointment.status`: `SCHEDULED → CHECKED_IN`.
   - Allocates next sequential daily `queueNumber` / `position` (reset daily at 1; concurrency-safe).
   - Creates `QueueEntry` (`entryType = APPOINTMENT`, `status = WAITING`, `checkedInAt = NOW()`).
4. Emits `appointment.checked_in` to Clinical Service (`M3`) and pushes real-time queue update (`≤ 2s`) to connected tablets.

---

## 4. Workflow: Walk-In Queue Registration (`UC-APT-02` / `SPEC §3.4` / `CMP-APT-007`)

**Actors:** Nurse (or Admin per `SPEC`)  
1. Patient arrives without a prior appointment.
2. Nurse searches patient in `M1` by name, phone, or ID.
   - **If not found:** Nurse registers patient in Module `M1` first, then returns with `patientId`.
3. Nurse selects `doctorId` and `appointmentType` and clicks **Add to Queue** (`POST /api/queue/walk-in`).
4. Inside a transaction:
   - Creates minimal `Appointment` (`isWalkIn = true`, `status = CHECKED_IN`, exempt from slot conflict check) — *(final optionality of Appointment row vs QueueEntry-only tracked in `OD-M2-05`)*.
   - Creates `QueueEntry` (`entryType = WALK_IN`, `status = WAITING`, tail `position` / sequential `queueNumber`).
5. Emits `appointment.checked_in` and broadcasts real-time queue update.
6. Queue UI displays walk-in badge distinctly from scheduled appointments.
- **Offline Exception (`OD-M2-08`):** Blocked until PO resolves `FRS` offline local numbering vs `SRS` read-only offline queue cache.

---

## 5. Workflow: Call Next Patient & Consultation Lifecycle (`SPEC §3.3` / `CMP-APT-009`)

```mermaid
sequenceDiagram
    actor Doc as Doctor (Tablet)
    participant API as appointment-svc
    participant DB as PostgreSQL (appointment_svc)
    participant Bus as Event Bus
    participant Clin as Clinical Service (M3)

    Doc->>API: PUT /api/queue/{queueEntryId}/call
    API->>DB: Verify doctor owns queue & has no IN_PROGRESS entry
    DB-->>API: OK -> Update QueueEntry & Appointment to IN_PROGRESS / CALLED
    API->>Bus: Publish appointment.started / queue.consultation_started (+ optional queue.called)
    API-->>Doc: 200 OK (appointmentId, patientId, calledAt)
    Bus->>Clin: Encounter creation permitted
    Note over Doc,Clin: Doctor conducts consultation in M3
    Clin->>Bus: Publish encounter.finalised (appointmentId, encounterId, finalisedAt)
    Bus->>API: Consume encounter.finalised (idempotent)
    API->>DB: Set QueueEntry & Appointment -> COMPLETED, set completedAt
    API->>Bus: Publish appointment.completed (duration, waitTime)
```

---

## 6. Workflow: Cancel Appointment or Queue Entry (`SPEC §3.5` / `CMP-APT-004`, `010`)

1. Nurse/Admin opens an appointment (`SCHEDULED` or `CHECKED_IN`) and selects **Cancel**.
2. UI requires selecting/entering a cancellation reason (`PATIENT_REQUEST`, `DOCTOR_UNAVAILABLE`, `NO_SHOW_LATE`, `RESCHEDULED`, `OTHER` — see `OD-M2-07`).
3. `appointment-svc` rejects if status is `IN_PROGRESS` (`SPEC BR-APT-03`) or already terminal (`400 INVALID_STATUS_TRANSITION`).
4. Transitions `Appointment.status → CANCELLED` (retained in DB & history; never deleted), frees the time slot.
5. If `CHECKED_IN`, cancels the linked `WAITING` `QueueEntry` and decrements `position` for all later `WAITING` entries in that queue (`SPEC BR-APT-09`).
6. Emits `appointment.cancelled` (SMS sent if patient has phone; SMS failure logged only).
7. **Standalone Queue Entry Cancellation (`CMP-APT-010`):** Nurse cancels a `WAITING` queue entry directly; entry is removed from active queue, resequences remaining `WAITING` entries, and stays in daily history.

---

## 7. Workflow: Manual No-Show Recording (`CMP-APT-011`)

1. After the appointment's `appointmentDate` + `timeSlot` (+ optional grace period per `OD-M2-12`) has passed, Nurse or Admin clicks **Mark No-Show**.
2. `appointment-svc` verifies `status == SCHEDULED` and `scheduledDateTime < serverNow` (else `400 APPOINTMENT_IN_FUTURE`).
3. Transitions `Appointment.status → NO_SHOW`, writes an audit log entry (`actorId`, `timestamp`), and retains record for `M8` Reporting.
