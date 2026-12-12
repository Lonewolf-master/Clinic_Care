# Audit and observability

## Request observability

- A valid incoming `X-Correlation-ID` UUID is propagated; otherwise the service creates one and returns it in the response header.
- API envelope metadata and API errors include the request ID.
- Request logging uses Pino and configured `LOG_LEVEL`; logger configuration redacts sensitive fields.
- Health check is `GET /health`; it is a liveness endpoint, not a full dependency readiness check.

## Audit records

`patient_svc.access_audit_log` records actor, role, action, resource type/ID, source IP, outcome, details, and correlation ID. Patient field changes are separately retained in `patient_svc.patient_audit_history` with previous/new values and change type. Both tables have database triggers preventing UPDATE, DELETE, and TRUNCATE.

Audit events include registration, duplicate decision, search/view, update, deactivation, history access, photo actions, portal authentication/profile actions, and offline sync outcomes as implemented in the respective flows. Not every denial path necessarily creates the same record; review service behavior for a particular action.

## Outbox operations

Outbox rows move through PENDING, PUBLISHED, DEAD, or UNROUTED. Exhausted events are logged when dead-lettered; unrouted events are warned and require an approved consumer before replay. Monitor pending age/count, retry frequency, unrouted volume, and dead-letter volume when deploying.

## Privacy and retention

Operational logs should not contain full patient records, credentials, access/refresh tokens, or OTP values. Audit data and outbox payloads contain sensitive identifiers and must be protected and retained according to the clinic's approved policy. Central audit forwarding is not yet connected.
