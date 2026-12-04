# Business Rules — M5 Pharmacy and Inventory Management

**Source:** ClinicCare SRS v1.0 §14 (Business Rules)

---

## SRS-BRL-05 — No Dispensing with Zero Stock (Hard Rule)

| Attribute | Value |
|-----------|-------|
| Rule ID | SRS-BRL-05 |
| Rule Name | No dispensing with zero stock |
| Service | Pharmacy Service |
| Related Requirement | FR-PHA-05 |
| Priority | **HARD RULE — no override permitted** |

**Description:**  
Pharmacy SHALL NOT dispense a drug with zero stock quantity. Partial dispensing is permitted when stock > 0.

| Trigger | Condition | Expected Outcome |
|---------|-----------|-----------------|
| Pharmacist initiates dispensing | Stock = 0 for one or more requested drugs | Dispensing rejected; error message shown with drug name and stock level |

**Implementation:**
```
// Pre-condition check in dispense service layer
if (drug.currentStockLevel === 0) {
  throw BusinessRuleViolation({
    code: 'ERR_BUSINESS_RULE',
    ruleId: 'SRS-BRL-05',
    message: `Cannot dispense ${drug.drugName}: current stock is 0`,
    currentStock: 0,
    drugId: drug.drugId
  });
}
```

**HTTP Response:**
```json
{
  "status": "error",
  "error": {
    "code": "ERR_BUSINESS_RULE",
    "message": "Cannot dispense Amoxicillin 500mg: current stock is 0. Please consider partial dispensing of other items or offer a substitution.",
    "ruleId": "SRS-BRL-05",
    "requestId": "<uuid>",
    "timestamp": "<ISO 8601>"
  }
}
```

**Edge cases:**
- If a prescription has multiple items and only one item has zero stock: reject only that item; allow partial dispensing of the remaining items
- If all items have zero stock: reject entire dispense with per-item breakdown
- Partial dispensing with quantity > 0 but < requested: permitted (not a rule violation)

---

## SRS-BRL-11 (Implicit) — Prescription Owned by Clinical Service

**Description:**  
The Pharmacy Service does NOT modify prescriptions' clinical fields (drug, dosage, frequency, duration, route). It only updates `status` (PENDING → DISPENSED / PARTIALLY_DISPENSED) and appends dispense records. All clinical content in a prescription is owned by the Clinical Service.

**Implementation constraint:** Pharmacy Service's dispense endpoint only writes to `dispense_record` table and updates `prescription.status`; it does not modify `prescription.items`.

---

## SRS-BRL-12 (Implicit) — Stock Cannot Go Negative

**Description:**  
A stock movement SHALL NOT result in a negative `currentStockLevel` for any drug. Zero stock is the minimum; SRS-BRL-05 prevents any dispensing once zero is reached.

**Implementation:**
```
// Atomic check-and-decrement (database transaction)
UPDATE drug_inventory
SET current_stock = current_stock - :qty
WHERE drug_id = :drugId AND current_stock >= :qty
-- If 0 rows updated: insufficient stock
```

---

## SRS-BRL-13 (Implicit) — Stock Movements Are Immutable

**Description:**  
Stock movement records (stock_movement table) are append-only. Corrections are made by recording a new adjustment movement, not by editing or deleting existing records. This aligns with SRS-SEC-10 (audit log entries not modifiable).

**Implementation:** No `UPDATE` or `DELETE` permitted on `stock_movement` table. Corrections require a new row with type `ADJUSTED` and a reason explaining the correction.

---

## SRS-BRL-03 (Cross-module) — Finalised Encounter Lock

**Relevance to Pharmacy:** Prescription items within a finalised encounter are read-only. Pharmacy may still dispense against them (the dispense record is a separate entity owned by Pharmacy Service), but cannot see or modify the clinical prescription content after finalisation.

---

## SRS-SEC-11 (Cross-module) — Clinical Records Traceable to Author

**Relevance to Pharmacy:** Dispense records SHALL record the dispensing user ID (`dispensedBy`) and SHALL be traceable to an authenticated session. The system must reject any dispense attempt that does not carry a valid JWT.

---

## Decision Table — Dispense Outcome vs. Stock

| Item Stock | Requested Qty | Partial Allowed? | Outcome |
|------------|--------------|------------------|---------|
| 0 | Any | N/A | REJECTED — SRS-BRL-05 |
| > 0, < requested | Any | Yes (stock > 0) | PARTIAL — dispense available qty |
| ≥ requested | Any | N/A | FULL — dispense requested qty |
| 0 (one item in multi-item Rx) | — | Yes (other items) | Reject zero-stock item; dispense others |
