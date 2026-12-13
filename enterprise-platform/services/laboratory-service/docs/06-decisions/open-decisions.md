# Open Decisions — Laboratory Management (M4)

> Questions and trade-offs not fully resolved by the SRS v1.0, requiring team decision before or during implementation.

---

## OD-LAB-001 — Offline Sync Conflict Strategy

**Status:** Open  
**Priority:** High (affects Android implementation)

**Context:**  
The SRS states that lab request creation and result entry are supported offline (SRS offline operations table). However, the SRS does not specify how conflicts should be resolved when an offline device syncs and the same `lab_request` has been updated by another device in the interim.

**Question:**  
What is the conflict resolution strategy when an offline device attempts to sync a result entry for a request whose status has already advanced on the server?

**Options:**
1. **Last-write wins** — Server accepts the offline update and overwrites the server state.
2. **Server wins** — Reject the offline update; notify the user that the record has changed.
3. **Manual merge** — Present a conflict UI to the lab staff member to resolve.

**Recommendation:** Option 2 (server wins) is safest for clinical data — avoids inadvertently overwriting a validated result with an older offline entry. Requires the mobile app to handle the rejection gracefully.

---

## OD-LAB-002 — Report Generation Technology

**Status:** Open  
**Priority:** Medium

**Context:**  
FR-LAB-05 specifies that lab staff can generate a printed lab report. The SRS does not specify the report format or the generation technology.

**Question:**  
What format should lab reports be generated in, and which library/tool should be used?

**Options:**
1. **PDF via Puppeteer** — HTML template rendered to PDF; flexible design.
2. **PDF via PDFKit** — Programmatic PDF; lighter dependency.
3. **PDF via external report service** — Delegate to a shared reporting microservice.

**Consideration:** Report generation is explicitly stated as NOT SUPPORTED offline (SRS offline table). This confirms it is a server-side operation. The report URL is stored as `resultFileUrl` (PHI field).

---

## OD-LAB-003 — Test Catalogue Versioning

**Status:** Open  
**Priority:** Low

**Context:**  
When a test catalogue entry's reference range is updated (e.g., the clinical reference range for Haemoglobin changes), existing `lab_request` records stored the reference range at time of request entry. The current schema does not snapshot the reference range at the time of the lab request.

**Question:**  
Should the reference range used for out-of-range detection be snapshotted into `lab_request` at the time of creation, or always read from the current `test_catalogue` entry?

**Implication:** If a reference range is updated after a request is created but before the result is entered, the out-of-range check would use the new range, not the range that was current at request time. For most clinics this is acceptable, but it creates an inconsistency if ranges change frequently.

**Options:**
1. **Dynamic (current behaviour)** — Always use the current reference range from `test_catalogue`.
2. **Snapshotted** — Copy `ref_range_low`, `ref_range_high`, `unit` into `lab_request` at creation time.

---

## OD-LAB-004 — CANCELLED Requests Visibility

**Status:** Open  
**Priority:** Low

**Context:**  
The SRS defines `CANCELLED` as a terminal status but does not specify whether cancelled requests appear in the lab worklist or are hidden.

**Question:**  
Should cancelled lab requests appear in the Lab Staff worklist? If so, with what filtering default?

**Options:**
1. **Hidden by default** — Cancelled requests excluded from default worklist; accessible via a filter.
2. **Shown with visual distinction** — Cancelled requests shown but greyed out.
3. **Hidden entirely** — Cancelled requests never appear in the worklist UI.

---

## OD-LAB-005 — `IN_PROGRESS` Transition Actor

**Status:** Open  
**Priority:** Low

**Context:**  
The state machine defines a `SPECIMEN_RECEIVED → IN_PROGRESS` transition but the SRS does not explicitly describe what user action triggers this transition. It may be manual (lab staff clicks "Start Processing") or automatic (system automatically advances when a result is entered).

**Question:**  
Is `IN_PROGRESS` a manually-set status by lab staff, or is it set automatically by the system when result entry begins?

**Implication:** If automatic, the transition from `SPECIMEN_RECEIVED` to `IN_PROGRESS` happens when `PUT /api/lab-requests/{id}/result` is first called. If manual, a separate status update call is needed.

---

## OD-LAB-006 — Notification for Cancelled Requests

**Status:** Open  
**Priority:** Low

**Context:**  
FR-NOT-02 specifies an in-app notification to the requesting doctor when a result is validated (AVAILABLE). The SRS does not mention a notification for cancelled requests.

**Question:**  
Should the requesting doctor receive an in-app notification when their lab request is cancelled?

**Options:**
1. **Yes** — Publish `lab.request.cancelled.v1` event; Notification Service sends doctor an alert.
2. **No** — Cancellation is communicated through the clinical encounter UI only (FR-CLN-08).

---

*Last updated: extracted from ClinicCare SRS v1.0*

## Implementation status of the open decisions ([PROPOSED] — confirm with the owners)

| Decision | Implemented as |
|---|---|
| OD-LAB-001 Offline conflicts | Server wins (recommended): every change is checked against the current status under a row lock, so a stale offline update is refused with `422` and the device must re-read. |
| OD-LAB-002 Report technology | Printable HTML generated server-side (no new dependency; "PDF or equivalent printable format"). Patient name and date of birth are not held by this service — see OD-LAB-009. |
| OD-LAB-003 Catalogue versioning | Option 2: the reference range, code and name are snapshotted when the request arrives. |
| OD-LAB-004 Cancelled visibility | Option 1: hidden from the default worklist, shown with `?status=CANCELLED`. |
| OD-LAB-005 IN_PROGRESS actor | Both: staff may set it explicitly; the first result entry also moves SPECIMEN_RECEIVED → IN_PROGRESS (batch 2). |
| OD-LAB-006 Cancel notification | Not implemented (no event invented); cancellation is visible through the API. |

## New open decisions raised during implementation

- **OD-LAB-007 — Sex / age-specific reference ranges.** `referenceRangeBySex` / `referenceRangeByAge` are stored, but the schema has only one range and the service has no patient sex or age. Out-of-range checks use the single range.
- **OD-LAB-008 — Separate validator.** The SRS says an "authorised reviewer" validates. Whether the reviewer must be a different person from the one who entered the result (four-eyes) is not stated; not enforced.
- **OD-LAB-009 — Patient details on the report.** FR-LAB-05 requires patient name and date of birth; they live in the Patient Service. Until an internal lookup is agreed, the report shows the patient ID.
- **OD-LAB-011 — Recording the patient identity check at specimen receipt.** The laboratory workspace requires staff to attest the identity check before receipt: name and date of birth when the patient record loads, otherwise the documented fallback (patient ID and the request form), and it blocks receipt while the identity is loading. The service does not enforce or record which check was made, so `PUT /status` (SPECIMEN_RECEIVED) still accepts receipt without it, and `LAB_REQUEST_STATUS_CHANGED` cannot distinguish a two-identifier check, the fallback, or no check. Options: (A) an optional `identityCheck` field (`NAME_DOB`, `ID_AND_REQUEST_FORM`) recorded in the audit details; (B) the same but required for receipt, which breaks callers that do not send it; (C) keep it a screen-only safeguard. Needs a clinical-safety owner and the Product Owner. Raised by the PR review of the laboratory workspace (2026-12-13).
- **OD-LAB-013 — Deploy recovery after a laboratory migration failure (platform pipeline).** In `.github/workflows/ci.yml`, identity-svc and PatientService are stopped before migrations. Restore steps exist for identity, PatientService and maternity migration failures, but not for appointment, pharmacy, clinical, laboratory or reporting. A failure in one of those leaves the shared services down until someone intervenes. This gap predates the laboratory workspace; migration 005's released-row failure (fixed) would have been the first laboratory trigger for it. Proposed: one restore step covering any later migration failure, mirroring the maternity step (start identity-service, patient-service, api-gateway, frontend and caddy, and leave the failed service on its previous container). Owner: the deploy-pipeline owner (repo admin). Raised by the laboratory workspace PR review (2026-12-13).
- **OD-LAB-012 — Keeping overwritten results.** A correction before validation replaces the stored value, attachment and notes. The audit entry `LAB_RESULT_CORRECTED` records only the flag, because result values are PHI and must not be written to audit entries (SRS-SEC-12). The previous result therefore cannot be reconstructed. The revision check (migration 005) prevents *accidental* overwrites; it does not preserve deliberate ones. Options: (A) an encrypted, append-only `lab_result_revision` table holding each superseded value, readable by LABORATORY only; (B) keep only the latest result (current behaviour). Needs the Product Owner and the clinical-safety / records owner (retention period). Raised by the laboratory workspace PR review (2026-12-13).
- **OD-LAB-010 — PHI key management.** security-privacy.md asks for a key management solution; the key currently comes from `LAB_PHI_ENCRYPTION_KEY` (32 bytes). Rotation (re-encrypting stored values) is not implemented.
