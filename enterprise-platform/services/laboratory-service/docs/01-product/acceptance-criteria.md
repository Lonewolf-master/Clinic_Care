# Acceptance Criteria — Laboratory Management (M4)

> Maps each functional requirement to its SRS-defined acceptance test.

## FR-LAB-01 — Receive Test Requests

**Test case:** TC-LAB-001

| # | Scenario | Expected Result |
|---|----------|----------------|
| 1 | Doctor saves a lab test order in Clinical module (online) | Lab request appears in Laboratory worklist with status REQUESTED within 2 s (NFR-PERF-01) |
| 2 | Doctor saves a lab test order on Android while offline | Request queued locally; appears in worklist after next sync |
| 3 | Duplicate event received for same lab request | Second event processed idempotently — no duplicate record (SRS-INT-28) |
| 4 | Lab request missing required fields (testId, encounterId) | Event rejected; error routed to dead-letter store (SRS-INT-29); Admin alerted |

---

## FR-LAB-02 — Specimen Receipt

**Test case:** TC-LAB-002

| # | Scenario | Expected Result |
|---|----------|----------------|
| 1 | Lab staff marks specimen as received for a REQUESTED request | Status → SPECIMEN_RECEIVED; `specimenReceivedAt` set to current timestamp |
| 2 | Attempt to mark receipt on a CANCELLED request | Action rejected; error message shown |
| 3 | Receipt recorded while offline (Android) | Stored locally; synced on reconnect |
| 4 | Staff attempts to edit `specimenReceivedAt` after save | Field is read-only; edit blocked |

---

## FR-LAB-03 — Enter Test Results

**Test case:** TC-LAB-003

| # | Scenario | Expected Result |
|---|----------|----------------|
| 1 | Staff enters a numerical result within reference range | Result saved; no flag; status → IN_PROGRESS then RESULT_PENDING_VALIDATION |
| 2 | Staff enters a numerical result above `referenceRangeHigh` | "Critical High" flag displayed visually |
| 3 | Staff enters a numerical result below `referenceRangeLow` | "Critical Low" flag displayed visually |
| 4 | Staff attaches a PDF result file | File stored; `resultFileUrl` populated; accessible in report |
| 5 | Staff enters a categorical result | Result saved from allowed enum values in catalogue |
| 6 | Staff enters free text result | Result saved in `resultValue` field (max 2000 chars) |

---

## FR-LAB-04 — Validation Step

**Test case:** TC-LAB-004  
**Key:** Results NOT visible to doctors until validated (SRS-BRL-04)

| # | Scenario | Expected Result |
|---|----------|----------------|
| 1 | Result entered but not yet validated | Doctor viewing encounter sees no result for this test |
| 2 | Authorised lab user validates an in-range result | Status → VALIDATED → AVAILABLE; doctor notified in-app |
| 3 | Out-of-range result validated | Warning shown; on explicit confirm, validation proceeds; override recorded in audit log (SRS-ERR-06) |
| 4 | Unauthorised user (e.g., PHARMACY role) attempts to validate | HTTP 403 Forbidden returned |
| 5 | Validation attempted on status other than RESULT_PENDING_VALIDATION | Validation rejected with appropriate error |
| 6 | Same validation event received twice (idempotency) | Second event produces same result; no duplicate audit entry |

---

## FR-LAB-05 — Printable Result Report

**Test case:** TC-LAB-005

| # | Scenario | Expected Result |
|---|----------|----------------|
| 1 | Lab staff requests report for a VALIDATED request | PDF generated with patient details, test name, result, reference range, validator, date/time |
| 2 | Report requested for a non-validated (REQUESTED) request | Report generation rejected; message: "Result not yet validated" |
| 3 | Offline report generation attempt | Returns offline error; report generation requires server |

---

## FR-LAB-06 — Test Catalogue

**Test case:** TC-LAB-006

| # | Scenario | Expected Result |
|---|----------|----------------|
| 1 | Admin creates a new test catalogue entry | Entry saved with unique testCode; visible to lab staff and doctors |
| 2 | Admin deactivates a test (`isActive = false`) | Test removed from ordering picker in Clinical module; historical records preserved |
| 3 | Non-Admin user (e.g., LABORATORY role) attempts to create catalogue entry | HTTP 403 Forbidden |
| 4 | Duplicate testCode on creation | HTTP 409 Conflict returned |
| 5 | Sex-differentiated reference range configured | Correct range displayed based on patient's sex at order time |

---

## Cross-Module Acceptance Criteria

| FR | Test | Scenario | Expected Result |
|----|------|----------|----------------|
| FR-CLN-08 | TC-CLN-008 | Lab result validated; doctor opens encounter | Result visible in "Lab Results" section with AVAILABLE status |
| FR-NOT-02 | TC-NOT-002 | Lab result validated | Doctor receives in-app notification within 5 s |
