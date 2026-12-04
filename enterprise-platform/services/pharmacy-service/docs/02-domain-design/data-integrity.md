# Data Integrity — M5 Pharmacy and Inventory Management

---

## Integrity Constraints Overview

| Constraint | Mechanism | Rule |
|-----------|-----------|------|
| Non-negative stock | DB CHECK + atomic procedure | `current_stock >= 0` always |
| Zero-stock rejection | Stored procedure pre-check | Dispense aborted if stock = 0 (SRS-BRL-05) |
| Immutable stock movements | DB TRIGGER | UPDATE/DELETE on `stock_movement` raises exception |
| Drug soft-delete only | Application layer | `drug.is_active = FALSE`; never hard-delete |
| Prescription deduplication | ON CONFLICT DO NOTHING | Idempotent event consumer (SRS-INT-28) |
| Atomic stock decrement | DB transaction + FOR UPDATE | No partial updates; rollback on failure |
| PHI never in errors | Application layer | SRS-SEC-12; SRS-ERR-08 |

---

## Referential Integrity

| Child | FK Column | Parent | On Delete |
|-------|-----------|--------|-----------|
| drug_inventory | drug_id | drug | RESTRICT |
| stock_movement | drug_id | drug | RESTRICT |
| dispense_record | prescription_id | prescription | RESTRICT |
| dispense_record | drug_id | drug | RESTRICT |

**Drug records must never be hard-deleted.** Referenced by `stock_movement` and `dispense_record`; deletion would destroy the audit trail. Deactivate via `is_active = FALSE`.

---

## Stock Consistency Rules

### Current Stock = Sum of All Movements

The `drug_inventory.current_stock` column is a materialized aggregate and must at all times satisfy:

```
current_stock = SUM(quantity) FROM stock_movement WHERE drug_id = :id
```

This invariant is maintained by always updating `drug_inventory.current_stock` within the same transaction as any `stock_movement` INSERT. The stored procedure `pharmacy_db.dispense_drug()` enforces this atomically.

### Stock Can Never Go Negative

The `CHECK (current_stock >= 0)` constraint on `drug_inventory` is the last line of defence. The application-level check in the dispense stored procedure provides early rejection with a user-friendly error code. If both fail simultaneously (concurrent race), the DB constraint fires and the transaction rolls back.

### Stock Corrections Use ADJUSTED Movements

Erroneous stock entries are corrected by inserting a new `stock_movement` row with `movement_type = 'ADJUSTED'` and a signed `quantity` (positive to increase, negative to decrease). The original erroneous row is never deleted or modified.

---

## Prescription Idempotency

The Pharmacy Service subscribes to the `prescription.created.v1` event (SRS-INT-28). To handle duplicate deliveries:

```sql
INSERT INTO pharmacy_db.prescription (...)
VALUES (...)
ON CONFLICT (prescription_id) DO NOTHING;
```

If the INSERT returns 0 rows affected, the event is a duplicate and processing halts without error.

---

## Dispense Transaction Sequence

The following must execute as a single ACID transaction:

```
BEGIN;
  SELECT current_stock FROM drug_inventory WHERE drug_id = :id FOR UPDATE;
  -- Check: if current_stock = 0 → ROLLBACK; return ERR_OUT_OF_STOCK
  INSERT INTO dispense_record (...);
  INSERT INTO stock_movement (movement_type='DISPENSED', quantity=-N, reference_id=dispense_id);
  UPDATE drug_inventory SET current_stock = current_stock - N WHERE drug_id = :id;
COMMIT;
```

If any step fails, the entire transaction rolls back and no state is changed. The `FOR UPDATE` lock prevents concurrent over-dispense of the same drug.

---

## Prescription Status Validity

Valid status transitions (enforced at application layer):

| From | To | Trigger |
|------|----|---------|
| PENDING | DISPENSED | All items fully dispensed |
| PENDING | PARTIALLY_DISPENSED | At least one item dispensed; at least one not dispensed (stock insufficient) |
| PENDING | CANCELLED | Staff cancels the prescription |
| PARTIALLY_DISPENSED | DISPENSED | Remaining items dispensed |
| DISPENSED | — | Terminal; no further transitions |
| CANCELLED | — | Terminal; no further transitions |

Attempting an invalid transition returns HTTP 422 `ERR_BUSINESS_RULE`.

---

## Audit Trail Completeness

Every state-changing operation must produce an audit log entry (SRS-AUD-01):

| Operation | Tables modified | Audit event |
|-----------|----------------|-------------|
| Dispense drug | dispense_record, stock_movement, drug_inventory | `pharmacy.drug.dispensed` |
| Receive stock | stock_movement, drug_inventory | `pharmacy.stock.received` |
| Adjust stock | stock_movement, drug_inventory | `pharmacy.stock.adjusted` |
| Add drug | drug, drug_inventory | `pharmacy.drug.created` |
| Deactivate drug | drug | `pharmacy.drug.deactivated` |
| Update threshold | drug | `pharmacy.drug.threshold_updated` |

The audit log includes `userId`, `timestamp`, resource identifiers, and old/new values where applicable. PHI field values are never included in audit log entries (SRS-ERR-08).
