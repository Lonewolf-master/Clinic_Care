# Billing Service implementation summary

## Scope delivered

This change establishes an independently runnable, authenticated Billing Service under `enterprise-platform/services/billing-service/`, based on the supplied Module 6 specification. It includes an ESM/Express MVC-style API, PostgreSQL repository, a versioned schema proposal, JWT/JWKS verification, role checks, OpenAPI/Swagger, tests, Docker assets, and a structured documentation library.

Implemented API capabilities:

- Admin-managed tariff catalogue: list active tariffs, create a tariff, and update/deactivate a tariff with an audit reason and append-only before/after audit record.
- Cashier/Admin invoice and tariff lookup, including bounded pagination.
- Cashier/Admin manual tariff-line append to an unpaid invoice. The tariff supplies the price; client prices are rejected.
- Cashier payment collection for cash and Mobile Money, with mandatory Mobile Money reference, exact whole-XAF arithmetic, overpayment prevention, sequential receipts, and idempotent replay.
- PostgreSQL transactional outbox persistence for payment/settlement events.
- Internal idempotent billing-event application for consultation and laboratory proposals; no HTTP event endpoint or broker adapter is provided.
- JWT-protected health, readiness, and optional developer-documentation routes.

## Data integrity and security

Payments and invoice updates are committed in one database transaction with the invoice locked against concurrent overpayment. Number counters and the outbox participate in that transaction. Invoice lines, payments, tariff changes, and idempotency keys have database-level uniqueness/check constraints where appropriate. SQL values are parameterized. Unexpected HTTP fields are rejected, errors use a safe envelope, and printable HTML values are escaped.

Only authenticated principals with the configured Identity role claim can access routes. Admin-only tariff changes are audited; Cashier-only payment collection and Cashier/Admin reads are enforced inside the service. The service does not access another service database or retrieve patient names.

## Proposed implementation versus approved decisions

The supplied Module 6 file is the available feature source, but the referenced FRS/SRS originals and repository API standards/catalogs are absent. Route details, schema choices, role-claim configuration, and the proposed event payload shape therefore remain implementation proposals. The database migration is included but has not been applied or tested against PostgreSQL.

Important limitations and blockers:

- No approved broker (OD-08), event payload contract, upstream transport, or outbox dispatcher. The internal consumer is not connected to clinical/laboratory/pharmacy services, and invoice creation is not exposed as an API.
- No approved tariff seed values. Admins must populate tariffs before manual additions can work.
- Pharmacy billing is rejected until product-to-tariff pricing/payload mapping is approved.
- Insurance/Corporate settlement is rejected pending OD-12 payer and reconciliation policy. Cash and Mobile Money are supported.
- Discounts, credit notes/voids, cashier-shift reconciliation, receptionist balance access, patient lookup, signed receipts, offline payments, and report delivery are not implemented.
- Swagger and health routes require a valid JWT because the platform's public health/docs policy is absent.
- This service has no Gateway wiring, rate limiting, production migration runner, deployment automation, or runtime event delivery.

## Verification status

Focused unit, HTTP, and OpenAPI tests are included. They must be run after workspace dependencies are installed. No live PostgreSQL migration, integration, concurrency, Docker build, Gateway, or end-to-end Identity test has been performed. The completion report must not describe those checks as passing.

## Documentation map

Start with [docs/README.md](./docs/README.md). It links product requirements, design, interfaces, security/testing, operations, and open decisions. The canonical HTTP contract is [openapi/openapi.yaml](./openapi/openapi.yaml); operational setup is in [README.md](./README.md).
