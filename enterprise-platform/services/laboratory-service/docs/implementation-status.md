# Implementation status — laboratory-svc (M4)

| Item | Status | Where |
|---|---|---|
| FR-LAB-01 Receive requests (`lab.request.created.v1`), worklist | Done | `src/services/lab-request-service.js`, `test/lab-requests.test.js` |
| FR-LAB-02 Specimen receipt (server time, collector, technician) | Done | `PUT /lab-requests/{id}/status` |
| FR-LAB-06 Test catalogue (Admin manages; lab and doctors read) | Done | `src/services/catalogue-service.js` |
| SRS-BRL-04 Results hidden until validated | Done (role filtering + validation gate) | `test/results.test.js` |
| SRS-SEC-06 PHI encrypted at rest | Done (application-level AES-256-GCM) | `src/crypto/phi.js` |
| State machine (state-machines.md) | Done in code and enforced by database trigger | migration 002 |
| FR-LAB-03 Result entry, out-of-range warning (SRS-ERR-06) | Done | `src/services/lab-request-service.js` |
| FR-LAB-04 Validation and release, `lab.result.validated.v1` | Done (delivered to NOTIFICATION_SVC_URL when set) | |
| FR-LAB-05 Printable report | Done as HTML (patient name / DOB pending OD-LAB-009) | |

## Deviations from the specification (to be confirmed)

- Schema `laboratory_svc` instead of `lab_db`; shared SQL migrator instead of Flyway; paths under `/api/v1/...` instead of `/api/...`.
- Invalid transitions return `422 ERR_BUSINESS_RULE` (state-machines.md) rather than `400` (api.md).
- `test_code` is unique among active tests only; the spec's additional full `UNIQUE (test_code)` would contradict
  "inactive entries preserve historical codes".
- `lab_request` gains `requested_at` (in events.md, missing from the table), a test snapshot (OD-LAB-003), specimen
  collection time, result metadata, release and cancellation columns.
- `specimenReceivedAt` in the INT-LAB-02 body is ignored: FR-LAB-02 says the system sets it.
- Worklist pagination: `limit` (api.md) and `pageSize` (platform) are both accepted; responses use the platform envelope.
- Derived endpoints: `GET /test-catalogue/{id}`; `POST /internal/events` (event intake over HTTP, OD-08).
- The worklist also filters by `patientId` / `encounterId` (for the clinical encounter view, FR-CLN-08).
- Deletes and edits of released or cancelled requests are refused by the database, not only by the API.
- Result entry accepts `resultNotes` (api.md's `clinicalNotes` as an alias) and stores it apart from the doctor's order notes.
- A file-attachment result may have no `resultValue` (FR-LAB-03 lists file attachments as a result type); api.md marks it required.
- The out-of-range warning and the override audit entry do not contain the result value: business-rules.md shows
  `resultValue` in the audit entry, but security-privacy.md §4 forbids PHI in audit details — the stricter rule wins.
- The report is printable HTML, not a PDF file (OD-LAB-002, "PDF or equivalent printable format").
