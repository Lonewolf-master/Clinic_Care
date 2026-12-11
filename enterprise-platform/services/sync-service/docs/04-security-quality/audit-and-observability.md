# Audit and Observability — Synchronisation Service

## Source baseline

- ClinicCare_Offline_Operations_Synchronisation_Module_Consolidated_v1.0.docx
- FRS synchronisation requirements and SRS M10 / synchronisation interfaces
- Status: draft for review; open decisions remain in [`../06-decisions/open-decisions.md`](../06-decisions/open-decisions.md)

## Audit requirements

The service must append audit records for:

- Sync session creation, activation, retry and closure.
- Batch acceptance and rejected operation outcomes.
- UUID reconciliation and cross-reference mapping changes.
- Conflict creation, preservation of both versions, assignment and resolution.
- Administrative cancellation or forced retry actions.
- Changes to sync policy/configuration.

Audit records must identify actor or system principal, action, target, timestamp, correlation ID, and outcome. Do not copy patient names, demographics, clinical notes, payment details or full offline payloads into audit records.

## Observability

Record bounded, non-PHI operational metrics for:

- Successful and rejected batches.
- Queue/backlog size and oldest pending operation age.
- Conflict count and unresolved conflict age.
- Retry attempts and dead-letter/recovery counts.
- Push and pull latency.
- Database and dependency availability.
- Reconciliation success and provisional-ID mapping failures.

Logs must use structured fields and the platform correlation/request ID. Redact operation payloads and patient/business identifiers unless their opaque IDs are operationally necessary. Never log credentials or token values.

## Health

- `/health/live` reports process liveness and must not require database access.
- `/health/ready` verifies the database and required migrations only if the approved sync persistence implementation is active.
- Dependency failures must be represented as service unavailable, not silent sync success.

## Open decisions

Retry, retention, conflict-resolution and alerting targets are not approved numeric values. Metric names, alert thresholds and audit retention must follow an authorised operational policy before production activation.
