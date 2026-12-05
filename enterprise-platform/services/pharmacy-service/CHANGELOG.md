# Changelog — pharmacy-service (pharmacy-svc, Module M5)

All notable changes to this service are documented here (Keep a Changelog).

## [Unreleased]
### Changed
- `prescription.created.v1` intake (`POST /api/v1/internal/events`, `receiveEvent`): `data.patientName` is now optional and nullable (OD-PHA-007, FR-CLN-05, SRS-INT-28). clinical-svc stores only the patient id and cannot resolve names while OD-CLN-006 is open, so events without a name were rejected and would have been dead-lettered. Prescriptions without a name show `patientName: null` in `GET /api/v1/prescriptions` and `GET /api/v1/prescriptions/{id}`; consumers must handle null. Non-breaking for producers that still send the name.
- Migration `004_prescription_patient_name_optional.sql`: `prescription.patient_name` drops NOT NULL. Expand-only and repeat-safe; deploy before clinical-svc sends prescriptions. Rollback only after backfilling NULLs.
### Security
- Existing `GET /api/prescriptions` (`listPrescriptions`), `GET /api/prescriptions/{id}` (`getPrescription`), `POST /api/prescriptions/{id}/dispense` (`dispensePrescription`), `POST /api/prescriptions/{id}/cancel` (`cancelPrescription`), inventory routes (`listInventory`, `receiveStock`, `adjustStock`, `listStockMovements`), and formulary routes (`listDrugs`, `listDrugCategories`, `getDrug`, `createDrug`, `updateDrug`) now veto matching signed `deniedPermissions` action codes before existing role checks. Old tokens default to an empty deny list; role mappings and object policies are unchanged (NFR-SEC-02, SRS-SEC-12).
- If a signed `permissions` array is present, its action-code allow-list must also include the route action before existing role checks; absence preserves legacy role-based access.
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

- Migration 003: `prescription` and `dispense_record` (with `quantity_requested`, so partial items stay open).
- Prescription intake (SRS-INT-28): `POST /api/v1/internal/events` consumes `prescription.created.v1` with
  `X-Internal-Token`; idempotent on eventId and prescriptionId.
- Queue and detail (FR-PHA-01): `GET /api/v1/prescriptions?status` (oldest first), `GET /api/v1/prescriptions/{id}`
  with dispense history (audited as PRESCRIPTION_VIEWED).
- Dispense (FR-PHA-02, SRS-BRL-05, OD-PHA-001 Option A): `POST /api/v1/prescriptions/{id}/dispense` — zero-stock items
  rejected while the others are dispensed, all-zero → 422 with a per-item breakdown, short stock dispenses what is
  available; DISPENSED / PARTIALLY_DISPENSED; publishes `pharmacy.drug.dispensed.v1`.
- Cancel (OD-PHA-004 recommendation): `POST /api/v1/prescriptions/{id}/cancel` — PHARMACY / ADMIN, PENDING only, reason required.
- Outbox dispatcher: audit entries to identity-svc, events to the Notification / Reporting services when configured,
  retries with backoff, DEAD_LETTER plus an error log after the last attempt.
