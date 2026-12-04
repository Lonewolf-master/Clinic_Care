# Implementation status — pharmacy-svc (M5)

| Item | Status | Where |
|---|---|---|
| FR-PHA-03 Stock movements (receive, adjust, write-off, history) | Done | `src/services/inventory-service.js`, `test/inventory.test.js` |
| FR-PHA-04 Low-stock flag and `pharmacy.stock.low.v1` | Done (queued in outbox; delivery next batch) | `src/services/stock-alerts.js` |
| FR-PHA-06 Formulary management | Done | `src/services/formulary-service.js` |
| INT-PHA-03 Inventory query | Done | `GET /api/v1/inventory` |
| SRS-BRL-12 Stock never negative | Done (row lock + CHECK) | concurrency test |
| SRS-BRL-13 Immutable stock history | Done (trigger) | migration 001 |
| FR-PHA-01 Prescription queue | Next batch | |
| FR-PHA-02 / SRS-BRL-05 Dispense, partial and zero-stock handling | Next batch | |
| FR-PHA-05 Cancellation (OD-PHA-004) | Next batch | |
| Outbox delivery, audit to identity-svc, gateway route | Next batch | |

## Deviations from the specification (to be confirmed)

- Schema `pharmacy_svc` (platform convention) instead of `pharmacy_db`; migrations use the shared SQL migrator, not Flyway.
- Paths are under `/api/v1/...` (platform convention) instead of `/api/...`.
- Event names carry a version suffix: `pharmacy.stock.low.v1`, `pharmacy.stock.received.v1`, `pharmacy.drug.dispensed.v1`.
- `stock_movement` gains `batch_number` and `stock_after`; a CHECK ties the sign of `quantity` to the movement type.
- Derived endpoints (needed by FR-PHA-03/06, not listed in api.md): `GET /drugs`, `GET /drugs/{id}`, `POST /inventory/adjust`.
- See `06-decisions/open-decisions.md` "Implementation notes" for choices made where the docs are silent.
