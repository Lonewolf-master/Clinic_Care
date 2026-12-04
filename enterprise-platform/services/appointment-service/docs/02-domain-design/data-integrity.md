# Data Integrity & Concurrency Rules — Module M2

## 1. Concurrency & Race-Condition Controls

1. **Double-Booking Prevention (`SPEC BR-APT-01`):**
   - Two nurses booking the same doctor + date + time slot simultaneously must never succeed for both.
   - Use both a pre-insert check **and** PostgreSQL partial unique index `uq_appointments_doctor_slot_active`. Catch SQLSTATE `23505` (unique violation) and return `400 SLOT_UNAVAILABLE`.
2. **Sequential Daily Queue Numbering (`CMP-APT-006`, `PB-APT-008`):**
   - Concurrent check-ins / walk-ins must never receive duplicate `queue_number` values.
   - Inside the check-in / walk-in transaction, serialize number assignment using either:
     - PostgreSQL `pg_advisory_xact_lock(hashtext(doctor_id::text || ':' || queue_date::text))` (or clinic-wide key if `OD-M2-03` selects clinic-wide numbering), **or**
     - A dedicated daily sequence/counter row locked with `SELECT ... FOR UPDATE`.
   - Backed by `uq_queue_daily_number_per_doctor`.
3. **Single `IN_PROGRESS` Patient per Doctor (`SPEC BR-APT-04`):**
   - Inside `PUT /api/queue/{queueEntryId}/call`, lock the doctor's queue rows or rely on partial unique index `uq_queue_one_active_consult_per_doctor`, catching `23505` and returning `400 ANOTHER_IN_PROGRESS`.
4. **Queue Resequencing on Cancellation (`SPEC BR-APT-09`):**
   - When cancelling a `WAITING` entry at `position = P`:
     - Update the cancelled entry (`status = 'CANCELLED'`).
     - Update `position = position - 1` for all `WAITING` entries of `(doctor_id, queue_date)` with `position > P` inside the same ACID transaction.

---

## 2. Retention & Immutability Rules

- **No Physical Deletion (`CONS BR-APT-05`):** Never `DELETE` rows from `appointments`, `queue_entries`, `appointment_history`, or `audit_logs`. Use status transitions (`CANCELLED`, `NO_SHOW`, `COMPLETED`).
- **History Preservation (`CMP-APT-003`):** Every reschedule writes a row to `appointment_history` capturing `old_appointment_date`, `old_time_slot`, `new_appointment_date`, `new_time_slot`, `changed_by`, and `changed_at`.
- **Schedule Config Non-Retroactivity (`FR-APT-07`):** Changing `slotDurationMin`, `workingDays`, `startTime`, `endTime`, or adding `blockedDates` applies only to **future** booking/reschedule validations; existing appointments remain intact unless manually rescheduled/cancelled.

---

## 3. Eventual Consistency & Offline Reconciliation

- **Transactional Outbox Pattern (`SRS-INT-25..29`):** Write domain events to `appointment_svc.outbox_events` inside the **same DB transaction** as the appointment/queue mutation so state changes and events never drift out of sync. Failed deliveries retry and move to `DEAD_LETTER` with Admin alerting.
- **Idempotent Consumers (`SRS-INT-28`):** Before processing `encounter.finalised`, check/insert `event_id` in `appointment_svc.processed_events` so duplicate deliveries do not corrupt `completed_at` or emit duplicate `appointment.completed` events.
- **Offline Conflict Resolution (`SRS-INT-40`):** Synced offline updates on non-clinical fields (`status`, `position`) apply **server-timestamp last-write-wins**; if the server modified an appointment (e.g., `NO_SHOW` or `CANCELLED`) while a tablet was offline, the server state wins cleanly (`TC-APT-OFF-02`).
