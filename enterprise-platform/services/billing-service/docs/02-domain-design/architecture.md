# Architecture

```mermaid
flowchart LR
  Client[Cashier / Admin client] --> Gateway[API Gateway<br/>not wired in this increment]
  Gateway -. pending route .-> API[Express API<br/>JWT + role middleware]
  API --> Controller[Billing controllers]
  Controller --> Service[Billing application service]
  Service --> Repo[Billing repository]
  Repo --> DB[(Billing-owned PostgreSQL)]
  Repo --> Outbox[Transactional event outbox]
  Outbox -. no dispatcher / broker OD-08 .-> Consumers[Reporting / Notification]
  Clinical[Clinical event] -. proposed envelope; no transport .-> Service
  Lab[Laboratory event] -. proposed envelope; no transport .-> Service
```

HTTP flow follows Route → middleware/validation → controller → application service → repository → Billing-owned database. Repositories use parameterized PostgreSQL statements; database transactions protect payment, receipt numbering, outbox, tariff audit, and manual-line updates.

The process validates JWTs against an externally configured remote JWKS and checks role membership at each business route. No service-to-service database access occurs. Patient and encounter IDs are logical identifiers only.

The proposed event consumer is directly callable by application code/tests, not exposed to HTTP and not connected to a broker. Outbox rows are durable records only. Gateway, Identity, migration tooling, metrics, and dispatch integrations remain platform-level work.
