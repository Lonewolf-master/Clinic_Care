# Acceptance Criteria — M5 Pharmacy and Inventory Management

Criteria are written in Gherkin (Given/When/Then) and map to FR-PHA-01..06. Test case IDs match the SRS traceability matrix.

---

## TC-PHA-001 — Prescription received and displayed (FR-PHA-01)

```gherkin
Scenario: Pharmacy staff sees a new prescription immediately after doctor creates it
  Given a doctor has an active encounter with patient "Marie Fon"
  And the doctor creates a prescription for "Amoxicillin 500 mg, 3×/day, 7 days"
  When the prescription.created event is published to the event bus
  Then the Pharmacy Service consumes the event within 5 seconds
  And the prescription appears in the PENDING queue
  And the queue entry shows: patient name, patient ID, prescribing doctor name, encounter date, drug name, dosage, frequency, duration, route

Scenario: Pharmacy staff can filter prescriptions by status
  Given prescriptions exist with statuses: PENDING, DISPENSED, PARTIALLY_DISPENSED
  When pharmacy staff selects the PENDING filter
  Then only PENDING prescriptions are shown
  When pharmacy staff selects the DISPENSED filter
  Then only DISPENSED prescriptions are shown
```

---

## TC-PHA-002 — Full dispense recorded correctly (FR-PHA-02)

```gherkin
Scenario: Full dispense of a prescription with sufficient stock
  Given drug "Amoxicillin 500 mg" has stock level 30
  And a PENDING prescription exists for "Amoxicillin 500 mg" qty 21
  When pharmacy staff dispenses the full prescription
  Then the dispense record is created with:
    | dispensingStaffId | <authenticated user UUID> |
    | timestamp         | <current UTC ISO 8601>    |
    | quantityDispensed | 21                        |
  And the prescription status becomes DISPENSED
  And stock level for "Amoxicillin 500 mg" decreases to 9
  And a stock movement record is created with type DISPENSED qty -21

Scenario: Prescription status is PARTIALLY_DISPENSED when items are partially filled
  Given drug "Metformin 500 mg" has stock level 10
  And a prescription requests 30 tablets of "Metformin 500 mg"
  When pharmacy staff dispenses 10 (available quantity)
  Then the prescription status becomes PARTIALLY_DISPENSED
  And stock level for "Metformin 500 mg" becomes 0
```

---

## TC-PHA-003 — Inventory updated in real time (FR-PHA-03)

```gherkin
Scenario: Stock level decreases immediately after dispense
  Given drug "Paracetamol 500 mg" has stock 100
  When pharmacy staff dispenses 10 tablets against prescription PX-001
  Then GET /api/inventory returns stock 90 for "Paracetamol 500 mg" within the same response cycle
  And a stock movement record exists: type=DISPENSED, qty=-10, userId=<dispenser>, timestamp=<now>

Scenario: Stock receipt increases inventory
  Given drug "Metronidazole 250 mg" has stock 5
  When Admin records a stock receipt of qty 100 with reason "Monthly delivery"
  Then stock for "Metronidazole 250 mg" becomes 105
  And a movement record exists: type=RECEIVED, qty=100, reason="Monthly delivery"
```

---

## TC-PHA-004 — Low-stock alert triggered (FR-PHA-04)

```gherkin
Scenario: Alert fires when stock falls at or below minimum threshold
  Given drug "Insulin Regular" has minimumStockLevel=20 and current stock=25
  When pharmacy staff dispenses 10 units (stock becomes 15)
  Then a low-stock alert is generated for "Insulin Regular"
  And the alert is visible in-app to users with Pharmacy role
  And the alert is visible in-app to users with Admin role

Scenario: No alert when stock remains above threshold
  Given drug "Aspirin 100 mg" has minimumStockLevel=10 and current stock=50
  When pharmacy staff dispenses 5 tablets (stock becomes 45)
  Then no low-stock alert is generated for "Aspirin 100 mg"

Scenario: Alert threshold is per-drug configurable
  Given "Drug A" has minimumStockLevel=5 and "Drug B" has minimumStockLevel=50
  When both drugs are dispensed to stock levels 4 and 48 respectively
  Then a low-stock alert fires for "Drug A"
  And a low-stock alert fires for "Drug B"
```

---

## TC-PHA-005 — Zero-stock dispensing prevented (FR-PHA-05 / SRS-BRL-05)

```gherkin
Scenario: Dispense attempt rejected when stock is zero
  Given drug "Amoxicillin 500 mg" has stock level 0
  And a PENDING prescription exists requesting 10 tablets of "Amoxicillin 500 mg"
  When pharmacy staff submits the dispense request
  Then the response is HTTP 422
  And the error body contains code "ERR_BUSINESS_RULE"
  And the error message identifies "Amoxicillin 500 mg" and states current stock = 0
  And the prescription remains in PENDING status
  And stock level remains 0

Scenario: Partial dispense allowed when at least one item has stock > 0
  Given a prescription has two items:
    | Drug               | Requested | Stock |
    | Amoxicillin 500 mg | 10        | 0     |
    | Paracetamol 500 mg | 20        | 50    |
  When pharmacy staff dispenses Paracetamol only (partial)
  Then Paracetamol dispense succeeds; stock decreases to 30
  And the Amoxicillin item is not dispensed
  And prescription status becomes PARTIALLY_DISPENSED

Scenario: Error response does not contain PHI (SRS-SEC-12)
  Given stock = 0 for "Amoxicillin 500 mg"
  When a dispense attempt triggers ERR_BUSINESS_RULE
  Then the error response does not include patient name, diagnosis, or other PHI fields
```

---

## TC-PHA-006 — Drug catalogue managed correctly (FR-PHA-06)

```gherkin
Scenario: Admin adds a new drug to the formulary
  Given an Admin user is authenticated
  When Admin POSTs a new drug: { drugName: "Ciprofloxacin", unit: "tablet", category: "Antibiotic", isControlledSubstance: false, minimumStockLevel: 20 }
  Then HTTP 201 is returned
  And the drug appears in GET /api/drugs with isActive=true

Scenario: Inactive drug cannot be dispensed
  Given drug "Chloroquine 250 mg" has isActive=false
  And a prescription requests "Chloroquine 250 mg"
  When pharmacy staff attempts to dispense
  Then the system rejects the dispense with ERR_DRUG_INACTIVE

Scenario: Drug catalogue is available on Android tablet offline
  Given the Android tablet has synced the drug catalogue
  And the tablet loses LAN connectivity
  When pharmacy staff opens the drug catalogue
  Then the cached catalogue is displayed (read-only)
```
