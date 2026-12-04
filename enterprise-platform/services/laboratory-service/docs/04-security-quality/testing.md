# Testing — Laboratory Management (M4)

> Source: SRS §12 Verification Requirements (SRS-VER-01); SRS §7 Test Cases (TC-LAB-001..006); SRS NFR-PERF-01

---

## 1. Coverage Requirement

**SRS-VER-01:** Unit test line coverage MUST be ≥ 80%.

---

## 2. Test Cases (from SRS)

### TC-LAB-001 — View Lab Worklist

**Requirement:** FR-LAB-01  
**Actor:** Lab Staff (LABORATORY role)

| Scenario | Input | Expected Output |
|----------|-------|-----------------|
| TC-LAB-001-01 | Log in as Lab Staff; navigate to worklist | Worklist displays all pending requests (REQUESTED, SPECIMEN_RECEIVED, IN_PROGRESS, RESULT_PENDING_VALIDATION) |
| TC-LAB-001-02 | Filter by urgency = STAT | Only STAT requests shown |
| TC-LAB-001-03 | Filter by status = REQUESTED | Only newly requested tests shown |
| TC-LAB-001-04 | Log in as DOCTOR | No lab worklist access; only AVAILABLE results visible in encounter |

---

### TC-LAB-002 — Record Specimen Receipt

**Requirement:** FR-LAB-02  
**Actor:** Lab Staff (LABORATORY role)

| Scenario | Input | Expected Output |
|----------|-------|-----------------|
| TC-LAB-002-01 | Select REQUESTED request; tap "Receive Specimen"; confirm | Status = SPECIMEN_RECEIVED; `specimenReceivedAt` timestamp set |
| TC-LAB-002-02 | Attempt to receive specimen on AVAILABLE request | Error: `INVALID_STATUS_TRANSITION` |
| TC-LAB-002-03 | Receive specimen twice | Second attempt fails; `specimenReceivedAt` immutable after first write |
| TC-LAB-002-04 | Offline: receive specimen without connectivity | Recorded locally; syncs when network restored |

---

### TC-LAB-003 — Enter Test Result

**Requirement:** FR-LAB-03  
**Actor:** Lab Staff (LABORATORY role)

| Scenario | Input | Expected Output |
|----------|-------|-----------------|
| TC-LAB-003-01 | Enter result within reference range; submit | Status = RESULT_PENDING_VALIDATION; no warning |
| TC-LAB-003-02 | Enter result outside reference range; submit without acknowledgement | Warning returned: `RESULT_OUT_OF_RANGE`; status unchanged |
| TC-LAB-003-03 | TC-LAB-003-02 continued: re-submit with `outOfRangeAcknowledged = true` | Status = RESULT_PENDING_VALIDATION; override recorded in audit log |
| TC-LAB-003-04 | Enter result on AVAILABLE request | Error: `INVALID_STATUS_TRANSITION` |
| TC-LAB-003-05 | Submit empty `resultValue` | Error: `MISSING_REQUIRED_FIELD` |
| TC-LAB-003-06 | Offline: enter result without connectivity | Recorded locally; syncs when network restored |

---

### TC-LAB-004 — Validate Lab Result (SRS-BRL-04)

**Requirement:** FR-LAB-04  
**Actor:** Lab Staff (LABORATORY role)

| Scenario | Input | Expected Output |
|----------|-------|-----------------|
| TC-LAB-004-01 | Validate a request in RESULT_PENDING_VALIDATION state | Status → VALIDATED → AVAILABLE; `validatedBy` and `validatedAt` set; event published |
| TC-LAB-004-02 | Validate a request in REQUESTED state (no result entered) | Error: `INVALID_STATUS_TRANSITION` |
| TC-LAB-004-03 | Attempt validation as DOCTOR role | Error: `INSUFFICIENT_ROLE` (403) |
| TC-LAB-004-04 | Attempt validation as ADMIN role | Error: `INSUFFICIENT_ROLE` (403) |
| TC-LAB-004-05 | Verify result is NOT visible in clinical encounter before AVAILABLE | Doctor API returns empty / 404 for that request |
| TC-LAB-004-06 | Verify result IS visible in clinical encounter after AVAILABLE | Doctor API returns full result for that request |

---

### TC-LAB-005 — Generate Print Report

**Requirement:** FR-LAB-05  
**Actor:** Lab Staff (LABORATORY role)

| Scenario | Input | Expected Output |
|----------|-------|-----------------|
| TC-LAB-005-01 | Generate report for AVAILABLE request | PDF generated and accessible |
| TC-LAB-005-02 | Generate report for RESULT_PENDING_VALIDATION request | Report generated (validation not required for print) |
| TC-LAB-005-03 | Attempt report generation offline | Error: report generation not supported offline |
| TC-LAB-005-04 | Generate report as DOCTOR | Permitted if status = AVAILABLE |

---

### TC-LAB-006 — Test Catalogue Management

**Requirement:** FR-LAB-06  
**Actor:** Admin (ADMIN role)

| Scenario | Input | Expected Output |
|----------|-------|-----------------|
| TC-LAB-006-01 | Create new test with unique code | Test created; `isActive = true` |
| TC-LAB-006-02 | Create test with duplicate code | Error: `DUPLICATE_TEST_CODE` (409) |
| TC-LAB-006-03 | Create test with `refRangeLow > refRangeHigh` | Error: `INVALID_REF_RANGE` (422) |
| TC-LAB-006-04 | Update existing test | Fields updated; `updatedAt` refreshed |
| TC-LAB-006-05 | Deactivate a test with existing lab requests | Test deactivated; existing requests unaffected |
| TC-LAB-006-06 | Attempt catalogue management as LABORATORY role | Error: `INSUFFICIENT_ROLE` (403) |

---

## 3. Additional Test Scenarios (Cross-Module)

### FR-CLN-08 — Lab Results Visible in Encounter

| Scenario | Expected Outcome |
|----------|-----------------|
| Doctor opens encounter with AVAILABLE lab result | Result visible with full details |
| Doctor opens encounter with RESULT_PENDING_VALIDATION lab result | Result NOT visible (filtered by status) |
| Doctor opens encounter with CANCELLED lab result | Cancelled request shown as cancelled; no result data |

### FR-NOT-02 — In-App Notification to Doctor

| Scenario | Expected Outcome |
|----------|-----------------|
| Result transitions to AVAILABLE | `lab.result.validated.v1` published; Notification Service sends in-app alert to `requestedBy` doctor |
| Notification Service unavailable at event publish time | Event queued; delivered when service recovers |

---

## 4. Performance Tests (NFR-PERF-01)

**Target:** All API endpoints respond in ≤ 2 seconds under 20 concurrent users.

| Test | Method | Threshold |
|------|--------|-----------|
| `GET /api/lab-requests` under load | 20 concurrent requests | p95 ≤ 2s |
| `PUT /api/lab-requests/{id}/validate` under load | 20 concurrent requests | p95 ≤ 2s |
| `GET /api/test-catalogue` under load | 20 concurrent requests | p95 ≤ 2s |

---

## 5. Test Structure (Recommended)

```
tests/
├── unit/
│   ├── lab-request.service.test.js      # Status transitions, validation gate
│   ├── result-entry.service.test.js     # Out-of-range logic (SRS-ERR-06)
│   ├── test-catalogue.service.test.js   # Catalogue CRUD, ref range validation
│   └── event-consumer.test.js           # Idempotency (SRS-INT-28)
├── integration/
│   ├── api/
│   │   ├── lab-requests.test.js          # INT-LAB-01..04 endpoint tests
│   │   └── test-catalogue.test.js        # Catalogue endpoints
│   └── events/
│       ├── lab-request-created.test.js   # Event consumption
│       └── lab-result-validated.test.js  # Event publishing
└── e2e/
    └── lab-workflow.test.js              # Full worklist → receipt → result → validate flow
```

**Coverage tool:** Use Istanbul/nyc (or Vitest's built-in coverage) to enforce ≥80% line coverage (SRS-VER-01). Fail CI if coverage drops below threshold.
