# Audit and observability

- HTTP correlation middleware generates/propagates `X-Correlation-ID`; successful/error responses include it.
- Startup, shutdown, idle pool errors, and unexpected request failures are emitted as structured JSON without payloads or PHI.
- Tariff create/update audit rows capture actor, action, target service code, timestamp, idempotency key/hash, and after/before JSON (updates require a reason).
- Payments, invoices, and line items are persisted as financial records; no separate general-purpose payment audit history or access-read audit is implemented.
- Payment/settlement outbox records share a transaction with the payment but remain pending without dispatch metrics or retry policy.
- Health endpoints are authenticated. Liveness does not query dependencies; readiness verifies PostgreSQL connection/schema presence.

No metrics/tracing backend, service-level rate limits, delivery alerting, dead-letter handling, audit retention, or approved SLOs were supplied. Do not infer event delivery from an outbox row.
