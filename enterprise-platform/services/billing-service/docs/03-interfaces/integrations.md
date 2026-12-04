# Integrations

| System | Intended relationship | Current status |
|---|---|---|
| Identity Service | Issuer/audience/JWKS-backed JWT and role claim | JWT verification implemented from environment configuration; no Identity contract/test environment supplied |
| API Gateway | Client routing and edge controls | Not wired; direct service routes remain independently authenticated/authorized |
| PostgreSQL / Neon | Billing-owned financial persistence | `pg` pool uses `sslmode=require`, TLS certificate verification, bounded pool; migration is proposed and unexecuted |
| Clinical Service | `consultation.completed.v1` charge event | Internal consumer logic only; no event transport or approved payload schema |
| Laboratory Service | `lab.results.validated.v1` charge event | Internal consumer logic only; no event transport or approved payload schema |
| Pharmacy Service | `medication.dispensed.v1` charge event | Not supported until product/tariff mapping is approved |
| Reporting / Notification | Consume payment and settlement events | Outbox records only; broker and dispatcher absent |
| Patient Service | Patient lookup and identity display | No synchronous call, database read, or patient name in API; patient scope/lookup contract absent |
| Mobile Money / Insurance | External payment settlement | No provider calls/callbacks/reconciliation; Insurance/Corporate posting blocked |
| Sync Service | Offline payment reconciliation | Not implemented; OD-04 and Module 10 policy apply |

The service never queries another microservice database. Cross-service IDs are stored as logical references. No synchronous downstream call runs inside a billing transaction.
