# Module 4: Laboratory Management

**System:** ClinicCare — Patient Management System

**Client:** Santé Plus Polyclinic, Bamenda, Cameroon

**Responsible Microservice:** Laboratory Service (`laboratory-service`)

**Target Delivery:** Sprint 4

**Baseline Sources:** ClinicCare FRS v1.0 (§5.4) & ClinicCare SRS v1.0 (§4.4, §5.2, §6.2, §7.1, §8.6, §11.3, §14, §15, §16, §17)

---

## 1. Module Overview & Objectives

### 1.1 Module Overview

The Laboratory Management module digitizes end-to-end clinical laboratory investigation workflows at Santé Plus Polyclinic. Physicians issue electronic investigation requests directly from the Clinical/EMR module (`labRequest.created`); laboratory personnel view incoming orders on a digital worklist, log specimen receipt, process analyses, enter structured or attached results with automatic out-of-range flagging, and perform a mandatory quality validation step before results are released to the consulting doctor and patient portal. The module maintains a permanent, tamper-evident history of all laboratory investigations per patient.

### 1.2 Objectives

* Provide laboratory personnel with a real-time digital worklist of incoming investigation requests ordered by urgency and submission time.
* Track full specimen and order lifecycle states from request receipt through analysis to formal validation (`REQUESTED` $\rightarrow$ `SPECIMEN_RECEIVED` $\rightarrow$ `IN_PROGRESS` $\rightarrow$ `RESULT_PENDING_VALIDATION` $\rightarrow$ `VALIDATED` $\rightarrow$ `AVAILABLE`).
* Enable structured multi-parameter result entry (numerical, categorical, free text, and PDF/image attachments) with automated abnormal/critical range flagging.
* Enforce a strict clinical governance gate ensuring **only validated results** are visible to doctors and downstream consumers.
* Automatically trigger downstream billing line items (`lab.results.validated`) and real-time in-app doctor notifications (`FR-NOT-02`).

---

## 2. Actors, Consumers & Preconditions

### 2.1 Actors & Service Consumers

* **Primary Actor:** **Laboratory Personnel** — Views the lab worklist, acknowledges specimen collection, enters test results, attaches analyzer printouts/scans, validates results, and generates printable lab reports.
* **Secondary Actor:** **Doctor** — Orders laboratory investigations from clinical encounters and views **validated** laboratory results in real time.
* **Administrative Actor:** **Admin** — Configures and maintains the laboratory test catalogue (`TestCatalogue`) and accesses laboratory operational reports.
* **Upstream & Downstream Services:**
  * **Clinical / EMR Service (`clinical-service`):** Publishes `labRequest.created` events and consumes validated results for display within patient encounters.
  * **Notification Service (`notification-service`):** Dispatches real-time in-app alerts ($\le 30\text{s}$) to the requesting doctor when results are validated.
  * **Billing Service (`billing-service`):** Consumes `lab.results.validated` events to append laboratory test charges (in XAF) to the patient's encounter invoice.
  * **Reporting Service (`reporting-service`):** Consumes `lab.results.validated` events to calculate investigation volumes and laboratory turnaround times (TAT).

### 2.2 Preconditions

| Operation | Precondition | Authorized Role(s) |
| :--- | :--- | :--- |
| **Receive / view lab worklist** | Lab request exists (`labRequest.created` received). User is authenticated. | `Laboratory`, `Admin` |
| **Acknowledge specimen receipt** | Lab request status is `REQUESTED` (or `Pending`). | `Laboratory` |
| **Enter test results** | Lab request status is `SPECIMEN_RECEIVED` or `IN_PROGRESS`. | `Laboratory` |
| **Validate test results** | Results have been entered (`RESULT_PENDING_VALIDATION` / `Results Entered`). | `Laboratory` (or Senior Lab Officer per OD-10) |
| **Doctor views lab results** | Lab request status is `VALIDATED` or `AVAILABLE`. | `Doctor` (authenticated) |
| **Manage test catalogue** | User is authenticated with `Admin` role. | `Admin` |

---

## 3. Functional Requirements (Consolidated FRS & SRS)

> **Preservation & Traceability Note:** Both original FRS identifiers (`FR-LAB-01` through `FR-LAB-10`) and formalized SRS identifiers (`FR-LAB-01` through `FR-LAB-06`, `SRS-BRL-04`, `SRS-ERR-06`) are preserved below for complete requirements traceability.

### 3.1 FRS Baseline Requirements (`FR-LAB-01` to `FR-LAB-10`)

| Req. ID | Requirement Description | Actor | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| **FR-LAB-01** (FRS) | The system shall display a worklist of pending laboratory investigation requests to authenticated Laboratory personnel, ordered by request time (and urgency). | Laboratory | Must Have | Worklist shows all pending requests; updates within 30 seconds of a new request. |
| **FR-LAB-02** (FRS) | The system shall display for each laboratory request: patient name, patient ID, requesting doctor, test name, and request timestamp. | Laboratory | Must Have | All specified fields are clearly visible in the laboratory worklist. |
| **FR-LAB-03** (FRS) | The system shall allow authorized Laboratory personnel to update the status of a lab request through forward-only lifecycle transitions. | Laboratory | Must Have | Status transitions are enforced (`Pending` $\rightarrow$ `In Progress` $\rightarrow$ `Results Entered` $\rightarrow$ `Validated`); backward transitions are blocked. |
| **FR-LAB-04** (FRS) | The system shall allow authorized Laboratory personnel to enter structured test results, including one or more result values with units and reference ranges. | Laboratory | Must Have | Results stored with values, units, and reference ranges per test type. Reference ranges require clinical validation `[Clinical]`. |
| **FR-LAB-05** (FRS) | The system shall allow authorized Laboratory personnel to validate entered results, changing the status to `Validated` and making them available to the requesting doctor. | Laboratory | Must Have | Only validated results are visible to the `Doctor` role. |
| **FR-LAB-06** (FRS) | The system shall associate every result entry with the laboratory personnel user ID and timestamp of entry. | System | Must Have | `result_entered_by` and `result_entered_at` are stored automatically and are non-editable after save. |
| **FR-LAB-07** (FRS) | The system shall notify the requesting doctor (via in-app notification or flag) when laboratory results for their patient are validated. | System, Notification Svc | Should Have | Doctor receives real-time notification within 30–60 seconds of result validation. |
| **FR-LAB-08** (FRS) | The system shall maintain a complete history of all laboratory investigations per patient, accessible to authorized clinical staff. | Doctor, Laboratory | Must Have | All historical lab requests and validated results for a patient are retrievable chronologically. |
| **FR-LAB-09** (FRS) | The system shall allow authorized Laboratory personnel to flag abnormal results, automatically highlighting values outside reference range. | Laboratory, System | Should Have | Values outside reference range are flagged visually (critical high/low); flag stored in result record. |
| **FR-LAB-10** (FRS) | The system shall prevent modification of validated laboratory results. An amendment workflow requiring authorization must be provided. | System | Must Have `[PO]` | Validated result cannot be edited directly; formal authorized amendment workflow required. |

### 3.2 SRS Formalized & Expanded Specifications (`FR-LAB-01` to `FR-LAB-06`)

| SRS ID | Capability | Owning Service | Detailed SRS Specification & Constraints |
| :--- | :--- | :--- | :--- |
| **FR-LAB-01** (SRS) | Receive Lab Requests | Laboratory Svc | Receives requests from Clinical Service (`labRequest.created`). Captures: `testType`/`testId`, `requestedBy` (doctorId), `patientId`, `encounterId`, `urgency` (`ROUTINE`, `URGENT`, `STAT`), and `clinicalNotes`. |
| **FR-LAB-02** (SRS) | Specimen Receipt & Lifecycle | Laboratory Svc | Allows lab staff to acknowledge specimen collection, recording `specimenType`, `collectionDateTime`, `collectorId`, and `labTechnicianId`. Enforces status progression: `REQUESTED` $\rightarrow$ `SPECIMEN_RECEIVED` $\rightarrow$ `IN_PROGRESS` $\rightarrow$ `RESULT_PENDING_VALIDATION` $\rightarrow$ `VALIDATED` $\rightarrow$ `AVAILABLE` (or `CANCELLED`). |
| **FR-LAB-03** (SRS) | Multi-Format Result Entry | Laboratory Svc | Supports numerical values (evaluated against age/sex reference ranges), categorical values, free-text interpretations, and file attachments (`PDF`, `image`). Out-of-range results are automatically flagged visually (`critical high` / `critical low`). |
| **FR-LAB-04** (SRS) | Mandatory Result Validation | Laboratory Svc | Requires an explicit validation step by an authorized laboratory reviewer before results are released to the clinical team. Records `validatedBy` (userId) and `validatedAt` (ISO 8601 timestamp). |
| **FR-LAB-05** (SRS) | Printable Lab Result Report | Laboratory Svc | Generates a printable laboratory report containing: patient details, test name, structured result values, reference ranges, interpreting notes, validating user, and validation date/time. |
| **FR-LAB-06** (SRS) | Configurable Test Catalogue | Laboratory Svc | Supports an Admin-managed test catalogue storing `testCode`, `name`, `specimenType`, `turnaroundTime`, `referenceRange` (stratified by sex/age), `unit`, and standard XAF price. |

---

## 4. Primary Use Case: `UC-LAB-01` — Process Laboratory Investigation

| Attribute | Specification Detail |
| :--- | :--- |
| **Use Case ID & Name** | `UC-LAB-01`: Process Laboratory Investigation |
| **Primary Actor** | Laboratory Personnel |
| **Secondary Actors** | Doctor, Clinical Service, Laboratory Service, Notification Service, Billing Service |
| **Description** | A laboratory technician receives an incoming investigation request, acknowledges specimen collection, performs the laboratory analysis, enters structured results, and validates the report so it becomes visible to the requesting doctor and triggers billing. |
| **Preconditions** | Lab request exists in Laboratory Service with status `REQUESTED` (`Pending`). User is authenticated with `Laboratory` role. |
| **Trigger** | Laboratory technician opens the pending laboratory worklist or receives a specimen at the lab reception desk. |
| **Main Success Flow** | 1. Lab technician views the pending worklist (prioritized by `STAT` / `URGENT` / `ROUTINE` and request timestamp).<br>2. Lab technician selects a request and acknowledges specimen collection (`status` $\rightarrow$ `SPECIMEN_RECEIVED`, recording `specimenReceivedAt` and `collectorId`).<br>3. Lab technician starts analysis (`status` $\rightarrow$ `IN_PROGRESS`) and performs the physical test.<br>4. Lab technician enters result parameters (values, units, reference ranges, notes, and optional analyzer PDF/image scan).<br>5. System automatically evaluates numerical values against reference ranges and highlights any abnormal/critical values.<br>6. Authorized reviewer validates the results (`status` $\rightarrow$ `VALIDATED` / `AVAILABLE`, recording `validatedBy` and `validatedAt`).<br>7. System dispatches a real-time in-app notification ($\le 30\text{s}$) to the requesting doctor (`FR-NOT-02`).<br>8. System publishes `lab.results.validated.v1` event to Billing Service (to add test charges) and Reporting Service. |
| **Alternative Flows** | **Alt-A (Two-Step Senior Review):** Entering technician saves results (`RESULT_PENDING_VALIDATION`); Senior Laboratory Officer independently reviews and validates (`OD-10`).<br>**Alt-B (Out-of-Range Override):** Technician enters an extreme value outside acceptable physiological bounds; system displays warning (`SRS-ERR-06`), technician explicitly confirms accuracy, and system logs the override in the audit log. |
| **Exception Flows** | **Exc-1 (Missing mandatory result fields):** System blocks validation and highlights incomplete parameter fields.<br>**Exc-2 (Offline mode / LAN interruption):** Results are saved in encrypted local SQLite storage on the lab tablet (`SRS-INT-30`) and synchronized automatically upon LAN reconnection (`FR-SYN-03`). |
| **Postconditions** | Result status is `VALIDATED` / `AVAILABLE` and immutable. Requesting doctor is notified and can view results inside the patient's encounter. `lab.results.validated.v1` event is published to Billing and Reporting Services. |

---

## 5. Business Rules

| Rule ID | Rule Name | Description | Status |
| :--- | :--- | :--- | :--- |
| **BR-LAB-01 / SRS-BRL-04** | Validation Gate Before Clinical Release | Laboratory results **SHALL NOT** be released or visible to the clinical team (`Doctor`) or Patient Portal until explicitly validated (`status = VALIDATED`) by an authorized laboratory user. | Confirmed |
| **BR-LAB-02** | Forward-Only Status Progression | Lab request status must transition strictly forward: `REQUESTED` $\rightarrow$ `SPECIMEN_RECEIVED` $\rightarrow$ `IN_PROGRESS` $\rightarrow$ `RESULT_PENDING_VALIDATION` $\rightarrow$ `VALIDATED` $\rightarrow$ `AVAILABLE`. Backward transitions are blocked. | Confirmed |
| **BR-LAB-03** | Immutable Attribution & Timestamps | Every result entry and validation event must automatically record the authoring/validating user ID and UTC timestamp; these attribution fields are non-editable. | Confirmed |
| **BR-LAB-04** | Post-Validation Immutability | Validated laboratory results may not be modified directly. Any post-validation correction requires a formal authorized amendment workflow preserving the original validated record. | Open Decision (`OD-10`) |
| **BR-LAB-05** | Clinically Approved Reference Ranges | Reference ranges used for automated abnormal/critical high-low flagging must be clinically validated and approved by the Santé Plus Polyclinic medical team. | Open Decision (Clinical Sign-Off) |

---

## 6. Logical Data Dictionary (`laboratory_db`)

The Laboratory Service exclusively owns `lab_requests` and `test_catalogue`. Fields marked `Sensitive = Yes` contain Protected Health Information (PHI) and are encrypted at rest (AES-256) and in transit (TLS 1.2+).

### 6.1 Entity: `LabRequest`

| Field Name | Data Type | Length | Mand. | Default | Sensitive | Validation & Business Rules |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `labRequestId` | UUID | 36 | Yes | Generated | No | System-generated UUID v4; primary key. |
| `encounterId` | UUID | 36 | Yes | — | No | Logical FK $\rightarrow$ Clinical Service `Encounter.encounterId`. |
| `patientId` | UUID | 36 | Yes | — | No | Logical FK $\rightarrow$ Patient Service `Patient.patientId`. |
| `requestedBy` | UUID | 36 | Yes | — | No | Logical FK $\rightarrow$ Identity Service `User.userId` (`Doctor` role). |
| `testId` | UUID | 36 | Yes | — | No | FK $\rightarrow$ `TestCatalogue.testId`. |
| `urgency` | Enum | — | Yes | `ROUTINE` | No | Allowed: `ROUTINE`, `URGENT`, `STAT`. |
| `clinicalNotes` | String | 1000 | No | `NULL` | Yes | Clinical indication provided by requesting doctor. |
| `status` | Enum | — | Yes | `REQUESTED` | No | Allowed: `REQUESTED`, `SPECIMEN_RECEIVED`, `IN_PROGRESS`, `RESULT_PENDING_VALIDATION`, `VALIDATED`, `AVAILABLE`, `CANCELLED`. |
| `specimenType` | String | 100 | No | `NULL` | No | Specimen category (e.g., Whole Blood, Serum, Urine, Stool). |
| `specimenReceivedAt` | DateTime | — | No | `NULL` | No | ISO 8601 UTC timestamp set on specimen receipt. |
| `specimenReceivedBy` | UUID | 36 | No | `NULL` | No | Logical FK $\rightarrow$ `User.userId` (`Laboratory` role). |
| `resultValue` | Text / JSON | 2000 | No | `NULL` | Yes | Structured JSON array: `[{ parameter, value, unit, referenceRange, isAbnormal }]` or text. |
| `resultFileUrl` | String | 500 | No | `NULL` | Yes | Internal storage URL to attached analyzer PDF or image scan. |
| `resultEnteredBy` | UUID | 36 | No | `NULL` | No | Set on result entry; immutable once saved. |
| `resultEnteredAt` | DateTime | — | No | `NULL` | No | ISO 8601 UTC timestamp of result entry. |
| `validatedBy` | UUID | 36 | No | `NULL` | No | Logical FK $\rightarrow$ `User.userId` (authorizing `Laboratory` reviewer). |
| `validatedAt` | DateTime | — | No | `NULL` | No | ISO 8601 UTC timestamp of validation (gates visibility). |
| `notes` | Text | — | No | `NULL` | Yes | Interpreting laboratory remarks. |

### 6.2 Entity: `TestCatalogue`

| Field Name | Data Type | Length | Mand. | Default | Validation & Business Rules |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `testId` | UUID | 36 | Yes | Generated | System-generated UUID v4; primary key. |
| `testCode` | String | 20 | Yes | — | Unique standardized test code (e.g., `FBC`, `MP`, `WIDAL`, `FBS`). |
| `testName` | String | 200 | Yes | — | Full investigation name (e.g., Full Blood Count, Malaria Parasite). |
| `category` | String | 100 | Yes | — | Department/category (Haematology, Biochemistry, Microbiology, Serology, Parasitology). |
| `specimenType` | String | 100 | Yes | — | Required specimen type. |
| `turnaroundMinutes` | Integer | — | Yes | `60` | Target turnaround time (TAT) in minutes for SLA reporting. |
| `referenceRange` | JSON | — | Yes | — | Structured parameter definitions, units, and min/max bounds stratified by sex and age. |
| `unitPriceXaf` | Decimal | 12,2 | Yes | — | Standard investigation fee in XAF for Billing integration. |
| `isActive` | Boolean | — | Yes | `true` | Admin-controlled catalogue availability flag. |

---

## 7. REST API & Domain Event Contracts

All endpoints are served under `/api/v1` via the Staff API Gateway (`Port 8000`), enforcing JWT validation, `Laboratory` / `Doctor` / `Admin` RBAC rules, `X-Correlation-ID` propagation, and the standard JSON response envelope (`SRS-INT-11`).

### 7.1 Synchronous REST Endpoints

| Interface ID | Method | Endpoint Path `[PROPOSED]` | Authorized Roles | Description & Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **INT-LAB-01** | `GET` | `/api/v1/lab-requests?status=REQUESTED` | `Laboratory`, `Doctor`, `Admin` | Returns pending lab worklist (for Lab) or patient lab history (`?patientId=`). Doctors only receive `VALIDATED`/`AVAILABLE` records. |
| **INT-LAB-02** | `PUT` / `PATCH` | `/api/v1/lab-requests/{id}/receive` | `Laboratory` | Marks specimen as received (`REQUESTED` $\rightarrow$ `SPECIMEN_RECEIVED`), logging `specimenReceivedAt` and `specimenReceivedBy`. |
| **INT-LAB-02b** | `PATCH` | `/api/v1/lab-requests/{id}/status` | `Laboratory` | Advances request status forward (e.g., `SPECIMEN_RECEIVED` $\rightarrow$ `IN_PROGRESS`). |
| **INT-LAB-03** | `PUT` | `/api/v1/lab-requests/{id}/results` | `Laboratory` | Stores structured result parameters, units, abnormal flags, notes, and optional PDF/image attachment. |
| **INT-LAB-04** | `PUT` / `POST` | `/api/v1/lab-requests/{id}/validate` | `Laboratory` | Validates entered results (`VALIDATED` / `AVAILABLE`), locks record, and emits `lab.results.validated.v1`. |
| — | `GET` | `/api/v1/lab-requests/{id}/report` | `Laboratory`, `Doctor` | Generates printable laboratory result report payload/PDF (`FR-LAB-05`). |
| — | `GET` / `POST` / `PUT` | `/api/v1/lab-catalogue` | `Admin` (write), `Lab`/`Doctor` (read) | Manages configurable laboratory test catalogue, reference ranges, and XAF tariffs (`FR-LAB-06`). |

### 7.2 Asynchronous Domain Events

| Direction | Event Type (Versioned) | Producer / Consumer | Payload & Operational Trigger |
| :--- | :--- | :--- | :--- |
| **Consumed** | `labRequest.created.v1` | Clinical Svc $\rightarrow$ Laboratory Svc | Consumed idempotently when a doctor orders tests; adds investigation to the Laboratory worklist within $\le 30\text{s}$. |
| **Published** | `lab.results.validated.v1` | Laboratory Svc $\rightarrow$ Clinical Svc, Notification Svc, Billing Svc, Reporting Svc | Published upon result validation. Triggers: (1) real-time in-app alert to requesting doctor ($\le 30\text{s}$), (2) automatic lab charge line-item addition on patient invoice in Billing Service, and (3) TAT metrics update in Reporting Service. |

---

## 8. User Interface, Error Handling & Verification

### 8.1 User Interface Requirements

* **Laboratory Worklist Screen:** Filterable by status (`REQUESTED`, `SPECIMEN_RECEIVED`, `IN_PROGRESS`, `RESULT_PENDING_VALIDATION`, `VALIDATED`) and urgency (`STAT`, `URGENT`, `ROUTINE`); displays patient name, `clinicId`, requesting doctor, test name, and request timestamp; auto-updates within 30 seconds.
* **Result Entry & Validation Screen:** Displays patient header and clinical indication notes; structured parameter grid with auto-populated units and reference ranges; automatic high-contrast visual flagging for out-of-range values; PDF/image attachment uploader; distinct **Save Results** and **Validate & Release** actions.
* **Printable Lab Report View:** Formatted with Santé Plus Polyclinic header, patient demographics, test parameters, reference ranges, abnormal flags, clinical interpretation notes, validating technician signature block, and validation timestamp.
* **Bilingual & Tablet Compliance:** Full English and French (`en` / `fr`) localization (`SRS-LOC-01`), touch-friendly $\ge 44 \times 44\text{ dp}$ targets on 10-inch Android tablets (`SRS-INT-06`), and persistent offline/sync indicator (`SRS-INT-04`).

### 8.2 Validation & Error Handling Matrix

| Error / Exception Scenario | HTTP / Error Code | System Response & Recovery |
| :--- | :--- | :--- |
| **Attempt to validate without entered results** | `422 ERR_BUSINESS_RULE` | Block validation; display *"Results must be entered before validation"*. |
| **Missing mandatory result parameter on validation** | `422 ERR_VALIDATION` | Highlight missing fields in active language (EN/FR) and prevent validation. |
| **Result value outside physiological plausibility bounds** | `200 Warning / Override` | Display warning (`SRS-ERR-06`); allow submission after explicit technician confirmation and record override in audit log. |
| **Doctor queries unvalidated lab results** | `403 ERR_FORBIDDEN` | Block access (`SRS-BRL-04`); display *"Results are pending validation"*. |
| **Attempt to modify validated result** | `409 ERR_CONFLICT` | Reject edit; display formal amendment workflow instructions (`FR-LAB-10`). |
| **Backward status transition attempted** | `422 ERR_BUSINESS_RULE` | Block action; display current status and valid forward transitions (`BR-LAB-02`). |

### 8.3 Dependencies & Open Decisions

* **Dependencies:**
  * **Clinical / EMR Service:** Source of `labRequest.created` orders and consumer of validated results inside encounters.
  * **Notification Service:** Delivers in-app result-ready alerts (`FR-NOT-02`) to requesting doctors within 30 seconds.
  * **Billing Service:** Consumes `lab.results.validated.v1` to append test fees to the encounter invoice.
  * **Identity Service:** Authenticates `Laboratory` and `Admin` roles via JWT.
* **Open Decisions Requiring Stakeholder Sign-Off:**
  * **`OD-10` (High Priority):** Define validation authority—whether the entering laboratory technician may validate their own results or whether a senior/supervising laboratory officer must perform validation, and define the authorized amendment workflow for validated reports.
  * **Test Catalogue & Reference Ranges (`BR-LAB-05`):** Mr. Che Rodrigue (Head of Laboratory) and Dr. Ngwa Mirabel (Medical Director) must confirm the initial pre-loaded test catalogue and age/sex-stratified reference ranges before Sprint 4 testing.

### 8.4 Verification & Acceptance Test Coverage

| Test Case ID | Target Requirement(s) | Verification Method & Expected Outcome |
| :--- | :--- | :--- |
| **TC-LAB-001** | `FR-LAB-01`, `FR-LAB-02` | **Integration Test (`T`):** Doctor creates lab request in Clinical Service; verify request appears in Lab worklist within 30 seconds with all required fields. |
| **TC-LAB-002** | `FR-LAB-02`, `FR-LAB-03` | **Functional Test (`T`):** Acknowledge specimen receipt and advance status; verify forward-only transition enforcement and rejection of backward transitions. |
| **TC-LAB-003** | `FR-LAB-03`, `FR-LAB-09`, `SRS-ERR-06` | **Functional Test (`T`):** Enter values outside reference range; verify visual abnormal flagging and audit logging on physiological range override. |
| **TC-LAB-004** | `FR-LAB-04`, `FR-LAB-05`, `SRS-BRL-04` | **Security & Workflow Test (`T`):** Enter results without validating; verify Doctor receives `403` / *"pending validation"*. Validate results; verify Doctor can view results and receives in-app alert within 30 seconds. |
| **TC-LAB-005** | `FR-LAB-05`, `FR-LAB-10` | **Functional & Immutability Test (`T`):** Generate printable lab report; verify subsequent `PUT` edit attempt on validated result returns `409 Conflict`. |
| **TC-LAB-006** | `FR-LAB-06` | **Functional Test (`T`):** Admin creates/updates test in `TestCatalogue`; verify new reference ranges and XAF pricing apply to subsequent orders. |
```

---

Module 4 (**Laboratory Management**) has been documented in full detail. Please confirm when you are ready for me to proceed to **Module 5: Pharmacy and Inventory Management**.