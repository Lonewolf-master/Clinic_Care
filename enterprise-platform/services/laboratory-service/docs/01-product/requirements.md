# Functional Requirements — Laboratory Management (M4)

> Source: ClinicCare_SRS_v1.0 §4.4 and cross-references.

## FR-LAB-01 — Receive Laboratory Test Requests

**Priority:** SHALL  
**Traceability:** FRS §10.4 | LabRequest entity | INT-LAB-01 | TC-LAB-001

The system SHALL receive laboratory test requests from the Clinical module.

**Details:**
- Each request SHALL include: test type, requesting doctor, patient ID, encounter ID, urgency, clinical notes.
- Requests arrive as asynchronous events (`lab.request.created.v1`) published by the Clinical Service when a doctor saves a lab order.
- The Laboratory module SHALL display all requests with status `REQUESTED` in a worklist.

**Cross-reference — FR-CLN-06:** The Clinical module creates the lab request; the Clinical Service publishes the event. The Laboratory Service consumes it.

---

## FR-LAB-02 — Specimen Receipt

**Priority:** SHALL  
**Traceability:** FRS §10.4 | LabRequest.status | TC-LAB-002

The system SHALL allow laboratory staff to acknowledge receipt of a specimen.

**Details:**
- Specimen receipt SHALL record: specimen type, collection date/time, collector ID, lab technician ID.
- Status progression:
  ```
  REQUESTED → SPECIMEN_RECEIVED → IN_PROGRESS → RESULT_PENDING_VALIDATION → VALIDATED → AVAILABLE
  ```
- The `specimenReceivedAt` timestamp SHALL be set by the system on receipt acknowledgement (not user-editable).

---

## FR-LAB-03 — Enter Test Results

**Priority:** SHALL  
**Traceability:** FRS §10.4 | LabRequest.resultValue | TC-LAB-003

The system SHALL allow laboratory staff to enter test results.

**Details:**
- **Result types supported:**
  - Numerical (with reference range check)
  - Categorical (e.g., Positive / Negative)
  - Free text
  - File attachment (PDF, image)
- Reference ranges SHALL be configurable per test type in the TestCatalogue (see FR-LAB-06).
- Out-of-range results SHALL be flagged visually with **critical high** / **critical low** indicators.
- Status transitions to `IN_PROGRESS` when result entry begins; `RESULT_PENDING_VALIDATION` when result is saved.

---

## FR-LAB-04 — Validation Step

**Priority:** SHALL  
**Traceability:** FRS §10.4 | SRS-BRL-04 | LabRequest.validatedBy | TC-LAB-004

The system SHALL require a validation step before results are released to the clinical team.

**Details:**
- Validation SHALL be performed by an authorised laboratory user (reviewer).
- The validation event SHALL be recorded with `validatedBy` (User ID) and `validatedAt` (ISO 8601 timestamp).
- Results SHALL NOT be visible to Doctors or Nurses until `status = VALIDATED`.
- After validation, status advances to `AVAILABLE`; the Clinical module is notified via the Notification Service.
- **Override on out-of-range:** per SRS-ERR-06, if a result fails range validation, the user SHALL be shown a warning but MAY proceed after explicit confirmation. The override SHALL be recorded in the audit log.

---

## FR-LAB-05 — Printable Result Report

**Priority:** SHALL  
**Traceability:** FRS §10.4 | INT-LAB-04 | TC-LAB-005

The system SHALL generate a printable laboratory result report.

**Details:**
- Report SHALL include:
  - Patient details (name, ID, date of birth)
  - Test name and test code
  - Result value
  - Reference range (sex/age adjusted if configured)
  - Interpreting notes (free text from validator)
  - Validating user name and credentials
  - Date/time of result and validation
  - Clinic name and address
- Report SHALL be generated as a PDF or equivalent printable format.
- Report generation is a server-side operation (not available offline).

---

## FR-LAB-06 — Test Catalogue

**Priority:** SHALL  
**Traceability:** FRS §10.4 | TestCatalogue entity | TC-LAB-006

The system SHALL support a configurable test catalogue.

**Details:**
- **TestCatalogue fields:**
  - `testCode` — unique alphanumeric code
  - `testName` — human-readable name
  - `specimenType` — e.g., Blood, Urine, Stool, Swab
  - `turnaroundTime` — expected duration in minutes/hours
  - `referenceRangeLow` / `referenceRangeHigh` — numerical boundaries
  - `referenceRangeUnit` — unit of measurement (e.g., mg/dL, mmol/L)
  - `referenceRangeBySex` — flag for sex-differentiated ranges
  - `referenceRangeByAge` — flag for age-differentiated ranges
  - `isActive` — boolean; inactive tests cannot be ordered
- Test catalogue management is an **Admin-only** function.
- Lab Staff and Doctors may read (not write) catalogue entries.
- Inactive tests (`isActive = false`) SHALL NOT appear in the ordering picker in the Clinical module.

---

## Related Clinical Requirements

| ID | Summary | Owned By |
|----|---------|----------|
| FR-CLN-06 | Doctor can generate lab test requests within encounter | Clinical Svc |
| FR-CLN-08 | Lab results visible in clinical encounter view when available | Clinical Svc |
| FR-NOT-02 | In-app notification to doctor when lab result is validated | Notification Svc |
