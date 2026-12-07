# Events

## Event envelope

Events written to `patient_svc.outbox_events` include an `eventId`, `eventName`, version, occurrence timestamp, and resource identifiers. Publishers should treat delivery as at least once and consumers should deduplicate using `eventId`.

## Current event types

| Event | When emitted | Current payload fields |
|---|---|---|
| `patient.registered` | New patient registration | `eventId`, `eventName`, `version: 1`, `occurredAt`, `patientId`, `clinicId` |
| `patient.updated` | Staff update, patient self-update, or deactivation | `eventId`, `eventName`, `version: 1`, `occurredAt`, `patientId`, `clinicId`, `changedFields` |

Deactivation uses `patient.updated` with `changedFields: ["status"]`; there is no dedicated deactivation event.

## Delivery status

Patient changes and outbox rows are committed together. A background process drains pending rows, retries failures up to `OUTBOX_MAX_ATTEMPTS` (default 5), and marks exhausted rows DEAD. The current publisher is an in-process Node event emitter, not Kafka/RabbitMQ or another durable broker. The repository publisher/subscriber stubs are not connected to an external message platform.

## Evolution and consumer guidance

- Additive payload changes should increment/define an event schema version and be coordinated with consumers.
- Do not place unnecessary sensitive demographic or authentication data in event payloads; current payloads contain identifiers and changed-field names only.
- Consumers must tolerate retries and deduplicate events by `eventId`.
- Broker selection, durability, dead-letter alerting, and delivery guarantees require deployment decisions.
