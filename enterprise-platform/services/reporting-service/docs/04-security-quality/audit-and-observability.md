# Audit and observability

- Request correlation ID is validated/generated, echoed in response headers/envelopes, and included in export audit rows.
- Structured JSON logs contain service, severity, correlation, route, and safe error code; no payloads or PHI are logged.
- `report_generation_logs` captures successful report query user ID, report type, permitted non-PII filters, UTC time, and correlation ID. `report_export_logs` additionally captures format and language. The migration prevents row update/delete.
- Projection inbox stores only event ID/type/source service, occurrence/correlation timestamps, and payload digest; event bodies are not persisted.
- `NO_EVENTS`/last processed time let clients distinguish missing projection input from actual zero counts. It does not prove a 60-second event SLA.
- Liveness is process-only. Readiness checks database connectivity plus required projection tables.

No central Audit Service integration, metrics, tracing, event lag monitor, delivery backlog, export failure alert, retention policy, or approved SLO exists. Do not claim real-time availability or audit delivery to another service.
