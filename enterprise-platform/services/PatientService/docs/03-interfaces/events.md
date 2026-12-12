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

Patient changes and outbox rows are committed together. The HTTP outbox adapter posts a metadata-only envelope with `X-Internal-Token`; event payload fields containing patient or clinic data are not forwarded. No compatible consumers are approved for PatientService events, so the production route map is empty and `patient.registered` / `patient.updated` rows become `UNROUTED`, not `PUBLISHED`. Transient delivery errors are retried up to `OUTBOX_MAX_ATTEMPTS` (default 5), then marked `DEAD`.

`UNROUTED` is a terminal state until a consumer contract and route are approved; it is not retried automatically. Migration `006_outbox_unrouted_status.sql` adds the state to the existing outbox constraint without rewriting prior rows. The transport is HTTP for the interim implementation; selecting an asynchronous broker remains open.

## Evolution and consumer guidance

- Additive payload changes should increment/define an event schema version and be coordinated with consumers.
- Do not place unnecessary sensitive demographic or authentication data in event payloads; current payloads contain identifiers and changed-field names only.
- Consumers must tolerate retries and deduplicate events by `eventId`.
- Consumer mappings, replay procedure, broker selection, durability, dead-letter alerting, and delivery guarantees require approval.
