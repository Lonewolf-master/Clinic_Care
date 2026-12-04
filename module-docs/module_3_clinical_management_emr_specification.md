# Module 3: Clinical Management / Electronic Medical Records (EMR)
**System:** ClinicCare — Patient Management System  
**Client:** Santé Plus Polyclinic, Bamenda, Cameroon  
**Responsible Microservice:** Clinical / EMR Service (`clinical-service`)  
**Target Delivery:** Sprint 4  
**Baseline Sources:** ClinicCare FRS v1.0 (§5.3) & ClinicCare SRS v1.0 (§4.3, §5, §6, §7, §8, §14, §15, §16, §17)

---

## 1. Module Overview & Objectives

### 1.1 Module Overview
The Clinical Management module digitizes all aspects of the doctor–patient consultation at Santé Plus Polyclinic. It enables doctors to retrieve a patient's complete chronological medical history, record structured clinical observations using SOAP notes, capture vital signs, assign standardized ICD-10 diagnosis codes, document clinical referrals, and issue electronic prescriptions and laboratory investigation requests. All clinical records are strictly protected, immutable upon finalization, and accessible only to authorized clinical personnel.

### 1.2 Objectives
* Provide doctors with instant access to a patient's complete chronological medical history during consultation.
* Capture structured consultation records including vital signs (with auto-computed BMI), presenting complaints, SOAP notes, diagnoses, and referrals.
* Support offline-bundled WHO ICD-10 diagnosis coding for clinical accuracy and District Health Service reporting.
* Enable doctors to issue prescriptions automatically consumed by the Pharmacy module (`prescription.created`).
* Enable doctors to issue laboratory investigation requests automatically consumed by the Laboratory module (`labRequest.created`).
* Enforce strict role-based access control and record immutability after consultation finalization.

---

## 2. Actors, Consumers & Preconditions

### 2.1 Actors & Service Consumers
* **Primary Actor:** **Doctor** — Opens encounters, reviews patient history, records SOAP notes and diagnoses, issues prescriptions, lab requests, and referrals, and finalizes encounters.
* **Secondary Actor:** **Nurse** — Records vital signs and triage observations within an open encounter; holds read-only access to EMR history.
* **Administrative Actor:** **Admin** — Holds read access (subject to PO/Clinical privacy sign-off) and emergency unlock authority with mandatory audit logging.
* **Downstream Consuming Services:**
  * **Pharmacy Service (`pharmacy-service`):** Consumes `prescription.created` events.
  * **Laboratory Service (`laboratory-service`):** Consumes `labRequest.created` events and supplies validated results back to the consultation view.
  * **Billing Service (`billing-service`):** Consumes `consultation.completed` events to generate consultation line-item charges in XAF.
  * **Reporting Service (`reporting-service`):** Consumes `consultation.completed` events for clinical KPIs and ICD-10 morbidity statistics.
  * **Notification Service (`notification-service`):** Alerts the consulting doctor in real time when requested lab results are validated.

### 2.2 Preconditions
| Operation | Precondition |
| :--- | :--- |
| **Start consultation / encounter** | Patient has a valid `ACTIVE` patient record and an active queue entry with status `Called` or `In Consultation`. User is authenticated as `Doctor`. |
| **Record vital signs** | Encounter is open (`status = OPEN`). User is authenticated with `Nurse` or `Doctor` role. |
| **Record SOAP notes & diagnoses** | Encounter is open (`status = OPEN`). User is authenticated with `Doctor` role. |
| **Issue prescription / lab request / referral** | Encounter is open (`status = OPEN`). Doctor is authenticated. |
| **Finalize encounter** | Encounter is open (`status = OPEN`) and includes at least one ICD-10 diagnosis code in Assessment (`soapAssessment`). User is the authoring `Doctor`. |
| **View medical history** | Patient record exists. User is authenticated with `Doctor` or `Nurse` (read-only) role. |

---

## 3. Functional Requirements (Consolidated FRS & SRS)

> **Preservation & Traceability Note:** Both original FRS identifiers (`FR-EMR-*`) and formalized SRS identifiers (`FR-CLN-*`, `SRS-*`) are preserved below to maintain 100% traceability across both specification baselines.

| SRS ID | FRS ID | Requirement Description | Actor | Priority | Acceptance Criteria & Supplementary Details |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FR-CLN-01** | **FR-EMR-02** | **Create Encounter:** The system SHALL create a new encounter record when a doctor begins a consultation for a patient currently in the queue (`Called` or `In Consultation`). | Doctor | Must Have | **Trigger:** Doctor selects *"Start Consultation"* from the queue.<br>**Record Fields:** `encounterId`, `patientId`, `doctorId`, `appointmentId` (if applicable), `startedAt`, `encounterType` (`OPD`, `ANC`, `EMERGENCY`, `FOLLOW_UP`, `PROCEDURE`).<br>**Postcondition:** Encounter created with `status = OPEN`. |
| **FR-CLN-02** | **FR-EMR-04, FR-EMR-05, FR-EMR-11** | **Structured SOAP Note Interface:** The system SHALL provide a structured SOAP note interface for clinical documentation covering Subjective, Objective, Assessment, and Plan. | Doctor | Must Have | **Sections:** Subjective (presenting complaints), Objective (exam findings + vitals), Assessment (diagnosis), Plan (treatment, prescriptions, referrals).<br>**Capacity:** Each section SHALL support free-text entry with a minimum of **4,000 characters**. |
| **FR-CLN-03** | **FR-EMR-06, FR-EMR-07** | **ICD-10 Diagnosis Coding:** The system SHALL support ICD-10 diagnosis coding via a searchable code list (by code prefix or keyword, min 3 chars), supporting multiple primary and secondary diagnoses per encounter. | Doctor | Must Have | **Offline Requirement:** The WHO ICD-10 database SHALL be bundled locally with the application and SHALL NOT require internet access.<br>**Validation:** At least one ICD-10 code is required on encounter finalization. |
| **FR-CLN-04** | **FR-EMR-03** | **Vital Signs Recording:** The system SHALL allow an authenticated Nurse or Doctor to record patient vital signs within an open encounter. | Nurse, Doctor | Must Have | **Metrics:** Temperature (°C), Blood Pressure (mmHg systolic/diastolic), Pulse (bpm), Respiratory Rate (breaths/min), Oxygen Saturation (`%`), Weight (kg), Height (cm), and auto-computed **BMI**.<br>**Audit:** Stored with recording timestamp and `recordedBy` user ID. |
| **FR-CLN-05** | **FR-EMR-08** | **Prescription Generation:** The system SHALL allow an authenticated Doctor to generate prescriptions within an encounter, specifying one or more medicines from the formulary. | Doctor | Must Have | **Item Fields:** `drugId`, `drugName`, `dosage`, `frequency`, `duration`, `route`, `notes`.<br>**Integration:** Automatically published as `prescription.created` event and visible to Pharmacy module on save. |
| **FR-CLN-06** | **FR-EMR-09** | **Laboratory Test Requests:** The system SHALL allow an authenticated Doctor to issue one or more laboratory investigation requests within an encounter. | Doctor | Must Have | **Integration:** Published as `labRequest.created` event and automatically visible to the Laboratory module worklist on save. |
| **FR-CLN-07** | — | **Patient Referral Documentation:** The system SHALL support structured patient referral documentation within an encounter. | Doctor | Must Have | **Fields:** `referredTo` (internal department or external health facility), `reason`, `urgency`, `notes`. |
| **FR-CLN-08** | **FR-EMR-10** | **In-Encounter Lab Result Display:** The system SHALL display validated laboratory results associated with the current patient directly within the clinical encounter view. | Doctor | Must Have | **Notification:** Doctor receives real-time in-app notification within 30–60s when results are validated (`FR-NOT-02`), and can review them without leaving the consultation screen. |
| **FR-CLN-09** | **FR-EMR-13** | **Encounter Locking & Immutability:** The system SHALL prevent editing of a finalized encounter by any user, maintaining it as an immutable/append-only record. | System / Admin | Must Have | **Rule:** Finalization (`status = FINALIZED`) is irreversible unless explicitly unlocked by an `Admin` with a mandatory reason recorded in the immutable audit log. |
| — | **FR-EMR-01** | **Chronological Medical History:** The system SHALL allow authenticated Doctor users to retrieve and view the complete chronological consultation history for any registered patient. | Doctor | Must Have | Doctor can expand and review all prior consultations, vitals, diagnoses, lab results, and prescriptions for the patient. |
| — | **FR-EMR-12** | **Clinical Role Enforcement:** The system SHALL prevent non-Doctor users from recording diagnoses or creating prescriptions. | System | Must Have | API Gateway and Clinical Service return `403 Forbidden` for any non-Doctor role attempting clinical write/order endpoints. |
| — | **FR-EMR-14** | **Clinical Attribution:** The system SHALL associate each consultation record with the unique IDs of the consulting doctor, the patient, and start/end timestamps. | System | Must Have | Record persists `patientId`, `doctorId`, `startedAt`, `finalizedAt`, and `finalizedBy`. |

---

## 4. Use Case Specification

### UC-EMR-01 / UC-CLN-01: Conduct Patient Consultation
| Attribute | Specification |
| :--- | :--- |
| **Use Case ID** | UC-EMR-01 |
| **Name** | Conduct Patient Consultation |
| **Primary Actor** | Doctor |
| **Secondary Actors** | Nurse (Triage/Vitals), Patient Service, Clinical Service, Laboratory Service, Pharmacy Service, Billing Service |
| **Description** | A doctor opens a clinical encounter for a queued patient, reviews longitudinal medical history, records vital signs, SOAP notes, and ICD-10 diagnoses, issues orders (prescriptions, lab tests, referrals), and finalizes the consultation. |
| **Preconditions** | Patient has an `ACTIVE` record and is in the daily queue with status `Called` or `In Consultation`. Doctor is authenticated with a valid JWT. |
| **Trigger** | Doctor selects *"Start Consultation"* for the next patient in the queue. |
| **Main Success Flow** | 1. Doctor selects patient from the active queue.<br>2. System retrieves patient demographics, photo, and chronological medical history.<br>3. Doctor reviews prior consultations, diagnoses, prescriptions, and validated lab results.<br>4. Nurse (during triage) or Doctor records vital signs (Temp, BP, Pulse, RR, SpO₂, Weight, Height); system auto-calculates BMI.<br>5. Doctor documents structured SOAP notes (Subjective, Objective, Assessment, Plan).<br>6. Doctor searches the offline ICD-10 dictionary and attaches primary and secondary diagnosis code(s).<br>7. Doctor optionally creates an electronic prescription (`prescription.created`).<br>8. Doctor optionally orders laboratory investigations (`labRequest.created`) or records a referral.<br>9. Doctor clicks *"Finalize Consultation"*.<br>10. System locks the encounter (`status = FINALIZED`), sets `finalizedAt`, marks the queue entry `Completed`, and publishes `consultation.completed`. |
| **Alternative Flows** | **Alt-A (No prior history):** System displays *"No prior consultations"* message.<br>**Alt-B (Lab results pending during visit):** Doctor saves encounter as `OPEN`, awaits lab validation alert (`FR-NOT-02`), reviews results in-encounter, and finalizes.<br>**Alt-C (Offline tablet operation):** Encounter, vitals, SOAP notes, prescriptions, and lab orders are stored in local encrypted SQLite/IndexedDB with provisional UUIDs (`FR-SYN-01`) and synchronized automatically upon LAN reconnection. |
| **Exception Flows** | **Exc-1 (ICD-10 search returns no match):** Doctor enters free-text clinical assessment pending code review.<br>**Exc-2 (Downstream service unavailable):** Orders are persisted in `clinical_db` outbox and retried asynchronously.<br>**Exc-3 (Attempt to edit finalized encounter):** System blocks edit and returns `409 Conflict`. |
| **Postconditions** | Encounter record is locked (`FINALIZED`). Prescription and lab request events are queued/delivered to Pharmacy and Laboratory. `consultation.completed` triggers invoice generation in Billing Service and KPI updates in Reporting Service. |

---

## 5. Business Rules

| Rule ID | Rule Name | Description | Status |
| :--- | :--- | :--- | :--- |
| **BR-EMR-01** | Doctor-Only Encounter Authority | Only an authenticated user with the `Doctor` role may create, author SOAP notes for, or finalize a clinical encounter. | Confirmed |
| **BR-EMR-02** | Doctor-Only Ordering Authority | Only an authenticated user with the `Doctor` role may issue prescriptions and laboratory investigation requests. | Confirmed |
| **SRS-BRL-02 / BR-EMR-03** | Active Patient Precondition | An encounter SHALL NOT be created without a valid, `ACTIVE` patient record (`patientId` verified in Patient Service). | Confirmed |
| **SRS-BRL-03 / BR-EMR-04** | Finalized Encounter Immutability | Once an encounter is finalized (`status = FINALIZED`), its clinical content (SOAP notes, diagnoses, vitals) SHALL be read-only for all users. Unlocking requires an `Admin` action with a mandatory reason logged in the immutable audit trail. | Confirmed (SRS) / Addendum TBD (OD-08) |
| **BR-EMR-05** | Mandatory Clinical Access Audit | Every read or write access to a patient's clinical record MUST be recorded in the immutable audit log (`FR-IDN-03`). | Confirmed |
| **BR-EMR-06** | ICD-10 Catalogue Governance | The WHO ICD-10 version and bundled code list must be clinically validated and maintained under version control (OD-11). | Open Decision (OD-11) |

---

## 6. Logical Data Model & Entities (`clinical_db`)

### 6.1 Encounter Entity (`encounters`)
| Field Name | Data Type | Length / Precision | Mandatory | Default | Validation & Constraints | Sensitive (PHI) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `encounterId` | UUID | 36 | Yes | Generated (v4) | Primary Key; unique | No |
| `patientId` | UUID | 36 | Yes | — | Logical FK → `Patient.patientId` | No |
| `doctorId` | UUID | 36 | Yes | — | Logical FK → `User.userId` (`Doctor`) | No |
| `appointmentId` | UUID | 36 | No | `NULL` | Logical FK → `Appointment.appointmentId` | No |
| `encounterType` | Enum | — | Yes | `OPD` | `OPD`, `ANC`, `EMERGENCY`, `FOLLOW_UP`, `PROCEDURE` | No |
| `status` | Enum | — | Yes | `OPEN` | `OPEN`, `FINALIZED` (immutable once `FINALIZED`) | No |
| `soapSubjective` | Text | 4,000 | No | `NULL` | Presenting complaints & history | **Yes** |
| `soapObjective` | Text | 4,000 | No | `NULL` | Physical examination findings | **Yes** |
| `soapAssessment` | Text | 4,000 | No | `NULL` | Clinical impression; must include ≥1 ICD-10 code on finalize | **Yes** |
| `soapPlan` | Text | 4,000 | No | `NULL` | Treatment plan, follow-up instructions | **Yes** |
| `diagnoses` | JSON Array | — | No | `[]` | Array of `{ icd10Code, description, type: 'PRIMARY' \| 'SECONDARY' }` | **Yes** |
| `referrals` | JSON Array | — | No | `[]` | Array of `{ referredTo, reason, urgency, notes }` | **Yes** |
| `startedAt` | DateTime | — | Yes | `Now (UTC)` | ISO 8601 timestamp | No |
| `finalizedAt` | DateTime | — | No | `NULL` | Set on finalize action | No |
| `finalizedBy` | UUID | 36 | No | `NULL` | Logical FK → `User.userId` | No |

### 6.2 Vital Signs Entity (`vital_signs`)
| Field Name | Data Type | Unit / Format | Mandatory | Validation & Constraints | Sensitive (PHI) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `vitalId` | UUID | 36 | Yes | Primary Key; generated | No |
| `encounterId` | UUID | 36 | Yes | FK → `Encounter.encounterId` | No |
| `patientId` | UUID | 36 | Yes | Logical FK → `Patient.patientId` | No |
| `temperatureC` | Decimal | °C (4,1) | No | Clinical range validation | **Yes** |
| `bpSystolic` | Integer | mmHg | No | Positive integer (e.g., `120`) | **Yes** |
| `bpDiastolic` | Integer | mmHg | No | Positive integer (e.g., `80`) | **Yes** |
| `pulseBpm` | Integer | bpm | No | Clinical range validation | **Yes** |
| `respiratoryRate` | Integer | breaths/min | No | Clinical range validation | **Yes** |
| `oxygenSaturation` | Integer | `%` (0–100) | No | `0 <= SpO2 <= 100` | **Yes** |
| `weightKg` | Decimal | kg (5,2) | No | Positive decimal | **Yes** |
| `heightCm` | Decimal | cm (5,1) | No | Positive decimal | **Yes** |
| `bmi` | Decimal | kg/m² (4,1) | No | Auto-computed: `weightKg / (heightCm / 100)^2` | **Yes** |
| `recordedBy` | UUID | 36 | Yes | Logical FK → `User.userId` (`Nurse` or `Doctor`) | No |
| `recordedAt` | DateTime | ISO 8601 | Yes | System timestamp (UTC) | No |

### 6.3 Prescription Entity (`prescriptions`)
| Field Name | Data Type | Length / Precision | Mandatory | Default | Validation & Constraints | Sensitive (PHI) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `prescriptionId` | UUID | 36 | Yes | Generated (v4) | Primary Key; owned by Clinical Service | No |
| `encounterId` | UUID | 36 | Yes | — | FK → `Encounter.encounterId` | No |
| `patientId` | UUID | 36 | Yes | — | Logical FK → `Patient.patientId` | No |
| `prescribedBy` | UUID | 36 | Yes | — | Logical FK → `User.userId` (`Doctor`) | No |
| `prescribedAt` | DateTime | — | Yes | `Now (UTC)` | ISO 8601 timestamp | No |
| `items` | JSON Array | — | Yes | — | Each: `{ drugId, drugName, dosage, frequency, duration, route, notes }` | **Yes** |
| `status` | Enum | — | Yes | `PENDING` | `PENDING`, `DISPENSED`, `PARTIALLY_DISPENSED`, `CANCELLED` (synced via Pharmacy events) | No |

---

## 7. API & Event-Driven Integration Contracts

### 7.1 Synchronous REST Endpoints (`/api/v1`)
All endpoints enforce JWT authentication, RBAC validation at the API Gateway and Clinical Service (`SRS-SEC-03`), `X-Correlation-ID` header propagation (`SRS-INT-24`), and the standard JSON response envelope (`SRS-INT-11`).

| Interface ID | Method | Endpoint Path | Authorized Roles | Description |
| :--- | :--- | :--- | :--- | :--- |
| **INT-CLN-01** | `POST` | `/api/v1/encounters` | `Doctor` | Start a new clinical encounter for a queued patient. |
| — | `GET` | `/api/v1/encounters?patientId={id}` | `Doctor`, `Nurse` (RO), `Admin` | Retrieve paginated chronological encounter history for a patient. |
| — | `GET` | `/api/v1/encounters/{id}` | `Doctor`, `Nurse` (RO), `Admin` | Retrieve full encounter details (SOAP, vitals, diagnoses, prescriptions, lab requests, referrals). |
| **INT-CLN-02** | `PUT` | `/api/v1/encounters/{id}/soap` | `Doctor` | Save or update SOAP note sections and ICD-10 diagnoses while `status = OPEN`. |
| — | `POST` | `/api/v1/encounters/{id}/vitals` | `Nurse`, `Doctor` | Record vital signs and compute BMI within an open encounter. |
| **INT-CLN-03** | `POST` | `/api/v1/encounters/{id}/prescriptions` | `Doctor` | Create a prescription within the encounter and emit `prescription.created`. |
| **INT-CLN-04** | `POST` | `/api/v1/encounters/{id}/lab-requests` | `Doctor` | Order laboratory investigation(s) within the encounter and emit `labRequest.created`. |
| — | `POST` | `/api/v1/encounters/{id}/referrals` | `Doctor` | Record an internal department or external facility referral. |
| — | `POST` | `/api/v1/encounters/{id}/finalize` | `Doctor` | Lock the encounter (`FINALIZED`), mark queue `Completed`, and emit `consultation.completed`. |
| — | `POST` | `/api/v1/encounters/{id}/unlock` | `Admin` | Unlock a finalized encounter with mandatory `{ reason }` logged to audit trail. |
| — | `GET` | `/api/v1/icd10/search?q={query}` | `Doctor`, `Nurse` | Local offline-capable search across bundled WHO ICD-10 codes (min 3 characters). |

### 7.2 Asynchronous Domain Events
| Event Type | Direction | Payload Summary (PHI Minimized per `SRS-INT-26`) | Consuming Services |
| :--- | :--- | :--- | :--- |
| `prescription.created.v1` | **Published** | `{ prescriptionId, encounterId, patientId, prescribedBy, items, prescribedAt }` | Pharmacy Service |
| `labRequest.created.v1` | **Published** | `{ labRequestId, encounterId, patientId, requestedBy, testId, urgency, clinicalNotes }` | Laboratory Service |
| `consultation.completed.v1` | **Published** | `{ encounterId, patientId, doctorId, encounterType, diagnoses, finalizedAt }` | Billing Service, Reporting Service, Appointment Service |
| `lab.results.validated.v1` | **Consumed** | `{ labRequestId, encounterId, patientId, validatedAt }` | Triggers in-encounter result refresh & doctor alert |
| `dispensing.completed.v1` | **Consumed** | `{ prescriptionId, dispensingStatus }` | Updates local prescription status badge in EMR |

---

## 8. User Interface, Validation & Error Handling

### 8.1 User Interface Requirements
* **Consultation Screen (10-inch Android Tablet Optimized, ≥44×44 dp touch targets):**
  * Persistent **Patient Header Card** (`clinicId`, full name, age/DOB, sex, blood group, photo thumbnail).
  * **Tabbed / Split Panels:** Vital Signs Entry Panel (with auto-BMI), Structured SOAP Note Editor (Subjective, Objective, Assessment, Plan — 4,000 chars each), ICD-10 Type-Ahead Search Widget, Multi-Item Prescription Form, Lab Investigation Order Form, Referral Form, In-Encounter Validated Lab Results Viewer, and **"Finalize Consultation"** action button.
* **Unsaved Changes & Sync Indicators:** Warn user before navigating away with unsaved clinical edits (`SRS-INT-05`); display persistent sync badge (`SYNCED`, `SYNCING`, `OFFLINE`, `CONFLICT_PENDING` per `SRS-INT-04`).
* **Bilingual Support:** Full English (`en`) and French (`fr`) UI labels, clinical prompts, and error messages (`SRS-LOC-01`).

### 8.2 Validation & Error Handling Matrix
| Error Scenario | HTTP Status | Error Code | System Response & User Feedback |
| :--- | :--- | :--- | :--- |
| Consultation opened without active queue entry | `422` | `ERR_BUSINESS_RULE` | Block creation; display *"Patient must be in queue to start consultation."* |
| Non-Doctor attempts SOAP, diagnosis, or prescription write | `403` | `ERR_FORBIDDEN` | Reject request; display *"You do not have permission to perform this clinical action."* |
| Attempt to edit a `FINALIZED` encounter | `409` | `ERR_CONFLICT` | Reject edit; display *"This consultation has been finalized and cannot be modified."* |
| Finalize attempted without an ICD-10 diagnosis | `422` | `ERR_VALIDATION` | Highlight Assessment section; require at least one ICD-10 code. |
| Tablet offline during consultation / ordering | `200` (Local) | — | Persist encounter, vitals, SOAP, prescriptions, and lab orders in encrypted local SQLite with provisional UUIDs; queue for automatic sync (`FR-SYN-01`). |

---

## 9. Open Decisions, Traceability & Verification

### 9.1 Open Decisions Impacting Module 3
* **OD-08 (High):** Define the post-finalization amendment workflow—whether a finalized consultation can be amended via an append-only addendum, and who holds approval authority.
* **OD-11 (Medium):** Confirm the exact WHO ICD-10 version/subset bundled in the application and assign maintenance ownership.
* **SRS-SEC-04 (Proposed):** Confirm emergency override procedures if a Doctor needs to view historical EMR records for a patient not currently assigned to their active queue.

### 9.2 Verification & Test Cases
| Test Case ID | Requirement Ref | Verification Method | Test Description & Expected Outcome |
| :--- | :--- | :--- | :--- |
| **TC-CLN-001** | `FR-CLN-01` | Test (`T`) | Doctor starts consultation for queued patient → Encounter created with `status = OPEN` and linked `patientId`. |
| **TC-CLN-002** | `FR-CLN-02` | Test (`T`) | Save and retrieve 4,000-character SOAP notes across all 4 sections without data truncation. |
| **TC-CLN-003** | `FR-CLN-03` | Test (`T`) | Disconnect tablet from LAN (`airplane mode`); search ICD-10 by keyword `"malaria"` and code prefix → Matching codes returned offline. |
| **TC-CLN-004** | `FR-CLN-04` | Test (`T`) | Nurse records vitals (`70 kg`, `175 cm`) → System stores vitals with recorder ID/timestamp and computes `BMI = 22.9`. |
| **TC-CLN-005** | `FR-CLN-05` | Test (`T`) | Doctor saves prescription → `prescription.created` event received by Pharmacy Service within 5 seconds. |
| **TC-CLN-006** | `FR-CLN-06` | Test (`T`) | Doctor orders lab test → `labRequest.created` event appears in Laboratory worklist within 30 seconds. |
| **TC-CLN-008** | `FR-CLN-08` | Test (`T`) | Lab validates test result → Doctor receives in-app alert within 30 seconds and views result inside encounter. |
| **TC-CLN-09** | `FR-CLN-09` | Test (`T`) | Doctor finalizes encounter → Subsequent `PUT /soap` returns `409 Conflict`; `Admin` unlock logs mandatory reason in audit trail. |