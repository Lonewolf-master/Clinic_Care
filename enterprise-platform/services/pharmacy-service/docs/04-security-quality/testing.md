# Testing — M5 Pharmacy and Inventory Management

---

## Testing Requirements

| Reference | Requirement |
|-----------|-------------|
| SRS-VER-01 | ≥ 80% unit test line coverage |
| SRS-VER-02 | API contract tests for every endpoint |
| SRS-VER-03 | Integration tests for all inter-service paths |
| SRS-VER-05 | Security tests (auth bypass, RBAC, injection, PHI exposure) |

---

## Test Pyramid

```
        ▲
       / \   Security & PHI tests  (SRS-VER-05)
      /   \
     /─────\  Integration tests     (SRS-VER-03)
    /       \
   /─────────\  Contract tests      (SRS-VER-02)
  /           \
 /─────────────\  Unit tests        (SRS-VER-01) ≥ 80% coverage
```

---

## Unit Tests (SRS-VER-01)

Coverage target: **≥ 80% line coverage**

### Core Business Logic — Dispense Service

```
TC-UNIT-PHA-001: dispense_drug — full dispense success
  Given: prescription PENDING, drug in stock (qty=50), request qty=30
  When:  dispense() called
  Then:  returns {status: DISPENSED, stockAfter: 20}
         stock_movement DISPENSED −30 inserted
         drug_inventory.currentStock = 20

TC-UNIT-PHA-002: dispense_drug — SRS-BRL-05 zero stock rejection
  Given: prescription PENDING, drug currentStock=0
  When:  dispense() called
  Then:  throws BusinessRuleError{code: ERR_BUSINESS_RULE, rule: SRS-BRL-05}
         no stock_movement inserted
         drug_inventory unchanged

TC-UNIT-PHA-003: dispense_drug — partial dispense
  Given: prescription PENDING, drug A stock=5 (requested 10), drug B stock=50 (requested 20)
  When:  dispense() called
  Then:  drug A: dispensed 5 (available), status → PARTIALLY_DISPENSED
         drug B: dispensed 20, status → DISPENSED for that item
         prescription.status = PARTIALLY_DISPENSED

TC-UNIT-PHA-004: event consumer — idempotency (SRS-INT-28)
  Given: prescription.created.v1 event already consumed (prescriptionId exists in DB)
  When:  event consumed again (duplicate)
  Then:  no error thrown; no duplicate row inserted; ACK returned

TC-UNIT-PHA-005: low-stock alert trigger (FR-PHA-05)
  Given: drug minimumStockLevel=20, currentStock=25
  When:  dispense causes currentStock=18
  Then:  pharmacy.stock.low event published
         alert sent to PHARMACY and ADMIN roles

TC-UNIT-PHA-006: stock movement immutability
  Given: an existing stock_movement row
  When:  UPDATE attempted on that row
  Then:  database trigger raises exception

TC-UNIT-PHA-007: drug deactivation
  Given: active drug with currentStock>0
  When:  ADMIN sets isActive=false
  Then:  drug.isActive = false
         drug not returned in GET /api/inventory (default: isActive=true filter)
         dispense rejected with ERR_BUSINESS_RULE

TC-UNIT-PHA-008: prescription state machine — invalid transition
  Given: prescription.status = CANCELLED
  When:  dispense called on this prescription
  Then:  throws BusinessRuleError{code: ERR_BUSINESS_RULE}
         status unchanged
```

### Drug Catalogue

```
TC-UNIT-PHA-009: add drug — duplicate name rejected
  Given: active drug "Amoxicillin" exists
  When:  POST /api/drugs with drugName="amoxicillin" (case-insensitive)
  Then:  409 ERR_DUPLICATE

TC-UNIT-PHA-010: low stock threshold update
  Given: drug minimumStockLevel=10, currentStock=15
  When:  ADMIN sets minimumStockLevel=20
  Then:  drug.minimumStockLevel=20
         low-stock alert immediately triggered (currentStock < new threshold)
```

---

## API Contract Tests (SRS-VER-02)

Each endpoint must have a contract test verifying the response schema.

| Endpoint | Contract Tests |
|----------|---------------|
| GET /api/prescriptions | 200 paginated list; 401 no token; 403 wrong role |
| POST /api/prescriptions/{id}/dispense | 200 full; 200 partial; 422 zero stock; 404 not found; 401; 403 |
| GET /api/inventory | 200 paginated list with lowStock filter; 401; 403 |
| POST /api/inventory/receive | 201 created; 422 validation; 401; 403 |
| POST /api/drugs | 201 created; 409 duplicate; 422 validation; 403 not ADMIN |
| PATCH /api/drugs/{id} | 200 updated; 404 not found; 403 not ADMIN |
| GET /api/inventory/{drugId}/movements | 200 paginated; 404 drug not found |

**Contract test assertions must include:**
- Response HTTP status code
- Response schema shape (all required fields present)
- Confirm no PHI in error responses (SRS-SEC-12)
- Content-Type: application/json

---

## Integration Tests (SRS-VER-03)

```
TC-INT-PHA-001: prescription created event → PENDING queue
  Setup:  Publish prescription.created.v1 event to test bus
  Assert: Prescription appears in GET /api/prescriptions?status=PENDING
          prescriptionId matches event

TC-INT-PHA-002: dispense → stock movement → inventory decrement
  Setup:  Drug with currentStock=100; PENDING prescription
  Action: POST /api/prescriptions/{id}/dispense
  Assert: drug_inventory.currentStock = 100 − dispensed qty
          stock_movement row exists with DISPENSED type
          dispense_record row exists

TC-INT-PHA-003: low-stock alert → notification event published
  Setup:  Drug minimumStockLevel=20, currentStock=22
  Action: Dispense 5 units
  Assert: pharmacy.stock.low event published to test bus
          event contains correct drugId and currentStock=17

TC-INT-PHA-004: duplicate event idempotency
  Setup:  Publish prescription.created.v1 twice with same prescriptionId
  Assert: Only one prescription row in DB
          No error on second event

TC-INT-PHA-005: offline drug catalogue cache (SRS-INT-31)
  Setup:  Seed drug records in test DB
  Action: Trigger cache sync to test tablet profile
  Assert: All active drugs present in cached dataset
          No prescription or stock data included in cache
```

---

## Security Tests (SRS-VER-05)

```
TC-SEC-PHA-001: unauthenticated request rejected
  Action: GET /api/prescriptions (no Authorization header)
  Assert: 401 ERR_AUTH_REQUIRED

TC-SEC-PHA-002: expired JWT rejected
  Action: Request with expired JWT
  Assert: 401 ERR_TOKEN_INVALID

TC-SEC-PHA-003: DOCTOR role cannot access dispense
  Action: POST /api/prescriptions/{id}/dispense with DOCTOR role JWT
  Assert: 403 ERR_FORBIDDEN

TC-SEC-PHA-004: PHARMACY role cannot add drug
  Action: POST /api/drugs with PHARMACY role JWT
  Assert: 403 ERR_FORBIDDEN

TC-SEC-PHA-005: PHI not in error response (SRS-SEC-12)
  Action: Trigger zero-stock 422 error
  Assert: Response body does not contain patientId or patientName

TC-SEC-PHA-006: SQL injection in search param
  Action: GET /api/inventory?search=' OR '1'='1
  Assert: 200 with empty result or 400 ERR_VALIDATION; no SQL error exposed

TC-SEC-PHA-007: PHI not in application logs (SRS-ERR-08)
  Action: Process a prescription dispense
  Assert: Grep logs for patientName → zero matches
          Grep logs for patientId → zero matches (or only as opaque UUID)
```

---

## Acceptance Tests (Gherkin) — From SRS §15

### TC-PHA-005: Zero-stock dispensing rejected

```gherkin
Given drug "Amoxicillin" has currentStock = 0
  And prescription P001 is PENDING with 1 item of Amoxicillin
When  pharmacy staff submits dispense for P001
Then  the system returns HTTP 422
  And the error code is "ERR_BUSINESS_RULE"
  And the error references rule "SRS-BRL-05"
  And prescription P001 status remains "PENDING"
  And no stock_movement row is created
```

### TC-PHA-006: Partial dispense when stock < requested

```gherkin
Given drug "Paracetamol" has currentStock = 10
  And prescription P002 requests 30 tablets of Paracetamol
When  pharmacy staff submits dispense for P002
Then  10 tablets are dispensed (available stock)
  And prescription status becomes "PARTIALLY_DISPENSED"
  And drug_inventory.currentStock = 0
  And a stock_movement DISPENSED −10 is recorded
```
