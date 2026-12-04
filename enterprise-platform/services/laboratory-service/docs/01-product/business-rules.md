# Business Rules — Laboratory Management (M4)

> Source: ClinicCare_SRS_v1.0 §13 (Business Rules) and §11 (Error Handling).

## SRS-BRL-04 — Lab Result Requires Validation Before Release

| Attribute | Value |
|-----------|-------|
| ID | SRS-BRL-04 |
| Name | Lab result requires validation |
| Applies To | Lab result release to clinical team |
| Owning Service | Laboratory Service |
| Traceability | FR-LAB-04 |

**Rule:**  
Laboratory results SHALL NOT be released to the clinical team until validated by an authorised laboratory user.

**Trigger:** Lab result entry completed; status = `IN_PROGRESS` or `RESULT_PENDING_VALIDATION`.  
**Precondition:** Result entered; status in `IN_PROGRESS`.  
**Required outcome:** Status must reach `VALIDATED` before clinical notification is sent.  

**Implementation:**
- The API endpoint `GET /api/lab-requests` with no filters SHALL return requests filtered by role.
  - LABORATORY role sees all statuses.
  - DOCTOR role sees only statuses `VALIDATED` and `AVAILABLE`.
- The notification event `lab.result.validated.v1` SHALL only be published after a successful validation write.
- Clinical Service SHALL only mark results as available in the encounter after receiving the notification event.

**Violation consequence:** A result appearing in the clinical encounter before validation is a critical defect.

---

## SRS-ERR-06 — Out-of-Range Result Override

| Attribute | Value |
|-----------|-------|
| ID | SRS-ERR-06 |
| Name | Lab result validation override |
| Applies To | Result entry and validation when value is outside reference range |
| Owning Service | Laboratory Service |
| Traceability | FR-LAB-03, FR-LAB-04 |

**Rule:**  
If a lab test result entry fails validation (result outside acceptable range), the user SHALL be shown a warning but SHALL be permitted to proceed after **explicit confirmation**. The override SHALL be recorded in the audit log.

**Warning message format:**
```
Result [value] [unit] is outside the reference range ([low]–[high] [unit]).
This may indicate a critical value. Do you wish to proceed? [Cancel] [Confirm and Save]
```

**Audit log entry on override:**
```json
{
  "eventType": "LAB_RESULT_OUT_OF_RANGE_OVERRIDE",
  "labRequestId": "<uuid>",
  "resultValue": "<value>",
  "referenceRangeLow": "<low>",
  "referenceRangeHigh": "<high>",
  "overriddenBy": "<userId>",
  "timestamp": "<ISO8601>"
}
```

**Note:** The override allows the result to proceed to validation; it does NOT bypass the SRS-BRL-04 validation gate. An out-of-range result still requires an authorised validator to approve release.

---

## Status Transition Rules

| From | To | Permitted By | Conditions |
|------|----|-------------|-----------|
| — | REQUESTED | System (via event) | Lab request event received from Clinical Svc |
| REQUESTED | SPECIMEN_RECEIVED | LABORATORY role | Staff marks specimen received |
| SPECIMEN_RECEIVED | IN_PROGRESS | LABORATORY role | Staff begins result entry |
| IN_PROGRESS | RESULT_PENDING_VALIDATION | LABORATORY role | Result saved and marked complete |
| RESULT_PENDING_VALIDATION | VALIDATED | LABORATORY role (authorised reviewer) | Explicit validation action |
| VALIDATED | AVAILABLE | System | Automatic after validation; triggers notification |
| Any pre-VALIDATED status | CANCELLED | LABORATORY or ADMIN role | Cancellation with reason required |

**Forbidden transitions:**
- VALIDATED → any prior status (validation is irreversible).
- AVAILABLE → any prior status (result cannot be recalled after notification).
- Skipping intermediate statuses (e.g., REQUESTED → VALIDATED directly) is not permitted.

---

## Catalogue Integrity Rules

| Rule | Description |
|------|-------------|
| Unique test code | Each `testCode` in `TestCatalogue` must be unique across active and inactive entries |
| Soft delete only | Tests must never be hard-deleted; deactivate with `isActive = false` |
| Historical reference preserved | `testId` FK on `LabRequest` must always resolve, even for deactivated tests |
| Admin-only writes | Only ADMIN role may create, update, or deactivate catalogue entries |

---

## PHI Handling Rules

| Rule | Description |
|------|-------------|
| SRS-SEC-12 | Patient PII and PHI SHALL NOT appear in error responses |
| SRS-ERR-08 | PHI SHALL NEVER appear in application logs or crash reports |
| clinicalNotes sensitivity | `clinicalNotes` field on LabRequest is marked Sensitive = Yes; must not be logged |
| resultValue sensitivity | `resultValue` and `resultFileUrl` are marked Sensitive = Yes; must not be logged |
