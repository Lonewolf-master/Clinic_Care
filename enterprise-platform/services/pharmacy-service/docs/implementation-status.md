# Implementation status — pharmacy-svc (M5)

| Item | Status | Where |
|---|---|---|
| FR-PHA-03 Stock movements (receive, adjust, write-off, history) | Done | `src/services/inventory-service.js`, `test/inventory.test.js` |
| FR-PHA-04 Low-stock flag and `pharmacy.stock.low.v1` | Done (delivered to NOTIFICATION_SVC_URL when set) | `src/services/stock-alerts.js` |
| FR-PHA-06 Formulary management | Done | `src/services/formulary-service.js` |
| INT-PHA-03 Inventory query | Done | `GET /api/v1/inventory` |
| SRS-BRL-12 Stock never negative | Done (row lock + CHECK) | concurrency test |
| SRS-BRL-13 Immutable stock history | Done (trigger) | migration 001 |
| FR-PHA-01 Prescription queue and `prescription.created.v1` intake | Done | `src/services/prescription-service.js`, `test/prescriptions.test.js` |
| FR-PHA-02 / SRS-BRL-05 Dispense, partial and zero-stock handling | Done | dispense tests incl. concurrency |
| FR-PHA-05 Cancellation (OD-PHA-004) | Done (recommendation, pending sign-off) | |
| Outbox delivery, audit to identity-svc | Done | `src/events/dispatcher.js`, `test/dispatcher.test.js` |
| Gateway routes, Docker Compose service | Done | root `docker-compose.yml`, gateway `routes/index.js` |
| OD-PHA-003 controlled substances | Open (flag stored, copied into dispense audit) | |

## Deviations from the specification (to be confirmed)

- Schema `pharmacy_svc` (platform convention) instead of `pharmacy_db`; migrations use the shared SQL migrator, not Flyway.
- Paths are under `/api/v1/...` (platform convention) instead of `/api/...`.
- Event names carry a version suffix: `pharmacy.stock.low.v1`, `pharmacy.stock.received.v1`, `pharmacy.drug.dispensed.v1`.
- `stock_movement` gains `batch_number` and `stock_after`; a CHECK ties the sign of `quantity` to the movement type.
- Derived endpoints (not listed in api.md): `GET /drugs`, `GET /drugs/{id}`, `GET /drugs/categories`, `POST /inventory/adjust`,
  `GET /prescriptions/{id}`, `POST /prescriptions/{id}/cancel`, `POST /internal/events` (event intake over HTTP, OD-08).
- `prescription` gains cancellation columns; `dispense_record` gains `quantity_requested`. An item is complete when its
  latest dispense met the quantity asked for; the prescription is DISPENSED when every prescribed drug is complete.
- The dispense response adds `quantityRequested`, `dispenseId`, `batchNumber` per item and a `rejected` list.
- `pharmacy.drug.dispensed.v1` carries `dispenseIds` (one per item) instead of a single `dispenseId`.
- Reading one prescription is audited (`PRESCRIPTION_VIEWED`); the queue list is not (open: confirm with security).
- See `06-decisions/open-decisions.md` "Implementation notes" for choices made where the docs are silent.
