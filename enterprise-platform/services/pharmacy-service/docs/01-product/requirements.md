# Functional Requirements — M5 Pharmacy and Inventory Management

**Source:** ClinicCare SRS v1.0 §4.5  
**Microservice:** Pharmacy Service

---

## FR-PHA-01 — Receive and Display Prescriptions

**[FR-PHA-01] SHALL** The system SHALL receive prescriptions from the Clinical module and display them to pharmacy staff.

**Detail:**
- Prescription view SHALL include: patient name, patient ID, prescribing doctor, encounter date, and all prescribed items
- Trigger: `prescription.created` async event published by Clinical Service when a doctor creates a prescription
- Prescriptions SHALL be automatically visible to the Pharmacy module on receipt (no manual polling required)
- Pharmacy staff SHALL be able to filter by status: PENDING, DISPENSED, PARTIALLY_DISPENSED
- Prescription items include: drug name (from formulary), dosage, frequency, duration, route, notes

**Default query:** `GET /api/prescriptions?status=PENDING`

---

## FR-PHA-02 — Dispense Medications

**[FR-PHA-02] SHALL** The system SHALL allow pharmacy staff to dispense medications against a prescription.

**Detail:**
- Partial dispensing SHALL be supported when stock is insufficient for a full prescription
- Dispense record SHALL include:
  - Dispensing staff ID (FK → User)
  - Timestamp (UTC ISO 8601)
  - Quantity dispensed per drug
  - Batch number (if applicable; optional field)
- Prescriptions SHALL be marked with one of:
  - `DISPENSED` — all items fully dispensed
  - `PARTIALLY_DISPENSED` — at least one item partially dispensed due to insufficient stock
  - `PENDING` — not yet dispensed
- Each dispense action SHALL decrement stock in real time (see FR-PHA-03)
- Each dispense action SHALL create a stock movement record of type `DISPENSED`

**Endpoint:** `POST /api/prescriptions/{id}/dispense`

---

## FR-PHA-03 — Drug Inventory Management

**[FR-PHA-03] SHALL** The system SHALL maintain a drug inventory with current stock levels.

**Detail:**
- Each stock movement (dispensing, receipt, adjustment) SHALL be recorded with:
  - Movement type: `DISPENSED`, `RECEIVED`, `ADJUSTED`, `EXPIRED`, `DAMAGED`
  - Reason (free text)
  - User performing the action (FK → User)
  - Timestamp (UTC ISO 8601)
  - Quantity (positive for receipt/adjustment-in, negative for dispensing/adjustment-out)
- Inventory SHALL be updated in real time on each dispense action
- Current stock level per drug = sum of all stock movements for that drug
- Inventory visible at: `GET /api/inventory`

---

## FR-PHA-04 — Low-Stock Alerts

**[FR-PHA-04] SHALL** The system SHALL generate low-stock alerts when any drug falls below a configurable minimum quantity.

**Detail:**
- Alert SHALL be displayed in-app to users with Pharmacy and Admin roles
- Alert threshold SHALL be configurable per drug (field: `minimumStockLevel` on Drug entity)
- Alert triggers when: current stock level ≤ minimumStockLevel
- Alert SHALL be re-evaluated after each stock movement
- Procurement workflow (purchase order, automated reorder) is **out of scope**; alert only

---

## FR-PHA-05 — Prevent Zero-Stock Dispensing

**[FR-PHA-05] SHALL** The system SHALL prevent dispensing a drug that has zero stock.

**Business Rule:** SRS-BRL-05 (hard rule — no override permitted)

**Detail:**
- Trigger: Pharmacy staff initiates dispense; condition: stock = 0 for one or more items
- System SHALL reject the dispense attempt for the zero-stock drug
- Error message SHALL identify the specific drug name and current stock level (0)
- Alternative dispensing options SHALL be presented to the user:
  - Partial dispensing of remaining items (if at least one item has stock > 0)
  - Substitution (if pharmacy staff has an equivalent in stock)
- HTTP response: 422 Unprocessable Entity with `ERR_BUSINESS_RULE`

---

## FR-PHA-06 — Drug Catalogue (Formulary)

**[FR-PHA-06] SHALL** The system SHALL support a configurable drug catalogue (formulary).

**Detail:**
- Formulary fields:
  - `drugName` — generic name (required)
  - `brandName` — brand/trade name (optional)
  - `unit` — dispensing unit, e.g., tablet, ml, vial (required)
  - `category` — therapeutic category (required)
  - `dosageForms` — available forms, e.g., tablet, capsule, injection (required)
  - `isControlledSubstance` — boolean flag (required)
  - `minimumStockLevel` — low-stock alert threshold (required; default 0 means no alert)
  - `isActive` — boolean; inactive drugs not dispensable (required)
- Drug catalogue is managed by Admin role
- Drug catalogue SHALL be cached on Android tablet for offline use (SRS-INT-31)
- Reference data only on tablet — not editable offline

---

## Traceability Matrix

| FR | SRS-BRL | Test Case | Sprint |
|----|---------|-----------|--------|
| FR-PHA-01 | — | TC-PHA-001 | 5 |
| FR-PHA-02 | — | TC-PHA-002 | 5 |
| FR-PHA-03 | — | TC-PHA-003 | 5 |
| FR-PHA-04 | — | TC-PHA-004 | 5 |
| FR-PHA-05 | SRS-BRL-05 | TC-PHA-005 | 5 |
| FR-PHA-06 | — | TC-PHA-006 | 5 |
