# Domain Events Specification — Module M2

Combines `CC-M2-SPEC-v1.0` §6 and `CC-M2-CONS-v1.1` §10.2–10.3.

---

## 1. Event Envelope Standard (`SRS-INT-25..29`)

Every published event must carry:
- **`eventId`:** Unique `UUID` (for consumer idempotency)
- **`eventType`:** Versioned or explicit event name
- **`eventVersion`:** e.g. `"1.0"`
- **`occurredAt`:** ISO 8601 UTC timestamp
- **`correlationId`:** Propagated `X-Correlation-ID` (`SRS-INT-24`)
- **`payload`:** PHI-minimized domain payload (zero clinical notes/diagnoses)

---

## 2. Events Published by `appointment-svc`

| Event (`SPEC` / `CONS` Name) | Trigger | Consumers | Key Payload Fields | Status / Notes |
|---|---|---|---|---|
| **`appointment.booked`** *(CONS: `appointment.scheduled`)* | `POST /api/appointments` succeeds | Notification Svc (`M10`) | `appointmentId`, `patientId`, `patientName`, `patientPhone`, `doctorName`, `appointmentDate`, `timeSlot`, `clinicName` | `[BLOCKED: OD-05 / OD-M2-10]` — skip SMS if `patientPhone` null. |
| **`appointment.rescheduled`** *(CONS `CMP-APT-003`)* | Reschedule succeeds | Notification Svc (`M10`) | `appointmentId`, `patientId`, `patientPhone`, `oldDate`, `oldTimeSlot`, `newDate`, `newTimeSlot`, `doctorName` | Subject to `OD-M2-09/10`. |
| **`appointment.cancelled`** | `PUT /api/appointments/{id}/cancel` succeeds | Notification Svc (`M10`) | `appointmentId`, `patientId`, `patientPhone`, `cancellationReason`, `appointmentDate`, `timeSlot` | `[BLOCKED: OD-05]` — never include clinical reason text if free text contains PHI. |
| **`appointment.reminder_due`** *(24h reminder, `FRS FR-APT-10`)* | Scheduled 24h before `appointmentDate + timeSlot` | Notification Svc (`M10`) | `appointmentId`, `patientId`, `patientPhone`, `appointmentDate`, `timeSlot`, `doctorName` | Confirm trigger policy (`OD-M2-09`). |
| **`appointment.checked_in`** | Check-in or Walk-in succeeds | Clinical Svc (`M3`) | `appointmentId`, `patientId`, `doctorId`, `queueEntryId`, `isWalkIn` | Signals encounter context readiness. |
| **`queue.called`** *(`FRS FR-APT-11`, `CONS §10.2`)* | Queue entry moves to `CALLED` (or called) | Notification Svc (`M10`) | `queueEntryId`, `patientId`, `patientPhone`, `queueNumber`, `doctorName` | Optional (`Could Have`); confirm `OD-M2-09`. |
| **`appointment.started`** *(CONS: `queue.consultation_started`)* | `PUT /api/queue/{id}/call` transitions to `IN_PROGRESS` / `IN_CONSULTATION` | Clinical Svc (`M3`) | `appointmentId`, `patientId`, `doctorId`, `queueEntryId`, `calledAt` | Permits `M3` encounter creation (`FR-CLN-01`). |
| **`appointment.completed`** | `encounter.finalised` processed | Reporting Svc (`M8`) | `appointmentId`, `doctorId`, `isWalkIn`, `waitTimeMinutes`, `durationMinutes`, `completedAt` | Feeds clinic wait-time & throughput KPIs. |

---

## 3. Events Consumed by `appointment-svc`

| Event | Publisher | Payload | Action in `appointment-svc` |
|---|---|---|---|
| **`encounter.finalised`** | Clinical Service (`M3`) | `eventId`, `appointmentId`, `encounterId`, `finalisedAt` | Idempotency check in `processed_events` → set `Appointment.status = 'COMPLETED'`, `QueueEntry.status = 'COMPLETED'`, `completedAt = finalisedAt` → emit `appointment.completed` + live queue broadcast. |

---

## 4. Transport & Reliability Rules (`OD-08`, `SRS-INT-25..29`)

1. **Prototype vs. Production (`OD-08`):** While the production event bus is undecided, `HttpEventBus` posts the JSON event envelope to configured internal webhook URLs (`NOTIFICATION_SVC_URL`, `CLINICAL_SVC_URL`, `REPORTING_SVC_URL`) asynchronously from an outbox worker so user-facing REST requests never block or fail on downstream SMS/reporting errors.
2. **At-Least-Once & Dead-Letter:** Outbox dispatcher retries transient failures with exponential backoff; after max retries, marks row `DEAD_LETTER` and emits an Admin alert log.
3. **Consumer Idempotency:** All event consumers must deduplicate on `eventId` via `appointment_svc.processed_events`.

---

## 5. Implementation Status

- **Outbox:** every published event is inserted into `appointment_svc.outbox_events` in the same transaction as the change (`src/events/outbox.js`). `OutboxDispatcher` delivers it right after commit and on a poll (`OUTBOX_POLL_INTERVAL_MS`), at least once, retrying with exponential backoff and jitter; after `OUTBOX_MAX_ATTEMPTS` it is `DEAD_LETTER` and an error-level alert is logged. Events with no configured consumer/transport are parked as `UNROUTED` and can be replayed. Multiple replicas are safe (`FOR UPDATE SKIP LOCKED` + claim lease).
- **Ordering:** not guaranteed across retries; consumers must tolerate out-of-order and duplicate delivery (AGENTS.md §8.4).
- **Envelope as sent:** `{ eventId, eventType, eventVersion, topic, source: "appointment-svc", occurredAt, correlationId, payload }` — `eventId` is the outbox row id and stays the same on every retry; `topic` duplicates `eventType` for prototype consumers; HTTP mode also sends `X-Correlation-ID`.
- **Published now:** `appointment.booked`, `appointment.rescheduled`, `appointment.cancelled` (only when the patient has a phone), `appointment.checked_in`, `appointment.started`, `appointment.completed`. `appointment.reminder_due` (`ENABLE_REMINDER_24H`, default on): written to the outbox at booking/reschedule with `next_attempt_at` = slot − 24 h, so it is only delivered when due; skipped when the slot is under 24 h away; marked `SUPERSEDED` on reschedule, cancel and no-show. Payload: the booked-SMS fields. `queue.called` (`ENABLE_QUEUE_CALLED_SMS`, default off): on call, with `queueEntryId`, `appointmentId`, `patientId`, `queueNumber`, `patientName`, `patientPhone`, `doctorName`, `clinicName`, `clinicPhone`. A reminder that is already being sent when the appointment changes may still go out (at least once).
- **Consumed:** `encounter.finalised` via `POST /internal/events` (envelope) or `POST /internal/events/encounter-finalised` (payload). When an `eventId` is supplied it is recorded in `processed_events` in the same transaction, so a redelivery is ignored; if the change is rejected the id is not recorded and the event can be retried.
