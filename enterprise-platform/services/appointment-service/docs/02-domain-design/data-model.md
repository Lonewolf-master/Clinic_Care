# Logical Data Model — Module M2

Integrates the `CC-M2-SPEC-v1.0` §5 logical entities with the `CC-M2-CONS-v1.1` §9 consolidated logical data dictionary (`Appointment`, `QueueEntry`, `AppointmentHistory`, and Schedule Configuration entities).

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
    PATIENT_REF ||--o{ APPOINTMENT : "patientId (API ref)"
    USER_DOCTOR_REF ||--o{ APPOINTMENT : "doctorId (API ref)"
    APPOINTMENT ||--o| QUEUE_ENTRY : "0..1 active per check-in"
    APPOINTMENT ||--o{ APPOINTMENT_HISTORY : "reschedule / status audit"
    SCHEDULE_CONFIG ||--o{ APPOINTMENT : "validates slots & closures"
```

> **Cross-Service Key Convention (Confirmed in M1 Review):**  
> `patientId` stores Patient Service's internal **`UUID(36)`** for service-to-service references. The human-readable `clinicId` is for UI/queue/card display only.

---

## 2. `Appointment` Entity

| Field | Type | Required | Default | Validation / Constraint | PII / Sensitive | Source |
|---|---|---|---|---|---|---|
| `appointmentId` | `UUID(36)` | Yes | Generated v4 | Primary key | No | `SPEC`, `CONS` |
| `patientId` | `UUID(36)` | Yes | — | Cross-service ref to `M1` (not DB FK) | No | `SPEC`, `CONS` |
| `doctorId` | `UUID(36)` | Yes | — | Cross-service ref to Identity (`Doctor` role) | No | `SPEC`, `CONS` |
| `appointmentDate` | `Date` | Yes | — | `YYYY-MM-DD`; not in past at booking | No | `SPEC`, `CONS` |
| `timeSlot` | `Time` | Yes | — | `HH:MM`; within working hours, outside breaks | No | `SPEC`, `CONS` |
| `appointmentType` | `String(100)` | Yes | — | Active entry from configured catalogue | No | `SPEC`, `CONS` |
| `reason` | `String(500)` | No | `NULL` | Optional free text; **sensitive** — never in SMS or shared non-clinical views | Sensitive | `SPEC`, `CONS` |
| `status` | `Enum` | Yes | `SCHEDULED` | `SCHEDULED`, `CHECKED_IN`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `NO_SHOW` | No | `SPEC`, `CONS` |
| `isWalkIn` | `Boolean` | Yes | `false` | `true` for walk-in flow | No | `SPEC`, `CONS` |
| `cancellationReason` | `String(500)` / `Enum` | Conditional | `NULL` | Required if `status = CANCELLED`; enum `PATIENT_REQUEST`, `DOCTOR_UNAVAILABLE`, `NO_SHOW_LATE`, `RESCHEDULED`, `OTHER` (`OD-M2-07`) | No | `SPEC`, `CONS` |
| `bookedBy` | `UUID(36)` | Yes | — | Authenticated user ID from JWT | No | `SPEC`, `CONS` |
| `createdAt` | `DateTime` | Yes | `Now()` | ISO 8601 UTC | No | `SPEC`, `CONS` |
| `updatedAt` | `DateTime` | Yes | `Now()` | Updated on every status/schedule change | No | `SPEC` |

---

## 3. `QueueEntry` Entity

Separates queue participation & progression from `Appointment` (`SPEC §5.2`, `CONS §9.2`).

| Field | Type | Required | Default | Validation / Notes | Source |
|---|---|---|---|---|---|
| `queueEntryId` | `UUID(36)` | Yes | Generated v4 | Primary key | `SPEC`, `CONS` |
| `appointmentId` | `UUID(36)` | Conditional | `NULL` | Links to `Appointment` (required in `SPEC` even for walk-ins via `isWalkIn=true`; nullable only if `OD-M2-05` chooses QueueEntry-only walk-ins) | `SPEC`, `CONS` |
| `patientId` | `UUID(36)` | Yes | — | Cross-service ref to `M1` (supports `CONS` standalone lookup) | `CONS` |
| `doctorId` | `UUID(36)` | Yes | — | Owning doctor (`SPEC` per-doctor queue; `OD-M2-03`) | `SPEC`, `CONS` |
| `departmentId` | `String/UUID` | `TBD` | `NULL` | Reserved only if `CONS BR-APT-02` / `OD-M2-04` is approved | `CONS` |
| `queueDate` | `Date` | Yes | Current clinic date | Daily partition date (`YYYY-MM-DD`) | `SPEC`, `CONS` |
| `position` (`queueNumber`) | `Integer` | Yes | Auto | Sequential positive integer per day (`1..N`); `SPEC` resequences `position` on cancel while `CONS` preserves daily ticket `queueNumber` — store both or reconcile under `OD-M2-03` | `SPEC`, `CONS` |
| `entryType` (`sourceType`) | `Enum` | Yes | `APPOINTMENT` | `APPOINTMENT` (or `SCHEDULED`) / `WALK_IN` | `SPEC`, `CONS` |
| `status` (`queueStatus`) | `Enum` | Yes | `WAITING` | `WAITING`, (`CALLED`), `IN_PROGRESS` / `IN_CONSULTATION`, `COMPLETED`, `CANCELLED` | `SPEC`, `CONS` |
| `checkedInAt` (`arrivedAt`) | `DateTime` | Yes | `Now()` | Timestamp when patient entered queue | `SPEC`, `CONS` |
| `calledAt` | `DateTime` | No | `NULL` | Timestamp when patient was called | `SPEC`, `CONS` |
| `consultationStartedAt` | `DateTime` | No | `NULL` | Timestamp when consultation started (`IN_PROGRESS` / `IN_CONSULTATION`) | `CONS` |
| `completedAt` | `DateTime` | No | `NULL` | Timestamp when `encounter.finalised` completed consultation | `SPEC`, `CONS` |
| `estimatedWaitMin` | `Integer` | Computed | `NULL` | Computed: `avg(calledAt - checkedInAt) for day × position` (`OD-M2-13`) | `SPEC` |
| `createdBy` | `UUID(36)` | Yes | JWT user | User who checked in / added walk-in | `CONS` |
| `createdAt` / `updatedAt` | `DateTime` | Yes | `Now()` | Traceability timestamps | `CONS` |

---

## 4. `AppointmentHistory` Entity (`CONS §9.3` — `[PROPOSED]`)

Retains traceable before/after schedule values for `CMP-APT-003` (reschedule) and status changes (`OD-M2-17`).

| Field | Type | Required | Notes |
|---|---|---|---|
| `historyId` | `UUID(36)` | Yes | Primary key |
| `appointmentId` | `UUID(36)` | Yes | FK → `Appointment` |
| `changeType` | `Enum` | Yes | `BOOKED`, `RESCHEDULED`, `CANCELLED`, `CHECKED_IN`, `NO_SHOW`, `COMPLETED` |
| `oldAppointmentDate` / `oldTimeSlot` | `Date` / `Time` | Conditional | Previous schedule values (required for `RESCHEDULED`) |
| `newAppointmentDate` / `newTimeSlot` | `Date` / `Time` | Conditional | New schedule values (required for `RESCHEDULED`) |
| `reason` | `String(500)` | No | Reschedule/cancellation reason |
| `changedBy` | `UUID(36)` | Yes | Actor user ID from JWT |
| `changedAt` | `DateTime` | Yes | ISO 8601 UTC |

---

## 5. Schedule Configuration Entities

### v1.0 Singleton Config (`SPEC §5.3` — Implemented First)
- `configId` (`UUID`), `workingDays` (`JSON Array`), `startTime` (`Time`), `endTime` (`Time`), `slotDurationMin` (`Integer`), `breakPeriods` (`JSON Array`), `appointmentTypes` (`JSON Array`), `blockedDates` (`JSON Array`), `updatedBy` (`UUID`), `updatedAt` (`DateTime`).

### Normalized Extensibility Model (`CONS §9.4` — Future / `OD-M2-15`)
If `OD-M2-15` approves bilingual appointment types, doctor-specific schedules, or named closures, extend cleanly into:
- `AppointmentType` (`appointmentTypeId`, `code`, `name_en`, `name_fr`, `isActive`)
- `DoctorSchedule` (`doctorId`, `dayOfWeek`, `startTime`, `endTime`, `slotDurationMinutes`, `effectiveFrom`, `effectiveTo`)
- `ClinicClosure` (`closureId`, `date`, `closureName`, `isActive`, `createdBy`)
