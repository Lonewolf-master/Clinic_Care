# Domain Events Specification — Module M2

Combines `CC-M2-SPEC-v1.0` §6 and `CC-M2-CONS-v1.1` §10.2–10.3.

---

## 1. Event Envelope Standard (`SRS-INT-25..29`)

Every outbox domain event carries:
- **`eventId`:** Unique `UUID` (for consumer idempotency)
- **`eventType`:** Versioned or explicit event name
- **`eventVersion`:** e.g. `"1.0"`
- **`occurredAt`:** ISO 8601 UTC timestamp
- **`correlationId`:** Propagated `X-Correlation-ID` (`SRS-INT-24`)
- **`payload`:** PHI-minimized domain payload (zero clinical notes/diagnoses)

The interim HTTP handoff sends only event metadata and an empty `data` object; it does not forward these domain payload fields.

---

## 2. Events Published by `appointment-svc`

| Event (`SPEC` / `CONS` Name) | Trigger | Consumers | Key Payload Fields | Status / Notes |
|---|---|---|---|---|
| **`appointment.booked`** *(CONS: `appointment.scheduled`)* | `POST /api/appointments` succeeds | Notification Svc (`M10`) | `appointmentId`, `patientId`, `patientName`, `patientPhone`, `doctorName`, `appointmentDate`, `timeSlot`, `clinicName` | Routed over HTTP as metadata only; dispatch disabled pending `OD-05` / `OD-M2-10`. |
| **`appointment.rescheduled`** *(CONS `CMP-APT-003`)* | Reschedule succeeds | Notification Svc (`M10`) | `appointmentId`, `patientId`, `patientPhone`, `oldDate`, `oldTimeSlot`, `newDate`, `newTimeSlot`, `doctorName` | Routed as metadata only; dispatch disabled pending `OD-05`. |
| **`appointment.cancelled`** | `PUT /api/appointments/{id}/cancel` succeeds | Notification Svc (`M10`) | `appointmentId`, `patientId`, `patientPhone`, `cancellationReason`, `appointmentDate`, `timeSlot` | Routed as metadata only; dispatch disabled pending `OD-05`; do not include clinical reason text in notification content. |
| **`appointment.reminder_due`** *(24h reminder, `FRS FR-APT-10`)* | Scheduled 24h before `appointmentDate + timeSlot` | Notification Svc (`M10`) | `appointmentId`, `patientId`, `patientPhone`, `appointmentDate`, `timeSlot`, `doctorName` | Routed as metadata only; dispatch disabled pending `OD-05`; trigger policy remains subject to `OD-M2-09`. |
| **`appointment.checked_in`** | Check-in or Walk-in succeeds | None approved | `appointmentId`, `patientId`, `doctorId`, `queueEntryId`, `isWalkIn` | Remains `UNROUTED` until a compatible Clinical consumer contract is approved. |
| **`queue.called`** *(`FRS FR-APT-11`, `CONS §10.2`)* | Queue entry moves to `CALLED` (or called) | Notification Svc (`M10`) | `queueEntryId`, `patientId`, `patientPhone`, `queueNumber`, `doctorName` | Optional (`Could Have`); routed as metadata only when enabled; delivery disabled pending `OD-05`. |
| **`appointment.started`** *(CONS: `queue.consultation_started`)* | `PUT /api/queue/{id}/call` transitions to `IN_PROGRESS` / `IN_CONSULTATION` | None approved | `appointmentId`, `patientId`, `doctorId`, `queueEntryId`, `calledAt` | Remains `UNROUTED` until a compatible Clinical consumer contract is approved. |
| **`appointment.completed`** | `encounter.finalised` processed | None approved | `appointmentId`, `doctorId`, `isWalkIn`, `waitTimeMinutes`, `durationMinutes`, `completedAt` | Remains `UNROUTED` until a compatible Reporting consumer contract is approved. |

---

## 3. Events Consumed by `appointment-svc`

| Event | Publisher | Payload | Action in `appointment-svc` |
|---|---|---|---|
| **`encounter.finalised`** | Clinical Service (`M3`) | `eventId`, `appointmentId`, `encounterId`, `finalisedAt` | Idempotency check in `processed_events` → set `Appointment.status = 'COMPLETED'`, `QueueEntry.status = 'COMPLETED'`, `completedAt = finalisedAt` → emit `appointment.completed` + live queue broadcast. |

---

## 4. Transport & Reliability Rules (`OD-08`, `SRS-INT-25..29`)

1. **Approved interim transport (`OD-08`):** `HttpEventBus` posts a metadata-only envelope to Notification for `appointment.booked`, `appointment.rescheduled`, `appointment.cancelled`, `appointment.reminder_due`, and optional `queue.called`. Clinical and Reporting URLs do not imply approved mappings; unsupported topics remain `UNROUTED`. Async broker selection is deferred.
2. **At-Least-Once & Dead-Letter:** Outbox dispatcher retries transient failures with exponential backoff; after max retries, marks row `DEAD_LETTER` and emits an Admin alert log.
3. **Consumer Idempotency:** All event consumers must deduplicate on `eventId` via `appointment_svc.processed_events`.

---

## 5. Implementation Status

- **Outbox:** every event is inserted into `appointment_svc.outbox_events` in the same transaction as the change (`src/events/outbox.js`). `OutboxDispatcher` sends after commit and on a poll (`OUTBOX_POLL_INTERVAL_MS`), at least once, retrying delivery failures with exponential backoff and jitter; after `OUTBOX_MAX_ATTEMPTS` it is `DEAD_LETTER` and an error-level alert is logged. Events without an approved consumer are `UNROUTED`; replay requires an approved route and consumer behavior. Multiple replicas are safe (`FOR UPDATE SKIP LOCKED` + claim lease).
- **Ordering:** not guaranteed across retries; consumers must tolerate out-of-order and duplicate delivery (AGENTS.md §8.4).
- **Envelope as sent:** HTTP sends `{ eventId, eventType, timestamp, source, correlationId, data: {} }`; patient-specific event payloads are not forwarded.
- **Produced topics:** Appointment lifecycle actions write events to the outbox. The five notification topics above can be routed; `appointment.checked_in`, `appointment.started`, and `appointment.completed` remain `UNROUTED` until compatible consumers are approved. `appointment.reminder_due` (`ENABLE_REMINDER_24H`, default on) is written at booking/reschedule with `next_attempt_at` = slot − 24 h, skipped when under 24 h away, and marked `SUPERSEDED` on reschedule, cancel, and no-show. `queue.called` (`ENABLE_QUEUE_CALLED_SMS`, default off) is also queued on call. Notification delivery itself is disabled pending `OD-05`.
- **Consumed:** `encounter.finalised` via `POST /internal/events` (envelope) or `POST /internal/events/encounter-finalised` (payload). When an `eventId` is supplied it is recorded in `processed_events` in the same transaction, so a redelivery is ignored; if the change is rejected the id is not recorded and the event can be retried.
