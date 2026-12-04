# User Stories — Laboratory Management (M4)

## Laboratory Staff

### US-LAB-01 — View Pending Test Requests
**As** a Laboratory Staff member,  
**I want** to see all incoming laboratory test requests with status REQUESTED,  
**So that** I can prioritise and act on them without missing any orders.

**Acceptance criteria:**
- Worklist shows: patient name, test name, requesting doctor, urgency (ROUTINE / URGENT / STAT), time ordered.
- URGENT and STAT requests are visually differentiated (colour / badge).
- List updates in near real-time when online; shows cached results when offline.

---

### US-LAB-02 — Record Specimen Receipt
**As** a Laboratory Staff member,  
**I want** to mark a specimen as received and record collection details,  
**So that** there is an accurate timestamp and chain-of-custody record.

**Acceptance criteria:**
- I can select a pending request and tap/click "Mark Received".
- The system records: specimen type, collection date/time (auto-stamped), collector ID, lab technician ID.
- Status changes from REQUESTED → SPECIMEN_RECEIVED.
- I cannot manually edit `specimenReceivedAt` after saving.

---

### US-LAB-03 — Enter Test Results
**As** a Laboratory Staff member,  
**I want** to enter the result for a test I have processed,  
**So that** the result is recorded and can proceed to validation.

**Acceptance criteria:**
- I can enter a numerical value, select a categorical option, write free text, or attach a PDF/image.
- For numerical results, the system shows the configured reference range.
- If my result is outside the reference range, the system flags it as "critical high" or "critical low" with a visual indicator.
- Status changes to IN_PROGRESS on first save; RESULT_PENDING_VALIDATION when I mark result as complete.

---

### US-LAB-04 — Validate a Result
**As** an authorised Laboratory Staff member (reviewer),  
**I want** to validate a result before it is released to the doctor,  
**So that** only reviewed results reach the clinical team.

**Acceptance criteria:**
- I can see all results in RESULT_PENDING_VALIDATION status.
- I validate by tapping/clicking "Validate".
- If the result is out of range, the system warns me and asks for explicit confirmation before proceeding.
- My user ID and the timestamp are recorded on validation.
- After validation: status = VALIDATED → AVAILABLE; doctor receives in-app notification.
- I cannot reverse a validation once confirmed.

---

### US-LAB-05 — Print Result Report
**As** a Laboratory Staff member,  
**I want** to generate a printable result report for a validated result,  
**So that** I can hand it to the patient or attach it to their physical file.

**Acceptance criteria:**
- Printable report is available for all requests with status VALIDATED or AVAILABLE.
- Report includes: patient details, test name, result, reference range, interpreting notes, validator name, date/time, clinic name.
- Report can be printed directly or downloaded as a PDF.

---

## Doctor

### US-LAB-06 — View Lab Results in Encounter
**As** a Doctor,  
**I want** to see validated lab results directly within the patient's encounter,  
**So that** I can make clinical decisions without navigating away.

**Acceptance criteria:**
- Results with status AVAILABLE are visible in the encounter under a "Lab Results" section.
- Each result shows: test name, result value, reference range, flagging if out of range, date validated.
- Results are read-only in the encounter view.
- I receive an in-app notification when a result becomes available (FR-NOT-02).

---

## Admin

### US-LAB-07 — Manage Test Catalogue
**As** an Admin,  
**I want** to add, edit, and deactivate tests in the laboratory test catalogue,  
**So that** doctors can order the correct tests and reference ranges are always current.

**Acceptance criteria:**
- I can create a new catalogue entry with: test code (unique), name, specimen type, turnaround time, reference range (low/high, unit), sex/age differentiation flags.
- I can edit any field on an existing entry.
- I can deactivate a test (`isActive = false`); it disappears from the ordering picker but historical records are preserved.
- Inactive tests are still visible in the Admin catalogue list (with a "Inactive" label).
