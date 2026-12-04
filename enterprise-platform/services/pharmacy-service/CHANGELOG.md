# Changelog — pharmacy-service (pharmacy-svc, Module M5)

All notable changes to this service are documented here (Keep a Changelog).

## [Unreleased]

### Added
- Service skeleton on the platform conventions: Express MVC layering (route → validator → controller → service →
  repository → model), response envelopes, English/French messages, `/health/live`, `/health/ready`, `/health`,
  OpenAPI 3.0.3 contract at `/docs/openapi.json` with Swagger UI at `/docs`, Dockerfile (port 3005).
- Migrations 001–002 (schema `pharmacy_svc`): `drug`, `drug_inventory` (`current_stock >= 0`, SRS-BRL-12),
  append-only `stock_movement` (UPDATE / DELETE / TRUNCATE refused by trigger, SRS-BRL-13), `outbox_events`,
  `processed_events`.
- Formulary (FR-PHA-06): `GET/POST /api/v1/drugs`, `GET/PATCH /api/v1/drugs/{id}` — Admin changes, unique active
  name (case-insensitive), deactivate / reactivate, never deleted; `GET /api/v1/drugs/categories` for autocomplete
  (OD-PHA-005 Option A).
- Inventory (FR-PHA-03, INT-PHA-03): `GET /api/v1/inventory` with the low-stock flag and filters,
  `POST /api/v1/inventory/receive`, `POST /api/v1/inventory/adjust` (ADJUSTED / EXPIRED / DAMAGED, derived),
  `GET /api/v1/inventory/{drugId}/movements`. Movements are serialised per drug by a row lock.
- Low-stock alert (FR-PHA-04): `pharmacy.stock.low.v1` queued in the outbox when a drug enters the low state;
  `pharmacy.stock.received.v1` on receipt; audit entries for identity-svc queued in the same transaction.
- Identity-svc access tokens (RS256 via JWKS); roles PHARMACY and ADMIN; restricted tokens refused.

### Not yet
- Prescriptions, dispensing and cancellation (FR-PHA-01/02/05), `prescription.created.v1` intake, outbox
  delivery, gateway wiring — next batch.
