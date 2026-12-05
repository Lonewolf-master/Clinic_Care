# Workflows — Laboratory Management (M4)

## Workflow 1 — Laboratory Test Request (Doctor → Lab)

```
Doctor (Clinical module)
  │
  ├─ Opens encounter
  ├─ Selects test from catalogue (FR-CLN-06)
  ├─ Sets urgency (ROUTINE / URGENT / STAT), adds clinical notes
  ├─ Saves lab order
  │
  ▼
Clinical Service
  ├─ Creates LabRequest record (status = REQUESTED)
  └─ Publishes event: lab.request.created.v1
       { labRequestId, encounterId, patientId, requestedBy,
         testId, urgency, clinicalNotes }
  │
  ▼
Laboratory Service (event consumer — idempotent, SRS-INT-28)
  ├─ Receives lab.request.created.v1
  ├─ Checks for duplicate (idempotency key = labRequestId)
  │   └─ If duplicate → discard, return 200
  └─ Creates internal LabRequest record
       status = REQUESTED
  │
  ▼
Laboratory Worklist
  └─ Request appears for Lab Staff
```

---

## Workflow 2 — Specimen Receipt

```
Lab Staff (Android tablet or desktop)
  │
  ├─ Opens worklist; selects REQUESTED request
  ├─ Taps "Mark Specimen Received"
  ├─ Enters: specimen type, collector ID
  │
  ▼
Laboratory Service
  ├─ Validates: status must be REQUESTED
  ├─ Records: specimenReceivedAt = NOW(), collectorId, labTechnicianId
  ├─ Updates status: REQUESTED → SPECIMEN_RECEIVED
  └─ Writes audit event: SPECIMEN_RECEIVED
```

---

## Workflow 3 — Result Entry

```
Lab Staff
  │
  ├─ Selects SPECIMEN_RECEIVED request
  ├─ Begins entering result (status → IN_PROGRESS)
  ├─ Enters result:
  │   ├─ Numerical → system checks against reference range
  │   │     ├─ Within range → no flag
  │   │     ├─ Above high → "Critical High" flag shown
  │   │     └─ Below low → "Critical Low" flag shown
  │   ├─ Categorical → selects from allowed values
  │   ├─ Free text → types result
  │   └─ File → uploads PDF or image
  ├─ Saves result
  │
  ▼
Laboratory Service
  ├─ Validates input (required fields, type constraints)
  ├─ Stores resultValue (or resultFileUrl)
  ├─ Updates status: IN_PROGRESS → RESULT_PENDING_VALIDATION
  └─ Writes audit event: RESULT_ENTERED
```

---

## Workflow 4 — Result Validation (SRS-BRL-04 Gate)

```
Authorised Lab Reviewer
  │
  ├─ Opens RESULT_PENDING_VALIDATION queue
  ├─ Reviews result
  │
  ├─ [If result is out of range]
  │   ├─ System shows warning (SRS-ERR-06):
  │   │   "Value outside range. Confirm?"
  │   ├─ Reviewer cancels → no change
  │   └─ Reviewer confirms → override recorded in audit log
  │
  ├─ Taps "Validate"
  │
  ▼
Laboratory Service
  ├─ Validates: status = RESULT_PENDING_VALIDATION
  ├─ Records: validatedBy = currentUserId, validatedAt = NOW()
  ├─ Updates status: RESULT_PENDING_VALIDATION → VALIDATED → AVAILABLE
  ├─ Publishes event: lab.result.validated.v1
  │     { labRequestId, patientId, encounterId, testName }
  └─ Writes audit event: RESULT_VALIDATED
  │
  ▼
Notification Service (event consumer)
  └─ Sends in-app notification to requesting doctor (FR-NOT-02)
  │
  ▼
Clinical Service (event consumer)
  └─ Makes result visible in encounter (FR-CLN-08)
```

---

## Workflow 5 — Print Result Report (FR-LAB-05)

```
Lab Staff (or Doctor)
  │
  ├─ Selects a request with status VALIDATED or AVAILABLE
  ├─ Taps "Print Report" (or "Download PDF")
  │
  ▼
Laboratory Service (server-side — not available offline)
  ├─ Fetches: patient details (via Patient Service API)
  ├─ Fetches: test catalogue entry (testName, unit, referenceRange)
  ├─ Assembles report:
  │   Patient details | Test name | Result | Reference range
  │   Interpreting notes | Validator name | Validated date/time
  │   Clinic name & address
  ├─ Generates PDF
  └─ Returns PDF for download/print
```

---

## Workflow 6 — Test Catalogue Management (FR-LAB-06)

```
Admin
  │
  ├─ Opens Test Catalogue admin panel
  ├─ Creates / edits test entry:
  │   testCode (unique), testName, specimenType, turnaroundTime,
  │   referenceRangeLow/High, referenceRangeUnit, sex/age flags
  │
  ▼
Laboratory Service
  ├─ Validates: ADMIN role required (HTTP 403 otherwise)
  ├─ Validates: testCode uniqueness
  ├─ Saves entry to test_catalogue table
  └─ Writes audit event: CATALOGUE_UPDATED
  │
  ▼
Ordering Picker (Clinical module)
  └─ Active tests (isActive = true) appear; inactive tests hidden
```
