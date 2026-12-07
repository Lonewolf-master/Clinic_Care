ClinicCare – Patient Management System  |  Software Requirements Specification  |  CC-SRS-v1.0

**SANTÉ PLUS POLYCLINIC**

Bamenda, Cameroon

**ClinicCare – Patient Management System**

**Software Requirements Specification**

| **Attribute** | **Value** |
| --- | --- |
| Document Reference | CC-SRS-v1.0 |
| Version | 1.0 |
| Status | DRAFT – Pending Stakeholder Review |
| Based on FRS | ClinicCare FRS v1.0 (CC-FRS-v1.0) |
| Prepared by | Systems Analysis Team |
| Client | Santé Plus Polyclinic, Bamenda, Cameroon |
| Date | December 2026 |
| Classification | Confidential – Project Use Only |
| SRS Standard | ISO/IEC/IEEE 29148:2018 |

*This SRS is an expansion of the existing ClinicCare Functional Requirements Specification (CC-FRS-v1.0). All original FRS requirements are preserved. New requirements added in this SRS carry the prefix SRS- to distinguish them from original FR-* requirements.*

# Section 1: Introduction

## 1.1 Purpose

This Software Requirements Specification (SRS) defines the complete requirements for ClinicCare – Patient Management System, a healthcare information system commissioned by Santé Plus Polyclinic, Bamenda, Cameroon. It is an expansion and formalization of the ClinicCare Functional Requirements Specification (CC-FRS-v1.0) and supersedes it as the authoritative requirements baseline.

This SRS serves as the contractual requirements reference between the Product Owner, development team, and other project stakeholders. It establishes the requirements that the system SHALL satisfy before it is accepted into production.

## 1.2 Intended Audience

- Product Owner and Clinical Stakeholders: to verify that approved requirements are faithfully captured.

- Software Development Team: as the authoritative specification for all implementation work.

- QA and Test Team: as the basis for all test planning, test design, and acceptance criteria.

- Software Architect: to inform the Software Design Description (SDD) and architecture decisions.

- Database Designer: to inform logical and physical data modelling.

- UX/UI Designer: to understand interface and usability requirements.

- Project Manager: to establish scope boundaries and change-control baseline.

- Auditors and Compliance Officers: to verify data protection and clinical record requirements.

## 1.3 Document Conventions

Requirements are expressed using the following modal verbs as defined in ISO/IEC/IEEE 29148:

| **Keyword** | **Meaning** |
| --- | --- |
| SHALL | Mandatory requirement. The system must implement this. |
| SHOULD | Recommended requirement. Strong expectation; deviation must be justified. |
| MAY | Optional requirement. Permitted but not mandated. |
| SHALL NOT | Mandatory prohibition. |

Requirement IDs follow these conventions:

| **Prefix** | **Scope** |
| --- | --- |
| FR-PAT-xx | Functional: Patient module (from FRS) |
| FR-APT-xx | Functional: Appointment module (from FRS) |
| FR-CLN-xx | Functional: Clinical/EMR module (from FRS) |
| FR-LAB-xx | Functional: Laboratory module (from FRS) |
| FR-PHA-xx | Functional: Pharmacy module (from FRS) |
| FR-BIL-xx | Functional: Billing module (from FRS) |
| FR-MAT-xx | Functional: Maternity/ANC module (from FRS) |
| FR-RPT-xx | Functional: Reporting module (from FRS) |
| FR-IDN-xx | Functional: Identity/RBAC module (from FRS) |
| FR-SYN-xx | Functional: Synchronisation module (from FRS) |
| NFR-PERF-xx | Non-Functional: Performance (from FRS) |
| NFR-SEC-xx | Non-Functional: Security (from FRS) |
| NFR-REL-xx | Non-Functional: Reliability (from FRS) |
| SRS-INT-xx | SRS addition: Interface requirement |
| SRS-DAT-xx | SRS addition: Data/entity requirement |
| SRS-SEC-xx | SRS addition: Security/privacy (expanded) |
| SRS-ERR-xx | SRS addition: Error handling |
| SRS-DEP-xx | SRS addition: Deployment/environment |
| SRS-CON-xx | SRS addition: Constraint/assumption |
| SRS-BRL-xx | SRS addition: Business rule (expanded) |
| SRS-VER-xx | SRS addition: Verification requirement |
| TC-xx-yyy | Test case reference (to be assigned in Test Plan) |

Requirements marked [PROPOSED] represent technically recommended specifications that have NOT yet received explicit Product Owner approval. Requirements marked [TBD] indicate that the specification is incomplete and requires a decision before development can proceed.

## 1.4 Definitions, Acronyms, and Abbreviations

| **Term** | **Definition** |
| --- | --- |
| ANC | Antenatal Care |
| API | Application Programming Interface |
| RBAC | Role-Based Access Control |
| EMR | Electronic Medical Record |
| FRS | Functional Requirements Specification |
| SRS | Software Requirements Specification |
| SDD | Software Design Description |
| ICD-10 | International Classification of Diseases, 10th Revision |
| SOAP | Subjective, Objective, Assessment, Plan (clinical note format) |
| JWT | JSON Web Token |
| UUID | Universally Unique Identifier |
| LAN | Local Area Network |
| MTN MoMo | MTN Mobile Money |
| XAF | Central African CFA franc (currency) |
| PII | Personally Identifiable Information |
| PHI | Protected Health Information |
| OD | Open Decision (unresolved project decision) |
| TBD | To Be Decided |
| PROPOSED | Technically recommended; pending stakeholder approval |
| NFR | Non-Functional Requirement |
| UAT | User Acceptance Testing |
| CE | Conflict Error (synchronisation) |
| DLQ | Dead-Letter Queue (failed message handling) |
| REST | Representational State Transfer |
| HTTP | HyperText Transfer Protocol |
| HTTPS | HTTP over TLS |
| TLS | Transport Layer Security |
| OTP | One-Time Password |
| MFA | Multi-Factor Authentication |
| GDPR | General Data Protection Regulation (EU reference) |
| CPA | Cameroon Personal Data Protection Law (Law No. 2010/012) |

## 1.5 References

- CC-FRS-v1.0 — ClinicCare Functional Requirements Specification v1.0 (source document)

- ISO/IEC/IEEE 29148:2018 — Systems and software engineering — Life cycle processes — Requirements engineering

- ICD-10 — International Classification of Diseases, 10th Revision, WHO

- MTN Mobile Money API Documentation (see OD-06)

- Orange Money API Documentation (see OD-06)

- Cameroon Law No. 2010/012 of 21 December 2010 on Cybersecurity and Cybercrime

- [TBD] SMS Gateway provider API documentation (see OD-05)

## 1.6 Relationship Between FRS and This SRS

This SRS is a superset of CC-FRS-v1.0. The FRS established the functional requirements baseline across 10 modules. This SRS:

- Preserves all FRS requirements with original IDs unchanged.

- Supplements each functional requirement with preconditions, postconditions, error handling, and responsible microservice.

- Adds Section 5 (External Interfaces), Section 6 (Internal Microservice Communication), Section 7 (Offline/Sync), Section 8 (Data Dictionary), Section 10 (Security/Privacy expanded), Section 11 (Error Handling), and Sections 12–18.

- Introduces new SRS-prefixed requirement IDs for all additions. These do not alter original FR-* IDs.

*No original FRS requirement has been removed, simplified, or reworded. Where a requirement is expanded, the original text is preserved verbatim and supplementary details are added below it.*

## 1.7 Document Scope and Boundaries

This SRS covers the ClinicCare Patient Management System as deployed at Santé Plus Polyclinic, Bamenda. The system boundary encompasses:

- Android tablet application (clinical and administrative workflow)

- Desktop/web browser interface (administrative and reporting)

- Local Node.js application server deployed on clinic LAN

- 12 microservices: API Gateway, Patient, Appointment, Clinical/EMR, Laboratory, Pharmacy, Billing, Maternity, Identity, Reporting, Notification, Synchronisation

- Integrations with MTN Mobile Money and Orange Money (where contracted — see OD-06)

- SMS notification gateway (provider TBD — see OD-05)

Out of scope (see Section 2.11):

- Insurance billing integration (not in approved scope)

- Telemedicine or video consultation

- National health information system (HIS) interoperability

- Laboratory instrument interfaces (ASTM/HL7 device integration)

# Section 2: Overall System Description

## 2.1 Product Perspective

ClinicCare is a purpose-built, offline-first healthcare patient management system for Santé Plus Polyclinic. It is not a configuration of an existing product. It operates as a self-contained information system within the clinic LAN and optionally synchronises with cloud infrastructure if that scope is confirmed (see OD-04).

The system replaces manual paper-based workflows for patient registration, consultation, laboratory, pharmacy, billing, and maternity services. Android tablets function as primary clinical workstations. A local Node.js server hosts all microservices and the relational database. Desktop browsers provide access to reporting and administration.

## 2.2 Product Objectives

- Eliminate paper-based patient records and manual billing.

- Provide reliable clinical workflows even when internet connectivity is unavailable.

- Enforce role-based access to protect patient confidentiality.

- Reduce patient waiting time through digital queue management.

- Support bilingual (English and French) operation for all clinical staff.

- Generate clinical and administrative reports for management.

- Provide an auditable record of all system actions for compliance purposes.

## 2.3 Product Functions (Summary)

| **Module** | **Key Capabilities** |
| --- | --- |
| M1 Patient | Registration, ID generation, search, photo, barcode, demographics, deduplication |
| M2 Appointment & Queue | Booking, scheduling, digital queue, call-next, status tracking |
| M3 Clinical/EMR | SOAP notes, ICD-10 diagnosis, vital signs, prescriptions, referrals |
| M4 Laboratory | Test request, specimen tracking, result entry, result delivery |
| M5 Pharmacy | Prescription dispensing, inventory, stock alerts, dispense record |
| M6 Billing | Invoice generation, itemised billing, Mobile Money and cash payments |
| M7 Maternity/ANC | Pregnancy record, antenatal visits, fundal height, foetal monitoring |
| M8 Reporting | Clinical, operational, financial dashboards; scheduled exports |
| M9 Identity/RBAC | User management, 6 roles, JWT auth, audit log, MFA (admin) |
| M10 Notifications | SMS and in-app alerts for appointments, results, reminders |
| Offline/Sync | Offline data capture, provisional UUIDs, background sync ≤5 min lag |
| Localisation | English/French bilingual UI; date/currency in Cameroonian locale |

## 2.4 User Classes and Characteristics

| **Role** | **Description** | **Technical Level** | **Primary Interface** |
| --- | --- | --- | --- |
| Doctor | Performs clinical consultations, writes EMR notes, orders tests and prescriptions | Moderate | Android tablet |
| Nurse | Checks in patients, records vitals, assists clinical workflows | Basic–Moderate | Android tablet |
| Laboratory Staff | Receives test requests, records specimen receipt, enters results | Basic–Moderate | Android tablet / Desktop |
| Pharmacy Staff | Dispenses medications, manages drug inventory | Basic–Moderate | Android tablet / Desktop |
| Cashier | Generates invoices, processes payments, issues receipts | Basic | Android tablet / Desktop |
| Admin | Manages users, roles, system configuration, runs reports | Moderate–High | Desktop browser |

## 2.5 Operating Environment

### 2.5.1 Hardware Environment

- Local Server: Dedicated machine on clinic LAN running Node.js application server and relational database. Specifications TBD (see SRS-DEP-01).

- Android Tablets: Minimum 4 units for clinical use. Screen size ≥ 10 inches recommended. Local WiFi connectivity required.

- Desktop Computers: 2–4 units for administration and reporting. Standard workstations with modern browser.

- Network Equipment: WiFi access point(s) covering all clinical areas. Ethernet backbone to server.

- Barcode Printer: For patient wristband/card generation (printer model TBD — see OD-01).

### 2.5.2 Software Environment

- Server OS: Linux (distribution TBD — see SRS-DEP-02).

- Runtime: Node.js ≥ 18 LTS.

- Database: Relational database — engine TBD (see OD-03).

- Android: Version ≥ 10 (API level 29) [PROPOSED — see SRS-CON-03].

- Desktop Browsers: Chrome ≥ 110 or Firefox ≥ 110 [PROPOSED — see SRS-CON-04].

- Android App: Native or cross-platform (framework TBD — SDD decision).

### 2.5.3 Network Environment

- Primary: WiFi LAN within clinic premises.

- Internet: Intermittent — system must remain fully operational during outages.

- Sync: Periodic background synchronisation when connectivity is available.

- Cloud: Optional — scope not yet confirmed (see OD-04).

## 2.6 System Constraints

- Budget: 18,000,000 XAF total project budget.

- Timeline: 6 months (8 sprints) from contract start.

- Team: 4 developers.

- Deployment: On-premises LAN only. No cloud dependency for core clinical operations.

- Language: User interface shall be available in both English and French.

- Currency: All monetary values in XAF (CFA franc).

- Open Decisions: Four critical blockers (OD-01 through OD-04) must be resolved before dependent sprints can begin.

## 2.7 Assumptions

These assumptions are formally registered in Section 13. Key assumptions include:

- [SRS-CON-01] A stable local WiFi network is available throughout all clinical areas.

- [SRS-CON-02] A dedicated server machine will be procured and made available before Sprint 1.

- [SRS-CON-03] Android tablets will run Android 10 or higher.

- [SRS-CON-05] Clinical staff will be available for user acceptance testing in Sprint 8.

## 2.8 Dependencies

- [SRS-CON-07] MTN Mobile Money API credentials and sandbox access — required before Sprint 5.

- [SRS-CON-08] SMS gateway provider selection and credentials — required before Sprint 6.

- [SRS-CON-09] Patient ID format and check-digit algorithm (OD-01) — required before Sprint 2.

## 2.9 Out-of-Scope Functionality

| **Feature** | **Reason Out of Scope** |
| --- | --- |
| Insurance billing integration | Not in approved Product Owner brief |
| Telemedicine / video consultation | Not in approved scope |
| HL7 FHIR national HIS interoperability | Not contracted |
| Laboratory device (ASTM) interface | Not in approved scope |
| Payroll management | Not a clinic PMS function |
| Inventory procurement (purchase orders) | Stock alerts only; PO workflow out of scope |
| Patient portal (self-service) | Not in approved scope |
| Multi-site (multi-clinic) deployment | Single-clinic deployment only |

# Section 3: Stakeholders and User Requirements

## 3.1 Stakeholder Register

| **Stakeholder** | **Role** | **Interests** | **Communication** |
| --- | --- | --- | --- |
| Dr. Ngwa Mirabel | Product Owner / Medical Director | Clinical accuracy, compliance, patient safety | Sprint reviews, sign-off |
| Polyclinic Administration | Business Owner | Financial efficiency, billing, reporting | Demos, UAT |
| Clinical Staff (Doctors, Nurses) | Primary Users | Ease of use, speed, reliability | Training, UAT |
| Laboratory / Pharmacy Staff | Secondary Users | Accurate orders, stock visibility | Training, UAT |
| Cashier Staff | Secondary Users | Fast payment processing | Training, UAT |
| IT Administrator | System Administrator | System reliability, backups, security | Technical reviews |
| Development Team | Delivery | Clear requirements, timely decisions | Daily standups |
| Patients | End Beneficiaries | Privacy, accuracy of their records | Indirect (through staff) |

## 3.2 Role Definitions and Permission Matrix

The system defines six (6) RBAC roles. The table below shows module-level access permissions.

| **Module** | **Doctor** | **Nurse** | **Laboratory** | **Pharmacy** | **Cashier** | **Admin** |
| --- | --- | --- | --- | --- | --- | --- |
| Patient — View | ✓ | ✓ | ✓ (limited) | ✓ (limited) | ✓ (limited) | ✓ |
| Patient — Register/Edit |  | ✓ |  |  |  | ✓ |
| Appointments — View | ✓ | ✓ |  |  | ✓ | ✓ |
| Appointments — Book/Manage |  | ✓ |  |  |  | ✓ |
| EMR — Read own patients | ✓ | Read-only |  |  |  | Open [Clinical approval] |
| EMR — Write / SOAP notes | ✓ |  |  |  |  |  |
| Lab — Order tests | ✓ |  |  |  |  |  |
| Lab — Receive / Enter results |  |  | ✓ |  |  |  |
| Pharmacy — Dispense |  |  |  | ✓ |  |  |
| Pharmacy — Inventory |  |  |  | ✓ |  | ✓ |
| Billing — View invoice | ✓ |  |  |  | ✓ | ✓ |
| Billing — Create invoice |  |  |  |  | ✓ | ✓ |
| Billing — Process payment |  |  |  |  | ✓ |  |
| Maternity — Read | ✓ | ✓ |  |  |  | Open [Clinical approval] |
| Maternity — Write | ✓ | ✓ |  |  |  | Open [Clinical approval] |
| Reports — Clinical | ✓ |  |  |  |  | ✓ |
| Reports — Financial |  |  |  |  |  | ✓ |
| Reports — Operational |  |  |  |  |  | ✓ |
| User Management |  |  |  |  |  | ✓ |
| System Configuration |  |  |  |  |  | ✓ |
| Audit Log — View |  |  |  |  |  | ✓ |

Note: "✓" = full access; "Read-only" = read access only; blank = no access. Fine-grained permission rules are defined in Section 4 (FR-IDN) and enforced at the API Gateway level.

Admin access to EMR and ANC records remains unresolved pending clinical approval; the matrix does not grant that access.

## 3.3 User Workflow Summaries

### 3.3.1 Doctor

- Receives list of patients waiting for consultation.

- Calls next patient from queue.

- Reviews patient registration and history.

- Records SOAP note, vital signs, ICD-10 diagnosis.

- Orders laboratory tests and prescriptions.

- Reviews lab results when available.

- Issues referrals if required.

### 3.3.2 Nurse

- Registers new patients or retrieves existing records.

- Books or modifies appointments.

- Records vital signs at triage.

- Manages patient queue — checks in patients and updates status.

- Assists maternity antenatal check-ins.

### 3.3.3 Laboratory Staff

- Views incoming test requests.

- Marks specimen as received with collection timestamp.

- Enters test results (numerical, categorical, free text).

- Marks result as validated and available.

### 3.3.4 Pharmacy Staff

- Views incoming prescriptions from EMR.

- Checks stock availability.

- Dispenses medication and records dispense event.

- Manages drug inventory — receives stock, records stock movements.

- Receives low-stock alerts.

### 3.3.5 Cashier

- Views outstanding invoices for the day.

- Initiates Mobile Money payment or records cash payment.

- Issues printed or digital receipt.

- Reconciles daily collections.

### 3.3.6 Admin

- Creates and manages user accounts and role assignments.

- Reviews audit logs for suspicious activity.

- Runs operational and financial reports.

- Configures system parameters (appointment types, service catalogue, drug catalogue).

- Manages system backups and monitors system health.

# Section 4: Functional Requirements

All functional requirements in this section are preserved from CC-FRS-v1.0 with original IDs unchanged. Supplementary details (preconditions, postconditions, workflows, error handling, responsible microservice) have been added below each requirement.

*PRESERVATION RULE: No original FR-* requirement ID has been altered, removed, or merged. If additional behaviour is specified, it appears below the original requirement as a sub-requirement using the original ID with alphabetic suffix (e.g. FR-PAT-01.a).*

## 4.1 Module M1 — Patient Registration and Management

**Responsible Microservice:** Patient Service

**Database Ownership:** Patient Service owns patient records

**Sprint:** Sprint 2

**[FR-PAT-01] SHALL** The system SHALL allow authenticated Nurse or Admin users to register a patient by capturing required demographic and contact information.

- A successful registration creates a patient record and returns its unique patient ID.
- Registration SHALL fail with a field-specific validation error when required information is missing.

**[FR-PAT-02] SHALL** The system SHALL generate a unique, non-repeating, permanent patient identification number for every successfully registered patient.

- No two patients may share the same patient ID. The format and check digit remain subject to OD-01.

**[FR-PAT-03] SHALL** The system SHALL capture mandatory demographic information: full name, date of birth, biological sex, and registration date.

- Registration SHALL fail if any mandatory field is missing; a specific error message SHALL identify the missing field.

**[FR-PAT-04] SHALL** The system SHALL capture optional patient contact information, including phone number, residential address, and emergency contact name and phone.

- Optional information is stored when provided and is not required for registration.

**[FR-PAT-05] SHALL** The system SHALL allow authenticated users to search for patients by patient ID, full name, phone number, or date of birth.

- Search performance and supported matching behavior remain subject to the applicable approved performance requirements.

**[FR-PAT-06] SHALL** The system SHALL display a list of matching records when a search returns more than one patient.

- Partial name results SHALL be limited to a configurable maximum.

**[FR-PAT-07] SHALL** The system SHALL detect potential duplicate registrations when a new patient's name and date of birth match an existing record and display a warning before registration proceeds.

**[FR-PAT-08] SHALL** The system SHALL allow an authorized Nurse or Admin to override a duplicate warning only after explicitly confirming that the new patient is a distinct individual.

- The override action SHALL be recorded in the audit log.

**[FR-PAT-09] SHALL** The system SHALL allow authenticated Nurse or Admin users to update non-clinical patient information, including name, contact details, and address.

- Previous values SHALL be retained in the audit history.

**[FR-PAT-10] SHALL** The system SHALL display the patient's registration date, patient ID, and visit-history summary on the patient detail screen.

**[FR-PAT-11] SHALL** The system SHALL prevent deletion of a patient record that has associated clinical, billing, or laboratory records.

**[FR-PAT-12] SHALL** The system SHALL support offline patient registration, storing the record locally with a provisional ID until synchronization assigns the permanent ID.

### Proposed patient-management extensions not mapped to FRS v1.0

Patient photograph capture/display and printable patient cards or wristbands are proposed extensions. They are not represented by FR-PAT-03 or FR-PAT-05 and require separate scope approval before being treated as baseline requirements.

## 4.2 Module M2 — Appointment and Queue Management

**Responsible Microservice:** Appointment Service

**Sprint:** Sprint 3

**[FR-APT-01] SHALL** The system SHALL allow nurses and administrators to book appointments for patients.

- Booking fields: Patient (lookup), date, time slot, appointment type, assigned doctor, reason (optional).

- Double-booking prevention: System SHALL reject a booking that conflicts with an existing confirmed appointment for the same doctor.

**[FR-APT-02] SHALL** The system SHALL display a visual appointment calendar for each doctor, viewable by day, week, and month.

- Calendar SHALL show appointment status: SCHEDULED, CHECKED_IN, IN_PROGRESS, COMPLETED, CANCELLED, NO_SHOW.

**[FR-APT-03] SHALL** The system SHALL manage a real-time digital queue for each doctor.

- Queue entry created on patient check-in.

- Queue SHALL display: position, patient name (truncated to protect privacy in shared screens), wait time estimate.

- Doctor interface SHALL show a "Call Next Patient" action.

**[FR-APT-04] SHALL** The system SHALL allow appointment cancellation with a mandatory reason code.

- Cancelled appointments SHALL trigger an SMS notification to the patient if a phone number is registered (FR-NOT-01).

**[FR-APT-05] SHALL** The system SHALL record no-show status when a patient fails to attend a scheduled appointment.

- No-show SHALL be manually set by Nurse or Admin after the appointment time passes.

**[FR-APT-06] SHALL** The system SHALL support walk-in patient registration into the queue without a prior appointment.

- Walk-in queue entry SHALL be distinguished from appointment-based entries.

**[FR-APT-07] SHALL** The system SHALL provide appointment scheduling configuration including working hours, slot durations, and holiday/closure dates.

- Configuration SHALL be accessible to Admin only.

## 4.3 Module M3 — Clinical Consultation and EMR

**Responsible Microservice:** Clinical/EMR Service

**Sprint:** Sprint 4

**[FR-CLN-01] SHALL** The system SHALL create a new encounter record when a doctor begins a consultation.

- Trigger: Doctor selects "Start Consultation" from the queue.

- Precondition: Patient must have a valid patient record and an active queue entry.

- Encounter record SHALL include: encounter ID, patient ID, doctor ID, start timestamp, encounter type (OPD, ANC, Emergency, etc.).

**[FR-CLN-02] SHALL** The system SHALL provide a structured SOAP note interface for clinical documentation.

- SOAP sections: Subjective (patient complaint), Objective (exam findings + vitals), Assessment (diagnosis), Plan (treatment, prescriptions, referrals).

- Each section SHALL support free-text entry with a minimum of 4000 characters.

**[FR-CLN-03] SHALL** The system SHALL support ICD-10 diagnosis coding.

- ICD-10 code lookup: Search by code or description (minimum prefix matching).

- Multiple diagnoses SHALL be supported per encounter (primary and secondary).

- ICD-10 database SHALL be bundled with the application and not require internet access.

**[FR-CLN-04] SHALL** The system SHALL record patient vital signs within the encounter.

- Vitals: temperature (°C), blood pressure (mmHg systolic/diastolic), pulse (bpm), respiratory rate, oxygen saturation (%), weight (kg), height (cm), BMI (computed).

- All vital measurements SHALL include a recording timestamp and the user ID of the recorder.

**[FR-CLN-05] SHALL** The system SHALL allow the doctor to generate prescriptions within the encounter.

- Prescription items: drug name (from formulary), dosage, frequency, duration, route, notes.

- Prescription SHALL be automatically visible to the Pharmacy module on save.

**[FR-CLN-06] SHALL** The system SHALL allow the doctor to generate laboratory test requests within the encounter.

- Test request SHALL be automatically visible to the Laboratory module on save.

**[FR-CLN-07] SHALL** The system SHALL support patient referral documentation.

- Referral fields: referred to (department or external facility), reason, urgency, notes.

**[FR-CLN-08] SHALL** The system SHALL make laboratory results available within the clinical encounter view when results are ready.

- Doctor SHALL receive in-app notification when a result is validated (FR-NOT-02).

**[FR-CLN-09] SHALL** The system SHALL make a finalised encounter immutable for all users, including the authoring doctor.

- An amendment or correction workflow is unresolved. No Admin unlock or direct post-finalisation edit is authorized until that workflow is approved.

## 4.4 Module M4 — Laboratory Management

**Responsible Microservice:** Laboratory Service

**Sprint:** Sprint 4

**[FR-LAB-01] SHALL** The system SHALL receive laboratory test requests from the Clinical module.

- Each request SHALL include: test type, requesting doctor, patient ID, encounter ID, urgency, clinical notes.

**[FR-LAB-02] SHALL** The system SHALL allow laboratory staff to acknowledge receipt of a specimen.

- Specimen receipt SHALL record: specimen type, collection date/time, collector ID, lab technician ID.

- Status progression: REQUESTED → SPECIMEN_RECEIVED → IN_PROGRESS → RESULT_PENDING_VALIDATION → VALIDATED → AVAILABLE.

**[FR-LAB-03] SHALL** The system SHALL allow laboratory staff to enter test results.

- Result types: numerical (with reference range), categorical, free text, file attachment (PDF, image).

- Reference ranges SHALL be configurable per test type.

- Out-of-range results SHALL be flagged visually (critical high/critical low).

**[FR-LAB-04] SHALL** The system SHALL require a validation step before results are released to the clinical team.

- Validation SHALL be performed by an authorised laboratory user (reviewer).

- Validation event SHALL be recorded with timestamp and user ID.

**[FR-LAB-05] SHALL** The system SHALL generate a printable laboratory result report.

- Report SHALL include: patient details, test name, result, reference range, interpreting notes, validating user, date/time.

**[FR-LAB-06] SHALL** The system SHALL support a configurable test catalogue.

- Catalogue entries: test code, name, specimen type, turnaround time, reference range (by sex/age), unit.

- Test catalogue management is an Admin function.

## 4.5 Module M5 — Pharmacy and Inventory Management

**Responsible Microservice:** Pharmacy Service

**Sprint:** Sprint 5

**[FR-PHA-01] SHALL** The system SHALL receive prescriptions from the Clinical module and display them to pharmacy staff.

- Prescription view SHALL include: patient name, ID, prescribing doctor, encounter date, all prescribed items.

**[FR-PHA-02] SHALL** The system SHALL allow pharmacy staff to dispense medications against a prescription.

- Partial dispensing SHALL be supported (when stock is insufficient for a full prescription).

- Dispense record SHALL include: dispensing staff ID, timestamp, quantity dispensed, batch number if applicable.

- Prescriptions SHALL be marked DISPENSED, PARTIALLY_DISPENSED, or PENDING.

**[FR-PHA-03] SHALL** The system SHALL maintain a drug inventory with current stock levels.

- Each stock movement (dispensing, receipt, adjustment) SHALL be recorded with reason, user, and timestamp.

- Inventory SHALL be updated in real time on each dispense.

**[FR-PHA-04] SHALL** The system SHALL generate low-stock alerts when any drug falls below a configurable minimum quantity.

- Alert SHALL be displayed in-app to Pharmacy and Admin roles.

- Alert threshold SHALL be configurable per drug.

**[FR-PHA-05] SHALL** The system SHALL prevent dispensing a drug that has zero stock.

- Error message SHALL identify the drug and current stock level.

- Alternative dispensing options (partial, substitution) SHALL be presented.

**[FR-PHA-06] SHALL** The system SHALL support a configurable drug catalogue (formulary).

- Formulary fields: drug name (generic), brand name, unit, category, dosage forms, controlled substance flag.

## 4.6 Module M6 — Billing and Payment Management

**Responsible Microservice:** Billing Service

**Sprint:** Sprint 5

**[FR-BIL-01] SHALL** The system SHALL generate an itemised invoice for each patient encounter.

- Invoice items: consultation fee, laboratory tests, drugs dispensed, procedures.

- Invoice total SHALL be computed and displayed in XAF.

- Invoice SHALL be linked to the encounter, patient, and responsible doctor.

**[FR-BIL-02] SHALL** The system SHALL support cash payment recording.

- Cashier records amount received, change computed automatically.

- Payment record includes: payment method, amount, cashier ID, timestamp.

**[FR-BIL-03] SHALL** The system SHALL integrate with MTN Mobile Money to initiate and confirm payments.

- Integration scope: payment initiation, status polling, webhook callback, duplicate prevention.

- Status: PENDING, CONFIRMED, FAILED, REVERSED.

- Full interface specification: Section 5.3.

**[FR-BIL-04] SHALL** The system SHOULD integrate with Orange Money (OD-06 — pending contract).

- If OD-06 is resolved positively, Orange Money integration SHALL follow the same contract pattern as MTN MoMo (Section 5.3).

**[FR-BIL-05] SHALL** The system SHALL generate a printable or digital payment receipt.

- Receipt content: receipt number, patient name, services rendered, amount, payment method, cashier, date/time.

**[FR-BIL-06] SHALL** The system SHALL prevent double-charging by enforcing a unique transaction reference per payment initiation.

- Idempotency key SHALL be stored and checked on every payment initiation request.

**[FR-BIL-07] SHALL** The system SHALL support daily financial reconciliation by the Admin or Cashier.

- Reconciliation report: total cash, total Mobile Money, total by payment type, discrepancies.

## 4.7 Module M7 — Maternity and Antenatal Care

**Responsible Microservice:** Maternity Service

**Sprint:** Sprint 6

**[FR-MAT-01] SHALL** The system SHALL create and maintain a pregnancy record for each registered pregnancy.

- Pregnancy record fields: LMP date (last menstrual period), EDD (expected delivery date, computed), gravida, parity, blood group, rhesus factor, previous obstetric history.

**[FR-MAT-02] SHALL** The system SHALL record antenatal visit details at each ANC appointment.

- ANC visit fields: visit number, date, gestational age (weeks), weight, blood pressure, fundal height (cm), foetal heart rate (bpm), presentation, foetal movements, oedema, urine protein, urine glucose, haemoglobin, clinical notes, next visit date.

**[FR-MAT-03] SHALL** The system SHALL generate a partograph for labour monitoring.

- Partograph data: cervical dilation, foetal descent, uterine contractions, maternal pulse, foetal heart rate, liquor, moulding, oxytocin, drugs, urine, time scale.

- Partograph SHALL be viewable as a printed chart.

**[FR-MAT-04] SHALL** The system SHALL record delivery outcomes.

- Delivery record: mode of delivery, date/time, birth weight, sex of baby, Apgar score (1 min, 5 min), complications, attending staff.

**[FR-MAT-05] SHALL** The system SHALL provide an ANC visit schedule according to WHO or locally approved protocol.

- Scheduled visit dates SHALL be computed from LMP and displayed to the nurse.

- Missed ANC visits SHALL trigger an SMS reminder (FR-NOT-03).

## 4.8 Module M8 — Reporting and Dashboards

**Responsible Microservice:** Reporting Service

**Sprint:** Sprint 6

**[FR-RPT-01] SHALL** The system SHALL provide a clinical summary dashboard accessible to doctors and admin.

- Metrics: consultations today/week/month, top diagnoses, lab turnaround average.

**[FR-RPT-02] SHALL** The system SHALL provide an operational dashboard accessible to admin.

- Metrics: patient registrations, appointments scheduled vs attended, queue wait times, no-show rate.

**[FR-RPT-03] SHALL** The system SHALL provide a financial dashboard accessible to admin and cashier.

- Metrics: daily/monthly revenue, revenue by payment method, outstanding invoices, collections by service type.

**[FR-RPT-04] SHALL** The system SHALL allow ad-hoc report generation with configurable date range filters.

- Reports exportable as PDF and CSV.

**[FR-RPT-05] SHALL** The system SHALL support scheduled report generation and delivery by email (if email service confirmed — SRS-CON-10).

## 4.9 Module M9 — Identity, Access Management, and Audit

**Responsible Microservice:** Identity Service

**Sprint:** Sprint 2

**[FR-IDN-01] SHALL** The system SHALL authenticate users with a username and password.

- Passwords SHALL meet minimum complexity: ≥8 characters, at least 1 uppercase, 1 digit, 1 special character.

- Authentication SHALL return a short-lived JWT access token and a longer-lived refresh token.

- Access token lifetime: 15 minutes [PROPOSED]. Refresh token lifetime: 8 hours [PROPOSED].

**[FR-IDN-02] SHALL** The system SHALL enforce role-based access control at the API Gateway level.

- Every API request SHALL include a valid JWT in the Authorization header.

- API Gateway SHALL validate the token and extract the role before forwarding to downstream services.

**[FR-IDN-03] SHALL** The system SHALL record an audit log entry for every significant system action.

- Audit fields: event ID, timestamp (UTC), user ID, role, action type, affected resource type, affected resource ID, source IP, outcome (SUCCESS/FAILURE).

- Audit log SHALL be append-only and not modifiable by any user including Admin.

- Audit log SHALL be retained for a minimum of 7 years.

**[FR-IDN-04] SHALL** The system SHALL require MFA for the Admin role.

- MFA method: TOTP (RFC 6238) or SMS OTP. Method TBD (OD-02 covers TOTP vs SMS).

**[FR-IDN-05] SHALL** The system SHALL NOT lock an individual user account because of failed login attempts. The API Gateway SHALL limit login and MFA verification to 10 requests per client IP per 15-minute window and return HTTP 429 when the limit is exceeded (Product Owner decision, 2026-12-05).

**[FR-IDN-06] SHALL** The system SHALL allow Admin to create, modify, deactivate, and assign roles to user accounts.

- Role assignment changes SHALL be recorded in the audit log.

## 4.10 Module M10 — Notifications

**Responsible Microservice:** Notification Service

**Sprint:** Sprint 6

**[FR-NOT-01] SHALL** The system SHALL send an SMS notification to the patient when an appointment is booked, modified, or cancelled.

- SMS content: patient name, appointment date/time, doctor name, clinic name.

- Requires patient phone number to be registered. If not registered, notification SHALL be skipped and logged.

**[FR-NOT-02] SHALL** The system SHALL send an in-app notification to the requesting doctor when a laboratory result is validated.

- In-app notification SHALL appear in real time (within 30 seconds of result validation).

**[FR-NOT-03] SHALL** The system SHALL send an SMS reminder to maternity patients for upcoming ANC visits.

- Reminder sent 24 hours before scheduled ANC date.

- Reminder sent for missed ANC visits within 48 hours of missed date.

**[FR-NOT-04] SHALL** The system SHALL allow Admin to configure notification templates in English and French.

- Template variables: {{patient_name}}, {{appointment_date}}, {{doctor_name}}, {{clinic_name}}, {{visit_date}}.

## 4.11 Module M10 (SYN) — Offline Operations and Synchronisation

**Responsible Microservice:** Synchronisation Service

**Sprint:** Sprint 6

**[FR-SYN-01] SHALL** The system SHALL continue to support all core clinical workflows when the Android tablet cannot reach the local server.

- Offline-capable workflows: patient registration (new), SOAP note entry, vital signs, prescription creation, lab request creation.

- Offline-NOT-capable: payment processing via Mobile Money, SMS dispatch, real-time queue updates to other devices.

**[FR-SYN-02] SHALL** The system SHALL assign provisional UUIDs to records created offline.

- Provisional UUID SHALL be replaced with the server-assigned UUID upon successful synchronisation.

- All cross-references on the device SHALL be updated atomically on UUID resolution.

**[FR-SYN-03] SHALL** The system SHALL automatically synchronise offline data when the tablet reconnects to the LAN.

- Sync lag: data created offline SHALL reach the server within 5 minutes of reconnection.

- Sync SHALL be transparent to the user unless a conflict is detected.

**[FR-SYN-04] SHALL** The system SHALL detect synchronisation conflicts when the same record has been modified on both the device and the server.

- Conflict resolution: conflicts SHALL be flagged and both local and server versions preserved without silent overwrite. Resolution policy, including precedence and authorized reviewers, remains open pending approval; no last-write-wins or manual-resolution policy is prescribed here.

- Conflicts SHALL be logged in the audit trail.

**[FR-SYN-05] SHALL** The system SHALL prevent duplicate record creation during synchronisation.

- Deduplication key: idempotency key included in every sync request.

- Server SHALL reject and log duplicate sync submissions.

# Section 5: External Interface Requirements

## 5.1 User Interface Requirements

**[SRS-INT-01] SHALL** The Android tablet application SHALL present a role-specific home screen upon login showing only the functions available to that role.

**[SRS-INT-02] SHALL** The UI SHALL support both English and French. The language SHALL be selectable per user session and persist across sessions for that user.

**[SRS-INT-03] SHALL** All input forms SHALL validate required fields before submission and display inline error messages in the active language.

**[SRS-INT-04] SHALL** The UI SHALL display a visible sync status indicator on Android tablets showing: SYNCED, SYNCING, OFFLINE, CONFLICT_PENDING.

**[SRS-INT-05] SHALL** All clinical data entry forms SHALL warn the user if they attempt to navigate away with unsaved changes.

**[SRS-INT-06] SHALL** The UI SHALL be operable with touch input on a 10-inch tablet. Minimum tap target size SHALL be 44×44 dp.

**[SRS-INT-07] SHALL** The desktop interface SHALL be accessible via a standard web browser. It SHALL not require a native installation.

**[SRS-INT-08] SHALL** All monetary values SHALL be displayed in XAF with thousands separator (e.g. 25,000 XAF).

**[SRS-INT-09] SHALL** Dates SHALL be displayed in DD/MM/YYYY format. Date-pickers SHALL default to this locale.

**[SRS-INT-10] SHALL** The system SHALL time out an idle authenticated session after 30 minutes and require re-authentication [PROPOSED — confirm with Product Owner].

*Screen layout and visual design are not specified in this SRS. This section defines requirements for the interface, not designs. UI/UX design is a subsequent deliverable.*

## 5.2 Software Interface Requirements — Internal API

Each microservice exposes a REST API consumed by the API Gateway and by other services where required. The following table documents the high-level interface contracts. Detailed endpoint specifications are defined in the OpenAPI contract (a subsequent SDD deliverable). Endpoint paths marked [PROPOSED] are technically reasonable recommendations requiring engineering team approval.

| **Interface ID** | **Provider** | **Consumer** | **Method** | **Path [PROPOSED]** | **Purpose** |
| --- | --- | --- | --- | --- | --- |
| INT-PAT-01 | Patient Svc | API Gateway | POST | /api/patients | Register new patient |
| INT-PAT-02 | Patient Svc | API Gateway | GET | /api/patients/{id} | Get patient by ID |
| INT-PAT-03 | Patient Svc | API Gateway | GET | /api/patients?q={search} | Search patients |
| INT-PAT-04 | Patient Svc | API Gateway | PUT | /api/patients/{id} | Update patient |
| INT-APT-01 | Appointment Svc | API Gateway | POST | /api/appointments | Book appointment |
| INT-APT-02 | Appointment Svc | API Gateway | GET | /api/appointments?date={d}&doctorId={id} | Get daily schedule |
| INT-APT-03 | Appointment Svc | API Gateway | PUT | /api/appointments/{id}/checkin | Check in patient |
| INT-APT-04 | Appointment Svc | API Gateway | GET | /api/queue?doctorId={id} | Get doctor queue |
| INT-CLN-01 | Clinical Svc | API Gateway | POST | /api/encounters | Create encounter |
| INT-CLN-02 | Clinical Svc | API Gateway | PUT | /api/encounters/{id}/soap | Save SOAP note |
| INT-CLN-03 | Clinical Svc | API Gateway | POST | /api/encounters/{id}/prescriptions | Create prescription |
| INT-CLN-04 | Clinical Svc | API Gateway | POST | /api/encounters/{id}/lab-requests | Create lab request |
| INT-LAB-01 | Lab Svc | API Gateway | GET | /api/lab-requests?status=REQUESTED | Get pending requests |
| INT-LAB-02 | Lab Svc | API Gateway | PUT | /api/lab-requests/{id}/receive | Mark specimen received |
| INT-LAB-03 | Lab Svc | API Gateway | PUT | /api/lab-requests/{id}/results | Enter results |
| INT-LAB-04 | Lab Svc | API Gateway | PUT | /api/lab-requests/{id}/validate | Validate result |
| INT-PHA-01 | Pharmacy Svc | API Gateway | GET | /api/prescriptions?status=PENDING | Get pending prescriptions |
| INT-PHA-02 | Pharmacy Svc | API Gateway | POST | /api/prescriptions/{id}/dispense | Dispense prescription |
| INT-PHA-03 | Pharmacy Svc | API Gateway | GET | /api/inventory | Get inventory |
| INT-BIL-01 | Billing Svc | API Gateway | POST | /api/invoices | Create invoice |
| INT-BIL-02 | Billing Svc | API Gateway | POST | /api/payments | Process payment |
| INT-BIL-03 | Billing Svc | API Gateway | POST | /api/payments/{id}/mtn-callback | MTN MoMo webhook |
| INT-IDN-01 | Identity Svc | API Gateway | POST | /api/auth/login | User login |
| INT-IDN-02 | Identity Svc | API Gateway | POST | /api/auth/refresh | Refresh JWT |
| INT-IDN-03 | Identity Svc | API Gateway | POST | /api/auth/logout | Logout / revoke token |
| INT-NOT-01 | Notification Svc | Internal (event) | EVENT | notification.requested | Publish notification request |
| INT-SYN-01 | Sync Svc | Android tablet | POST | /api/sync/push | Push offline queue |
| INT-SYN-02 | Sync Svc | Android tablet | GET | /api/sync/pull?since={ts} | Pull server changes |

**[SRS-INT-11] SHALL** All API responses SHALL include a standard envelope

- Success: { "status": "success", "data": {...}, "meta": { "requestId": "uuid", "timestamp": "ISO8601" } }

- Error: { "status": "error", "error": { "code": "ERR_CODE", "message": "...", "fields": [...], "requestId": "uuid", "timestamp": "ISO8601" } }

**[SRS-INT-12] SHALL** All service-to-service calls internal to the LAN SHALL use HTTPS with mutual TLS [PROPOSED — confirm with architect].

**[SRS-INT-13] SHALL** API versioning SHALL be maintained via a URL prefix (/api/v1/...). Breaking changes SHALL increment the version.

## 5.3 External Payment Interface Requirements

### 5.3.1 MTN Mobile Money Integration

*IMPORTANT: MTN MoMo API endpoint URLs, authentication schemes, payload field names, and callback signatures documented in this section are PROPOSED based on MTN MoMo API v1 public documentation. They SHALL be verified against the actual sandbox/production API documentation before development begins. OD-06 must be resolved to obtain production credentials.*

**[SRS-INT-14] SHALL** The Billing Service SHALL initiate an MTN MoMo payment by calling the MTN Collections API with a unique transaction reference.

- Authentication: OAuth 2.0 bearer token from MTN API key/secret pair. Credentials stored in environment variables, never in code.

- Request must include: amount (XAF), currency (XAF), customer MSISDN (phone number), external reference (idempotency key), payer message, payee note.

- API version: Collections API v1 [PROPOSED — verify with MTN].

**[SRS-INT-15] SHALL** The Billing Service SHALL poll the MTN transaction status endpoint until the status transitions to SUCCESSFUL or FAILED, or a configurable timeout is reached.

- Polling interval: 5 seconds [PROPOSED].

- Timeout: 10 minutes [PROPOSED — align with MTN session expiry].

- On timeout: payment status SHALL be set to TIMED_OUT and flagged for manual reconciliation.

**[SRS-INT-16] SHALL** The system SHALL accept MTN MoMo webhook callbacks and process payment confirmation events.

- Webhook endpoint SHALL be accessible only from MTN IP ranges [PROPOSED — confirm with MTN documentation].

- Callback SHALL be validated using the callback signature mechanism provided by MTN [TBD — verify mechanism in MTN docs].

- Duplicate callback prevention: system SHALL record each processed transaction reference and idempotently ignore re-delivered callbacks.

**[SRS-INT-17] SHALL** The system SHALL maintain a full audit record of every MTN MoMo transaction attempt.

- Audit fields: internal transaction ID, MTN external reference, request timestamp, status transitions, response codes, callback receipt timestamp, final status.

### 5.3.2 Orange Money Integration (OD-06 — Pending)

*Orange Money integration is conditional on OD-06. If OD-06 is resolved positively, the following requirements SHALL apply. If OD-06 resolves negatively, these requirements are deferred to a future version.*

**[SRS-INT-18] SHALL** [CONDITIONAL ON OD-06] The Billing Service SHALL integrate with Orange Money using the Orange Money Merchant API.

- Integration scope: same as MTN MoMo — payment initiation, status polling, webhook callback, duplicate prevention.

- Authentication: API key-based or OAuth 2.0 [TBD — verify with Orange Money documentation].

- Orange Money and MTN MoMo SHALL NOT be assumed to have identical APIs. Interface specifications SHALL be verified independently.

## 5.4 Other External Interfaces

### 5.4.1 SMS Gateway

**[SRS-INT-19] SHALL** The Notification Service SHALL send SMS messages via a third-party SMS gateway (OD-05 — provider TBD).

- Interface: REST API with API key authentication [PROPOSED — confirm with selected provider].

- Message payload: recipient MSISDN, message body (max 160 characters per SMS), sender ID.

- Delivery receipt: Notification Service SHALL request delivery status callbacks from the gateway.

- Failure handling: failed SMS deliveries SHALL be retried up to 3 times with exponential back-off, then logged as UNDELIVERED.

- Sensitive data: SMS content SHALL NOT include patient diagnoses, prescription details, or financial information.

### 5.4.2 Email Service (Conditional)

**[SRS-INT-20] SHOULD** [CONDITIONAL ON SRS-CON-10] If email notification is confirmed in scope, the Notification Service SHALL integrate with an SMTP or transactional email provider.

- TBD pending SRS-CON-10 confirmation.

# Section 6: Internal System Interfaces and Microservice Communication

## 6.1 Communication Principles

**[SRS-INT-21] SHALL** Synchronous REST over HTTPS SHALL be used for user-initiated request/response interactions where an immediate response is required (e.g. patient registration, encounter creation, payment initiation).

**[SRS-INT-22] SHALL** Asynchronous event-driven messaging SHALL be used for cross-service notifications where the initiating service does not need to wait for the consuming service (e.g. prescription created → pharmacy, lab result validated → notification).

**[SRS-INT-23] SHALL** Services SHALL NOT access the data stores of other services directly. All cross-service data access SHALL be through published APIs or events.

**[SRS-INT-24] SHALL** Each inter-service call SHALL include a Correlation-ID header that is propagated through the entire request chain for distributed tracing.

## 6.2 Service Interaction Matrix

| **Source Service** | **Destination Service** | **Interaction** | **Pattern** | **Trigger** |
| --- | --- | --- | --- | --- |
| API Gateway | All Services | Route authenticated requests | Sync REST | Every client request |
| API Gateway | Identity Service | Token validation | Sync REST | Every authenticated request |
| Clinical Service | Lab Service | Lab request created | Async Event | Doctor orders test |
| Clinical Service | Pharmacy Service | Prescription created | Async Event | Doctor creates prescription |
| Clinical Service | Notification Service | Lab result available | Async Event | Lab result validated |
| Lab Service | Notification Service | Result validated | Async Event | Lab validates result |
| Billing Service | MTN MoMo API | Payment initiation | Sync REST (External) | Cashier initiates payment |
| Billing Service | Notification Service | Invoice created | Async Event | Invoice generated |
| Appointment Service | Notification Service | Appointment booked/cancelled | Async Event | Booking action |
| Maternity Service | Notification Service | ANC reminder due | Async Event | Scheduled job |
| Sync Service | All Services | Data reconciliation | Sync REST (batch) | Tablet reconnects |
| Patient Service | Identity Service | User-patient link (admin) | Sync REST | Admin creates user |

## 6.3 Event-Driven Communication Requirements

**[SRS-INT-25] SHALL** Each domain event SHALL have a unique event type identifier and a versioned schema (e.g. prescription.created.v1).

**[SRS-INT-26] SHALL** Event payloads SHALL contain only the data required by consumers. Sensitive PHI SHALL be minimised in event payloads.

**[SRS-INT-27] SHALL** The event bus SHALL provide at-least-once delivery guarantees.

**[SRS-INT-28] SHALL** Every event consumer SHALL be idempotent — processing the same event twice SHALL produce the same result as processing it once.

**[SRS-INT-29] SHALL** Events that fail processing after a configurable retry limit SHALL be routed to a dead-letter store for manual inspection. Alert SHALL be sent to Admin.

*Event bus implementation (e.g. in-process event emitter, Redis pub/sub, Kafka, RabbitMQ) is an architectural decision for the SDD. This SRS defines the behavioural requirements only.*

# Section 7: Offline Operations and Synchronisation Requirements

## 7.1 Offline-Capable Workflows

| **Workflow** | **Offline Support** | **Notes** |
| --- | --- | --- |
| Patient registration | Full | Provisional UUID assigned; synced on reconnect |
| Patient search | Partial | Can search local cache; cache may be stale |
| SOAP note entry | Full | Stored locally; synced on reconnect |
| Vital signs recording | Full | Stored locally; synced on reconnect |
| Prescription creation | Full | Stored locally; pharmacy notified on sync |
| Lab request creation | Full | Stored locally; lab notified on sync |
| Lab result entry | Full | Stored locally; clinical notified on sync |
| Queue management | Read-only cache | Real-time queue requires connectivity |
| Mobile Money payment | NOT SUPPORTED | Requires internet to MTN/Orange API |
| Cash payment recording | Conditional; not approved | SRS-INT-32 prohibits local payment-transaction storage until the offline-cash decision is approved. |
| SMS dispatch | NOT SUPPORTED | Requires internet to SMS gateway |
| Report generation | NOT SUPPORTED | Requires full data on server |
| User authentication | Limited | Re-authentication requires server; session token extends locally for 8 hours |

## 7.2 Local Data Storage Requirements

**[SRS-INT-30] SHALL** The Android application SHALL maintain a local encrypted SQLite database for offline data capture.

**[SRS-INT-31] SHALL** The local database SHALL cache a configurable set of reference data: patient demographics (recently accessed), appointment schedules, drug catalogue, ICD-10 codes.

**[SRS-INT-32] SHALL** The following data SHALL NOT be stored locally on Android tablets: audit logs (server-only), payment transactions (server-only), user password hashes.

**[SRS-INT-33] SHALL** Local database encryption key SHALL be derived from device credentials and SHALL not be stored in plain text.

## 7.3 Synchronisation Protocol Requirements

**[SRS-INT-34] SHALL** The sync client SHALL maintain an outbound queue of offline operations ordered by creation timestamp.

**[SRS-INT-35] SHALL** Each offline operation record SHALL include: operation type, payload, provisional UUID(s), creation timestamp, idempotency key, retry count.

**[SRS-INT-36] SHALL** On reconnection, the sync client SHALL POST the outbound queue to the Sync Service in a single batch request.

**[SRS-INT-37] SHALL** The server SHALL process each operation idempotently and return a result map: { provisionalUUID → { serverUUID, status: ACCEPTED|CONFLICT|REJECTED } }.

**[SRS-INT-38] SHALL** The sync client SHALL then perform a pull request to retrieve server-side changes since its last confirmed sync timestamp.

**[SRS-INT-39] SHALL** Sync progress SHALL be displayed to the user during active synchronisation. Errors SHALL be presented with actionable guidance.

## 7.4 Conflict Resolution

**[SRS-INT-40] SHALL** Conflicts involving appointment status or queue position SHALL be flagged, and both local and server versions SHALL be preserved without silent overwrite. The conflict-resolution policy and precedence remain open pending authorized approval.

**[SRS-INT-41] SHALL** Conflicts involving clinical narrative fields, including SOAP notes and diagnoses, SHALL be flagged, and both local and server versions SHALL be preserved without silent overwrite. The resolution workflow and authorized reviewer remain open pending clinical approval.

**[SRS-INT-42] SHALL** Every conflict event SHALL be recorded in the audit log with both the local and server versions preserved.

# Section 8: Data Requirements and Data Dictionary

This is a logical data dictionary. It documents field-level specifications for the major business entities. Physical database schema, table names, indexes, and storage engine decisions are deferred to the SDD. All fields marked Sensitive=Yes contain PII or PHI and are subject to access control and encryption requirements in Section 10.

## 8.1 Patient Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| patientId | UUID | 36 | Yes | Generated | UUID v4 format | Yes | Yes | System | Patient Svc |
| clinicId | String | 20 | Yes | Generated | CC-YYYY-NNNNNN + check digit | Yes | No | System | Patient Svc |
| firstName | String | 100 | Yes | — | Non-empty; letters, spaces, hyphens | No | Yes | User input | Patient Svc |
| lastName | String | 100 | Yes | — | Non-empty | No | Yes | User input | Patient Svc |
| dateOfBirth | Date | — | Yes | — | Not future; not >150 years ago | No | Yes | User input | Patient Svc |
| sex | Enum | — | Yes | — | MALE, FEMALE, OTHER | No | Yes | User input | Patient Svc |
| phoneNumber | String | 15 | Yes | — | Cameroon format: 6XXXXXXXX or 2XXXXXXXX | No | Yes | User input | Patient Svc |
| alternatePhone | String | 15 | No | NULL | As above if provided | No | Yes | User input | Patient Svc |
| address | String | 500 | No | NULL | Free text | No | Yes | User input | Patient Svc |
| nextOfKinName | String | 200 | Yes | — | Non-empty | No | Yes | User input | Patient Svc |
| nextOfKinPhone | String | 15 | Yes | — | Cameroon format | No | Yes | User input | Patient Svc |
| photoUrl | String | 500 | No | NULL | Valid internal storage URL | No | Yes | System | Patient Svc |
| bloodGroup | Enum | — | No | NULL | A+, A−, B+, B−, AB+, AB−, O+, O−, UNKNOWN | No | Yes | User input | Patient Svc |
| status | Enum | — | Yes | ACTIVE | ACTIVE, INACTIVE, DECEASED | No | No | System | Patient Svc |
| registeredBy | UUID | 36 | Yes | — | FK → User.userId | No | No | System | Patient Svc |
| registeredAt | DateTime | — | Yes | Now (UTC) | ISO 8601 | No | No | System | Patient Svc |
| updatedAt | DateTime | — | Yes | Now (UTC) | ISO 8601 | No | No | System | Patient Svc |

## 8.2 User Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| userId | UUID | 36 | Yes | Generated | UUID v4 | Yes | No | System | Identity Svc |
| username | String | 50 | Yes | — | Lowercase alphanumeric + underscore; min 4 chars | Yes | No | User input | Identity Svc |
| passwordHash | String | 255 | Yes | — | bcrypt hash; plain text never stored | No | Yes | System | Identity Svc |
| role | Enum | — | Yes | — | DOCTOR, NURSE, LABORATORY, PHARMACY, CASHIER, ADMIN | No | No | Admin input | Identity Svc |
| fullName | String | 200 | Yes | — | Non-empty | No | Yes | Admin input | Identity Svc |
| email | String | 255 | No | NULL | Valid email format if provided | No | Yes | Admin input | Identity Svc |
| isActive | Boolean | — | Yes | true | — | No | No | System | Identity Svc |
| mfaEnabled | Boolean | — | Yes | false (true for ADMIN) | — | No | No | System | Identity Svc |
| mfaSecret | String | 100 | No | NULL | Encrypted TOTP secret; never exposed in API | No | Yes | System | Identity Svc |
| failedLoginCount | Integer | — | Yes | 0 | Legacy state; not incremented; cleared by Identity migration 010 | No | No | System | Identity Svc |
| lockedAt | DateTime | — | No | NULL | Legacy state; cleared by Identity migration 010; account lockout is not used | No | No | System | Identity Svc |
| lastLoginAt | DateTime | — | No | NULL | ISO 8601 | No | No | System | Identity Svc |
| createdAt | DateTime | — | Yes | Now | ISO 8601 | No | No | System | Identity Svc |

## 8.3 Appointment Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| appointmentId | UUID | 36 | Yes | Generated | UUID v4 | Yes | No | System | Appointment Svc |
| patientId | UUID | 36 | Yes | — | FK reference to Patient | No | No | System | Appointment Svc |
| doctorId | UUID | 36 | Yes | — | FK reference to User (Doctor role) | No | No | User input | Appointment Svc |
| appointmentDate | Date | — | Yes | — | Not in the past | No | No | User input | Appointment Svc |
| timeSlot | Time | — | Yes | — | HH:MM; within configured working hours | No | No | User input | Appointment Svc |
| appointmentType | String | 100 | Yes | — | From configured type catalogue | No | No | User input | Appointment Svc |
| reason | String | 500 | No | NULL | Free text | No | Yes | User input | Appointment Svc |
| status | Enum | — | Yes | SCHEDULED | SCHEDULED, CHECKED_IN, IN_PROGRESS, COMPLETED, CANCELLED, NO_SHOW | No | No | System | Appointment Svc |
| isWalkIn | Boolean | — | Yes | false | — | No | No | System | Appointment Svc |
| cancellationReason | String | 500 | No | NULL | Required if status=CANCELLED | No | No | User input | Appointment Svc |
| bookedBy | UUID | 36 | Yes | — | FK → User | No | No | System | Appointment Svc |
| createdAt | DateTime | — | Yes | Now | ISO 8601 | No | No | System | Appointment Svc |

## 8.4 Encounter Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| encounterId | UUID | 36 | Yes | Generated | UUID v4 | Yes | No | System | Clinical Svc |
| patientId | UUID | 36 | Yes | — | FK → Patient | No | No | System | Clinical Svc |
| doctorId | UUID | 36 | Yes | — | FK → User (Doctor) | No | No | System | Clinical Svc |
| appointmentId | UUID | 36 | No | NULL | FK → Appointment if appointment-based | No | No | System | Clinical Svc |
| encounterType | Enum | — | Yes | OPD | OPD, ANC, EMERGENCY, FOLLOW_UP, PROCEDURE | No | No | User input | Clinical Svc |
| startedAt | DateTime | — | Yes | Now | ISO 8601 | No | No | System | Clinical Svc |
| finalizedAt | DateTime | — | No | NULL | Set on finalise action | No | No | System | Clinical Svc |
| status | Enum | — | Yes | OPEN | OPEN, FINALIZED | No | No | System | Clinical Svc |
| soapSubjective | Text | 4000 | No | NULL | Free text | No | Yes | User input | Clinical Svc |
| soapObjective | Text | 4000 | No | NULL | Free text | No | Yes | User input | Clinical Svc |
| soapAssessment | Text | 4000 | No | NULL | Free text; must include at least one ICD-10 code on finalise | No | Yes | User input | Clinical Svc |
| soapPlan | Text | 4000 | No | NULL | Free text | No | Yes | User input | Clinical Svc |
| finalizedBy | UUID | 36 | No | NULL | FK → User | No | No | System | Clinical Svc |

## 8.5 Prescription Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| prescriptionId | UUID | 36 | Yes | Generated | UUID v4 | Yes | No | System | Clinical Svc |
| encounterId | UUID | 36 | Yes | — | FK → Encounter | No | No | System | Clinical Svc |
| patientId | UUID | 36 | Yes | — | FK → Patient | No | No | System | Clinical Svc |
| prescribedBy | UUID | 36 | Yes | — | FK → User (Doctor) | No | No | System | Clinical Svc |
| prescribedAt | DateTime | — | Yes | Now | ISO 8601 | No | No | System | Clinical Svc |
| items | JSON Array | — | Yes | — | Each: { drugId, drugName, dosage, frequency, duration, route, notes } | No | Yes | User input | Clinical Svc |
| status | Enum | — | Yes | PENDING | PENDING, DISPENSED, PARTIALLY_DISPENSED, CANCELLED | No | No | System | Pharmacy Svc |

## 8.6 Laboratory Request Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| labRequestId | UUID | 36 | Yes | Generated | UUID v4 | Yes | No | System | Lab Svc |
| encounterId | UUID | 36 | Yes | — | FK → Encounter | No | No | System | Lab Svc |
| patientId | UUID | 36 | Yes | — | FK → Patient | No | No | System | Lab Svc |
| requestedBy | UUID | 36 | Yes | — | FK → User (Doctor) | No | No | System | Lab Svc |
| testId | UUID | 36 | Yes | — | FK → TestCatalogue | No | No | User input | Lab Svc |
| urgency | Enum | — | Yes | ROUTINE | ROUTINE, URGENT, STAT | No | No | User input | Lab Svc |
| clinicalNotes | String | 1000 | No | NULL | Free text | No | Yes | User input | Lab Svc |
| status | Enum | — | Yes | REQUESTED | REQUESTED, SPECIMEN_RECEIVED, IN_PROGRESS, RESULT_PENDING_VALIDATION, VALIDATED, AVAILABLE, CANCELLED | No | No | System | Lab Svc |
| specimenReceivedAt | DateTime | — | No | NULL | Set on receipt | No | No | System | Lab Svc |
| resultValue | Text | 2000 | No | NULL | Numerical, text, or JSON for multi-component tests | No | Yes | User input | Lab Svc |
| resultFileUrl | String | 500 | No | NULL | Internal URL to result PDF or image | No | Yes | System | Lab Svc |
| validatedBy | UUID | 36 | No | NULL | FK → User (Lab) | No | No | System | Lab Svc |
| validatedAt | DateTime | — | No | NULL | ISO 8601 | No | No | System | Lab Svc |

## 8.7 Invoice Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| invoiceId | UUID | 36 | Yes | Generated | UUID v4 | Yes | No | System | Billing Svc |
| patientId | UUID | 36 | Yes | — | FK → Patient | No | No | System | Billing Svc |
| encounterId | UUID | 36 | Yes | — | FK → Encounter | No | No | System | Billing Svc |
| items | JSON Array | — | Yes | — | Each: { description, category, quantity, unitPrice (XAF), totalPrice (XAF) } | No | No | System | Billing Svc |
| subtotal | Decimal | 12,2 | Yes | Computed | Sum of items | No | No | System | Billing Svc |
| discount | Decimal | 12,2 | No | 0.00 | ≥0 | No | No | User input | Billing Svc |
| total | Decimal | 12,2 | Yes | Computed | subtotal − discount | No | No | System | Billing Svc |
| status | Enum | — | Yes | UNPAID | UNPAID, PARTIAL, PAID, CANCELLED, WAIVED | No | No | System | Billing Svc |
| createdBy | UUID | 36 | Yes | — | FK → User (Cashier) | No | No | System | Billing Svc |
| createdAt | DateTime | — | Yes | Now | ISO 8601 | No | No | System | Billing Svc |

## 8.8 Payment Transaction Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| transactionId | UUID | 36 | Yes | Generated | UUID v4 | Yes | No | System | Billing Svc |
| invoiceId | UUID | 36 | Yes | — | FK → Invoice | No | No | System | Billing Svc |
| paymentMethod | Enum | — | Yes | — | CASH, MTN_MOMO, ORANGE_MONEY, WAIVER | No | No | User input | Billing Svc |
| amount | Decimal | 12,2 | Yes | — | >0, in XAF | No | No | User input | Billing Svc |
| externalRef | String | 100 | No | NULL | MTN/Orange transaction reference | No | No | External | Billing Svc |
| idempotencyKey | UUID | 36 | Yes | Generated | UUID v4; unique per initiation | Yes | No | System | Billing Svc |
| status | Enum | — | Yes | PENDING | PENDING, CONFIRMED, FAILED, TIMED_OUT, REVERSED | No | No | System | Billing Svc |
| initiatedAt | DateTime | — | Yes | Now | ISO 8601 | No | No | System | Billing Svc |
| confirmedAt | DateTime | — | No | NULL | Set on confirmation | No | No | System | Billing Svc |
| processedBy | UUID | 36 | Yes | — | FK → User (Cashier) | No | No | System | Billing Svc |
| callbackPayload | JSON | — | No | NULL | Raw webhook callback — stored encrypted | No | Yes | External | Billing Svc |

## 8.9 Pregnancy Record Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pregnancyId | UUID | 36 | Yes | Generated | UUID v4 | Yes | No | System | Maternity Svc |
| patientId | UUID | 36 | Yes | — | FK → Patient (must be female) | No | Yes | System | Maternity Svc |
| lmpDate | Date | — | Yes | — | Not future | No | Yes | User input | Maternity Svc |
| edd | Date | — | Yes | Computed | LMP + 280 days | No | Yes | System | Maternity Svc |
| gravida | Integer | — | Yes | — | ≥1 | No | Yes | User input | Maternity Svc |
| parity | Integer | — | Yes | — | ≥0 | No | Yes | User input | Maternity Svc |
| bloodGroup | Enum | — | No | NULL | As per Patient entity | No | Yes | User input | Maternity Svc |
| rhesus | Enum | — | No | NULL | POSITIVE, NEGATIVE, UNKNOWN | No | Yes | User input | Maternity Svc |
| status | Enum | — | Yes | ACTIVE | ACTIVE, DELIVERED, TERMINATED, LOST_TO_FOLLOW_UP | No | Yes | System | Maternity Svc |
| createdBy | UUID | 36 | Yes | — | FK → User | No | No | System | Maternity Svc |
| createdAt | DateTime | — | Yes | Now | ISO 8601 | No | No | System | Maternity Svc |

## 8.10 Audit Log Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| auditId | UUID | 36 | Yes | Generated | UUID v4 | Yes | No | System | Identity Svc |
| timestamp | DateTime | — | Yes | Now (UTC) | ISO 8601; server clock | No | No | System | Identity Svc |
| userId | UUID | 36 | Yes | — | FK → User; SYSTEM for automated actions | No | No | System | Identity Svc |
| role | Enum | — | Yes | — | User role at time of action | No | No | System | Identity Svc |
| action | String | 100 | Yes | — | Enumerated action type (see Section 14) | No | No | System | Identity Svc |
| resourceType | String | 50 | Yes | — | e.g. PATIENT, ENCOUNTER, INVOICE | No | No | System | Identity Svc |
| resourceId | UUID | 36 | No | NULL | Affected record ID | No | No | System | Identity Svc |
| sourceIp | String | 45 | Yes | — | IPv4 or IPv6 | No | No | System | Identity Svc |
| outcome | Enum | — | Yes | — | SUCCESS, FAILURE, DENIED | No | No | System | Identity Svc |
| details | JSON | — | No | NULL | Safe diagnostic details; NO PHI, NO credentials | No | No | System | Identity Svc |
| correlationId | UUID | 36 | No | NULL | Request correlation ID | No | No | System | Identity Svc |

## 8.11 Synchronisation Record Entity

| **Field** | **Type** | **Len/Prec** | **Mand** | **Default** | **Validation** | **Unique** | **Sensitive** | **Source** | **Owning Service** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| syncId | UUID | 36 | Yes | Generated | UUID v4 | Yes | No | System | Sync Svc |
| deviceId | UUID | 36 | Yes | — | Registered device ID | No | No | System | Sync Svc |
| userId | UUID | 36 | Yes | — | Initiating user | No | No | System | Sync Svc |
| syncStartedAt | DateTime | — | Yes | Now | ISO 8601 | No | No | System | Sync Svc |
| syncCompletedAt | DateTime | — | No | NULL | ISO 8601 | No | No | System | Sync Svc |
| operationsSubmitted | Integer | — | Yes | 0 | ≥0 | No | No | System | Sync Svc |
| operationsAccepted | Integer | — | No | 0 | ≥0 | No | No | System | Sync Svc |
| operationsConflicted | Integer | — | No | 0 | ≥0 | No | No | System | Sync Svc |
| operationsRejected | Integer | — | No | 0 | ≥0 | No | No | System | Sync Svc |
| status | Enum | — | Yes | IN_PROGRESS | IN_PROGRESS, COMPLETED, PARTIAL, FAILED | No | No | System | Sync Svc |

# Section 9: Non-Functional Requirements

Non-functional requirements in this section are either preserved from CC-FRS-v1.0 (NFR-* IDs) or are expansions and additions introduced by this SRS (SRS-* IDs). Where measurable targets are not yet confirmed, they are marked [TBD] with a proposed candidate value.

## 9.1 Performance

**[NFR-PERF-01] SHALL** The system SHALL return API responses for standard clinical queries within 2 seconds under normal load (≤ 20 concurrent users).

**[NFR-PERF-02] SHALL** Patient search SHALL return results within 2 seconds for a database of 50,000 patient records.

**[NFR-PERF-03] SHALL** Invoice generation SHALL complete within 3 seconds.

**[SRS-PERF-01] SHALL** The Android application SHALL load the home screen within 3 seconds on first launch after authentication.

**[SRS-PERF-02] SHALL** Offline data synchronisation of a 100-operation batch SHALL complete within 60 seconds on a 10 Mbps LAN.

## 9.2 Availability and Reliability

**[NFR-REL-01] SHALL** The local server SHALL target 99.5% availability during clinic operating hours (07:00–21:00 Monday–Saturday). [PROPOSED target — confirm with Product Owner]

**[SRS-REL-01] SHALL** Planned maintenance SHALL be scheduled outside clinic operating hours.

**[SRS-REL-02] SHALL** The system SHALL recover from an unexpected server restart and resume normal operations within 5 minutes.

**[SRS-REL-03] SHALL** Data written to the server SHALL be durable — a committed transaction SHALL survive a server restart.

## 9.3 Scalability

**[SRS-SCL-01] SHALL** The system SHALL support a minimum of 50 concurrent users on the local LAN without performance degradation below NFR-PERF-01 targets.

**[SRS-SCL-02] SHALL** The database SHALL support a minimum of 500,000 patient records before requiring architectural changes.

## 9.4 Usability

**[SRS-USE-01] SHALL** Core clinical workflows (register patient, start consultation, record SOAP note, finalise encounter) SHALL be achievable by a trained nurse or doctor in under 5 minutes per patient.

**[SRS-USE-02] SHALL** All error messages SHALL be written in plain language in both English and French.

**[SRS-USE-03] SHALL** The system SHALL not require reading a manual to complete routine tasks; contextual help SHALL be available for complex screens.

## 9.5 Maintainability

**[SRS-MNT-01] SHALL** The system SHALL be designed with clearly separated microservice boundaries to allow individual service updates without full system redeployment.

**[SRS-MNT-02] SHALL** All configuration values (thresholds, timeouts, payment API keys) SHALL be stored in environment configuration files and not hard-coded.

**[SRS-MNT-03] SHALL** The system SHALL emit structured application logs (JSON format) for all significant events to support operational monitoring.

## 9.6 Localization

**[SRS-LOC-01] SHALL** All user-visible text, labels, error messages, and notification templates SHALL be maintained in separate language resource files for English (en) and French (fr).

**[SRS-LOC-02] SHALL** Date and time formats SHALL follow the locale preference: DD/MM/YYYY for display; ISO 8601 for API transport.

**[SRS-LOC-03] SHALL** Currency amounts SHALL be formatted as integer XAF with thousands separator.

## 9.7 Backup and Recovery

**[SRS-BAK-01] SHALL** The local server database SHALL be backed up automatically at a minimum of once every 24 hours.

**[SRS-BAK-02] SHALL** Backups SHALL be stored on a separate storage volume or device from the primary database.

**[SRS-BAK-03] SHALL** The system SHALL be recoverable to the most recent daily backup within 2 hours. Recovery time objective (RTO) = 2 hours [PROPOSED — confirm with Product Owner].

**[SRS-BAK-04] SHALL** Recovery point objective (RPO) = 24 hours [PROPOSED — data loss limited to at most one day of transactions].

# Section 10: Security and Privacy Requirements

## 10.1 Authentication

**[NFR-SEC-01] SHALL** All user sessions SHALL be authenticated with JWT. Tokens SHALL be signed using a strong algorithm (RS256 or HS256 with ≥256-bit secret).

**[SRS-SEC-01] SHALL** Access tokens SHALL expire after 15 minutes. Refresh tokens SHALL expire after 8 hours or on logout, whichever comes first. [PROPOSED]

**[SRS-SEC-02] SHALL** Tokens SHALL be stored securely on Android devices (Android Keystore or equivalent secure storage). Tokens SHALL NOT be stored in localStorage or plaintext files.

## 10.2 Authorisation

**[NFR-SEC-02] SHALL** Every API endpoint SHALL enforce role-based authorisation. Requests from authenticated users who lack permission for the action SHALL receive HTTP 403 Forbidden.

**[SRS-SEC-03] SHALL** Authorisation SHALL be enforced at the API Gateway layer AND at each microservice. Downstream services SHALL not trust role information from client requests directly — they SHALL validate the JWT.

**[SRS-SEC-04] SHALL** Patient records SHALL only be accessible by users with a clinical role (Doctor, Nurse) or Admin. Cross-patient data access SHALL be prevented — a Doctor can only access the clinical view of patients who are on their queue or whose encounter they own. [PROPOSED — confirm scope with Product Owner]

## 10.3 Encryption

**[SRS-SEC-05] SHALL** All client-to-server communications SHALL use HTTPS (TLS 1.2 or higher). Self-signed certificates are acceptable on the LAN [PROPOSED — a trusted internal CA is recommended].

**[SRS-SEC-06] SHALL** Database fields containing PHI (see sensitivity annotations in Section 8) SHALL be encrypted at rest using AES-256 or equivalent. [PROPOSED — confirm with architect]

**[SRS-SEC-07] SHALL** Local Android database SHALL be encrypted using SQLCipher or equivalent. Encryption key SHALL be derived from device credentials.

## 10.4 Password Management

**[SRS-SEC-08] SHALL** User passwords SHALL be hashed using bcrypt with a minimum cost factor of 12. Plaintext passwords SHALL never be stored or logged.

**[SRS-SEC-09] SHALL** Forgotten password reset SHALL require Admin intervention and generate a one-time temporary password. The user SHALL be forced to change it on first login.

## 10.5 Audit and Non-Repudiation

**[NFR-SEC-03] SHALL** All clinical record writes, payment transactions, user management actions, and authentication events SHALL be recorded in the audit log.

**[SRS-SEC-10] SHALL** Audit log entries SHALL NOT be modifiable or deletable by any user, including Admin. Deletion of an audit log entry SHALL be a system error.

**[SRS-SEC-11] SHALL** Clinical records (SOAP notes, diagnoses, prescriptions) SHALL record the authoring user ID and SHALL be traceable to a specific authenticated session.

## 10.6 Patient Data Privacy

**[SRS-SEC-12] SHALL** Patient PII and PHI SHALL NOT appear in application error messages returned to the client.

**[SRS-SEC-13] SHALL** SMS notification content SHALL be limited to appointment logistics (date, time, clinic name). Clinical information SHALL NOT be transmitted via SMS.

**[SRS-SEC-14] SHALL** Data exports (CSV, PDF reports) SHALL be accessible to Admin only and SHALL be recorded in the audit log.

**[SRS-SEC-15] SHALL** The system SHALL be developed in consideration of Cameroon Law No. 2010/012 on Cybersecurity and Cybercrime. Full legal compliance verification SHALL be conducted with qualified legal counsel before production launch. [TBD — legal review responsibility: Product Owner / Polyclinic Administration]

# Section 11: Error Handling and Exception Requirements

## 11.1 Standard API Error Response Structure

**[SRS-ERR-01] SHALL** All API error responses SHALL use a standard JSON envelope.

- { "status": "error", "error": { "code": "ERR_XXXX", "message": "<human-readable, in active language>", "fields": [ { "field": "fieldName", "message": "validation message" } ], "requestId": "<UUID>", "timestamp": "<ISO 8601 UTC>" } }

- "fields" SHALL only be present for validation errors (HTTP 422).

- "message" SHALL be safe for display to end users. Stack traces, SQL errors, and system paths SHALL NOT appear in API responses.

## 11.2 HTTP Status Code Mapping

| **Scenario** | **HTTP Status** | **Error Code** |
| --- | --- | --- |
| Successful operation | 200 / 201 | — |
| Invalid or missing input field | 422 Unprocessable Entity | ERR_VALIDATION |
| Authentication required (no token) | 401 Unauthorised | ERR_AUTH_REQUIRED |
| Invalid or expired token | 401 Unauthorised | ERR_TOKEN_INVALID |
| Insufficient permissions | 403 Forbidden | ERR_FORBIDDEN |
| Resource not found | 404 Not Found | ERR_NOT_FOUND |
| Duplicate record (unique constraint) | 409 Conflict | ERR_DUPLICATE |
| Business rule violation | 422 Unprocessable Entity | ERR_BUSINESS_RULE |
| Service temporarily unavailable | 503 Service Unavailable | ERR_SERVICE_UNAVAILABLE |
| Database / internal error | 500 Internal Server Error | ERR_INTERNAL |
| Request timeout | 504 Gateway Timeout | ERR_TIMEOUT |
| Confirmed Mobile Money provider rejection | Payment attempt remains unrecorded; cashier may select another method | ERR_PAYMENT_FAILED |
| Uncertain Mobile Money provider outcome | Keep pending reconciliation; preserve provider reference; do not permit another method until resolved | ERR_PAYMENT_UNCERTAIN |
| Duplicate payment callback | 200 (idempotent response) | — |
| Sync conflict detected | 200 with conflict entries | ERR_SYNC_CONFLICT |

## 11.3 Specific Error Scenarios

**[SRS-ERR-02] SHALL** When the provider confirms payment rejection, the system SHALL record the confirmed failure and may allow a new attempt. When a network failure occurs after the provider may have accepted the payment, the system SHALL preserve the attempt as uncertain and pending reconciliation, retain its provider reference, SHALL NOT mark it FAILED, and SHALL NOT allow another payment method or retry until reconciliation resolves the outcome.

**[SRS-ERR-03] SHALL** On payment timeout (no confirmation within 10 minutes), the system SHALL set status to TIMED_OUT and alert the Admin for manual reconciliation.

**[SRS-ERR-04] SHALL** If a duplicate Mobile Money callback is received for a confirmed transaction, the system SHALL return HTTP 200 with the existing confirmation status and SHALL NOT process the payment a second time.

**[SRS-ERR-05] SHALL** If a synchronisation push fails due to a server error, the sync client SHALL retain the outbound queue and retry on the next sync cycle with exponential back-off (initial: 30 seconds, max: 5 minutes).

**[SRS-ERR-06] SHALL** If a lab test result entry fails validation (e.g. result outside acceptable range), the user SHALL be shown a warning but SHALL be permitted to proceed after explicit confirmation. The override SHALL be recorded in the audit log.

**[SRS-ERR-07] SHALL** Authentication failures SHALL be logged with user ID (if identifiable), source IP, and timestamp. The user SHALL receive a generic message: "Invalid username or password" — the system SHALL NOT distinguish between wrong username and wrong password.

**[SRS-ERR-08] SHALL** Credentials, JWT tokens, and PHI SHALL NEVER appear in application logs, error responses, or crash reports.

# Section 12: Deployment and Operating Environment Requirements

**[SRS-DEP-01] SHALL** The local server SHALL meet minimum hardware specifications: TBD (RAM ≥ 8 GB, storage ≥ 500 GB HDD + SSD for OS, quad-core processor — PROPOSED, subject to load testing).

**[SRS-DEP-02] SHALL** Server operating system: Linux distribution TBD. Ubuntu Server LTS or Debian Stable recommended [PROPOSED].

**[SRS-DEP-03] SHALL** Node.js runtime version ≥ 18 LTS SHALL be installed on the server.

**[SRS-DEP-04] SHALL** The system SHALL support deployment using a container orchestration approach (e.g. Docker Compose) for reproducible server configuration [PROPOSED — SDD decision].

**[SRS-DEP-05] SHALL** Android tablets SHALL run Android ≥ 10 (API level 29). Minimum recommended: Android 12.

**[SRS-DEP-06] SHALL** The desktop interface SHALL support Chrome ≥ 110 and Firefox ≥ 110. Internet Explorer SHALL NOT be supported.

**[SRS-DEP-07] SHALL** A WiFi access point providing ≥ 20 Mbps LAN throughput SHALL be available to all clinical areas.

**[SRS-DEP-08] SHALL** Separate environments (development, staging, production) SHALL be maintained. Staging SHALL mirror production configuration.

**[SRS-DEP-09] SHALL** Production database backups SHALL be stored on a separate storage device from the primary database server.

**[SRS-DEP-10] SHALL** Installation and configuration SHALL be documented in an operational runbook sufficient to allow a system administrator to restore the system from backup without developer assistance.

# Section 13: Assumptions, Dependencies, and Constraints

| **ID** | **Type** | **Description** | **Reason** | **Impact if False** | **Owner** | **Action** | **Status** |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SRS-CON-01 | Assumption | Stable LAN WiFi available throughout all clinical areas | Core connectivity for tablet operations | If false: Android tablets cannot sync; major re-architecture required | IT Admin / Polyclinic Management | Confirm WiFi survey before Sprint 1 | Proposed |
| SRS-CON-02 | Assumption | Dedicated server machine procured before Sprint 1 | Server required for all API development | If false: Sprint 1 and 2 blocked | Polyclinic Administration | Confirm procurement date | Proposed |
| SRS-CON-03 | Assumption | Android tablets run Android ≥ 10 | Android API level for SQLCipher and security features | If false: may need lower API target — scope change | Polyclinic Administration | Confirm device models before Sprint 1 | Proposed |
| SRS-CON-04 | Assumption | Desktop browsers are Chrome ≥ 110 or Firefox ≥ 110 | Web interface compatibility | If false: additional browser testing required | Polyclinic Administration | Confirm browser versions | Proposed |
| SRS-CON-05 | Assumption | Clinical staff available for UAT in Sprint 8 | UAT cannot proceed without clinical users | If false: UAT delayed; go-live at risk | Product Owner (Dr. Ngwa) | Schedule UAT at Sprint 5 planning | Proposed |
| SRS-CON-06 | Assumption | Reliable power supply at clinic (or UPS on server) | Server and device availability during operating hours | If false: system unavailability risk; backups at risk | Polyclinic Management | Confirm UPS / generator availability | Proposed |
| SRS-CON-07 | Dependency | MTN MoMo API credentials and sandbox access | Required for Billing Sprint 5 development | If unavailable: Mobile Money feature delayed to Sprint 7 | Product Owner | Initiate MTN partner application (OD-06) | Proposed |
| SRS-CON-08 | Dependency | SMS gateway provider selection (OD-05) | Required for Notification Sprint 6 | If unavailable: SMS notifications deferred | Product Owner | Resolve OD-05 by Sprint 4 | Proposed |
| SRS-CON-09 | Dependency | Patient ID format decision (OD-01) | Required before Sprint 2 — Patient module | Blocks FR-PAT-02 and dependent patient-ID links | Product Owner (Dr. Ngwa) | Resolve OD-01 before Sprint 2 | Critical |
| SRS-CON-10 | Assumption | Email notification not in scope (TBD) | FR-RPT-05 and SRS-INT-20 conditional on this | If confirmed: email service must be provisioned | Product Owner | Confirm scope in Sprint 1 | Proposed |
| SRS-CON-11 | Constraint | Budget: 18,000,000 XAF total | Limits infrastructure and third-party services | Scope changes require budget review | Polyclinic Administration | Monitor at each sprint review | Confirmed |
| SRS-CON-12 | Constraint | 4-developer team, 6-month timeline | Limits parallel development capacity | P3 features may not be delivered in v1 | Product Owner | Manage through MoSCoW prioritisation | Confirmed |
| SRS-CON-13 | Constraint | Cameroon Law No. 2010/012 compliance | Patient data protection obligations | Non-compliance: legal/reputational risk | Product Owner + Legal Counsel | Legal review before go-live | Proposed — requires legal confirmation |

# Section 14: Business Rules

| **Rule ID** | **Rule Name** | **Description** | **Trigger** | **Condition** | **Expected Outcome** | **Service** | **Related Req.** |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SRS-BRL-01 | No duplicate patient | Registering a patient with the same name and date of birth as an existing record SHALL trigger a duplicate warning. The registering user may explicitly confirm that the new patient is distinct. | New patient form submission | Exact name and date-of-birth match | Warning shown; any override is recorded in the audit log | Patient Svc | FR-PAT-07, FR-PAT-08 |
| SRS-BRL-02 | Encounter requires patient | An encounter SHALL NOT be created without a valid, active patient record. | Doctor selects patient for consultation | Patient record is ACTIVE | Encounter created linked to patient | Clinical Svc | FR-CLN-01 |
| SRS-BRL-03 | Finalised encounter is immutable | Once an encounter is finalised, its clinical content (SOAP, diagnoses) SHALL be immutable for all users, including the authoring doctor. Amendment workflow remains unresolved; no Admin unlock is authorized. | Encounter finalise action | Encounter status = FINALIZED | Content remains unchanged; attempted edits are rejected | Clinical Svc | FR-CLN-09 |
| SRS-BRL-04 | Lab result requires validation | Laboratory results SHALL NOT be released to the clinical team until validated by an authorised laboratory user. | Lab result entry | Result entered, status IN_PROGRESS | Status must reach VALIDATED before clinical notification | Lab Svc | FR-LAB-04 |
| SRS-BRL-05 | No dispensing with zero stock | Pharmacy SHALL NOT dispense a drug with zero stock quantity. Partial dispensing is permitted when stock > 0. | Pharmacist initiates dispensing | Stock = 0 | Dispensing rejected; error message shown | Pharmacy Svc | FR-PHA-05 |
| SRS-BRL-06 | Invoice immutable after payment | Once an invoice is fully PAID, its line items SHALL NOT be modified. Corrections require a credit note (a new inverse invoice). | Invoice edit attempt | Status = PAID | Edit rejected; credit note required | Billing Svc | FR-BIL-01 |
| SRS-BRL-07 | Idempotent payment initiation | If a payment initiation request is resubmitted with the same idempotency key within the transaction expiry window, the system SHALL return the existing transaction state without creating a new transaction. | Payment initiation | Idempotency key already exists | Existing transaction returned | Billing Svc | FR-BIL-06 |
| SRS-BRL-08 | Password complexity | User passwords SHALL contain ≥ 8 characters, at least 1 uppercase letter, 1 digit, and 1 special character. Passwords not meeting this SHALL be rejected at creation and change. | User creation / password change | Password input received | Reject with specific error if rule fails | Identity Svc | FR-IDN-01 |
| SRS-BRL-09 | Login throttling | Individual accounts SHALL NOT be locked after failed attempts. The API Gateway SHALL limit login and MFA verification to 10 requests per client IP per 15-minute window and return HTTP 429 with Retry-After when exceeded (Product Owner decision, 2026-12-05). | Login or MFA verification request | Client IP reaches 10 requests within 15 minutes | Further requests from that IP receive HTTP 429 until the window expires; account remains usable | API Gateway | FR-IDN-05 |
| SRS-BRL-10 | ANC schedule adherence | An ANC visit SHALL NOT be recorded before the gestational age milestone for that visit number according to the configured ANC schedule. | ANC visit entry | Visit number inconsistent with gestational age | Warning shown; override requires explicit confirmation with audit log entry | Maternity Svc | FR-MAT-05 |

# Section 15: Verification and Validation Requirements

Verification methods used in this document: Inspection (I) = review of documentation/code; Demonstration (D) = functional demonstration; Analysis (A) = analytical review; Test (T) = execution of a test case.

| **Req. ID** | **Description (abbreviated)** | **Method** | **Test Case ID [PROPOSED]** | **Preconditions** |
| --- | --- | --- | --- | --- |
| FR-PAT-01 | Authenticated registration creates a patient record | T | TC-PAT-001 | Nurse/Admin token; clean test database |
| FR-PAT-02 | Patient ID is unique and permanent | T | TC-PAT-002 | Clean test database |
| FR-PAT-03 | Required demographics are validated | T | TC-PAT-003 | Registration payload with missing and complete fields |
| FR-PAT-04 | Optional contact information is stored when provided | T | TC-PAT-004 | Registration payload with optional contacts |
| FR-PAT-05 | Patient search accepts the specified identifiers | T | TC-PAT-005 | Patient records for each search key |
| FR-PAT-06 | Multiple search matches are listed | T | TC-PAT-006 | Search term matches multiple patients |
| FR-PAT-07 | Exact name/date-of-birth duplicate triggers a warning | T | TC-PAT-007 | Patient with matching name and date of birth exists |
| FR-PAT-08 | Duplicate override requires explicit confirmation and is audited | T | TC-PAT-008 | Duplicate warning exists |
| FR-PAT-09 | Non-clinical patient updates preserve prior values in audit history | T | TC-PAT-009 | Existing patient record |
| FR-PAT-10 | Patient detail includes registration and visit-history summary | T | TC-PAT-010 | Patient with registration and visit history |
| FR-PAT-11 | Deletion is prevented when dependent records exist | T | TC-PAT-011 | Patient has clinical, billing, or laboratory records |
| FR-PAT-12 | Offline registration receives a permanent ID on synchronization | T | TC-PAT-012 | Offline registration queue and sync service |
| FR-APT-01 | Double-booking prevented | T | TC-APT-001 | Doctor schedule with existing appointment |
| FR-APT-03 | Real-time queue updates | T | TC-APT-003 | Multiple tablets connected; patient checks in |
| FR-CLN-02 | SOAP note saved and retrieved | T | TC-CLN-002 | Active encounter exists |
| FR-CLN-03 | ICD-10 lookup functions offline | T | TC-CLN-003 | ICD-10 database bundled; tablet offline |
| FR-CLN-09 | Finalised encounter immutable for all users | T | TC-CLN-009 | Encounter in FINALIZED status; attempt edits as authoring doctor and Admin |
| FR-LAB-04 | Results not visible until validated | T | TC-LAB-004 | Result entered; doctor view checked |
| FR-PHA-05 | Zero-stock dispensing rejected | T | TC-PHA-005 | Drug stock = 0 |
| FR-BIL-03 | MTN MoMo payment initiated and confirmed | T | TC-BIL-003 | MTN sandbox credentials configured |
| FR-BIL-06 | Duplicate payment idempotent | T | TC-BIL-006 | Same idempotency key submitted twice |
| FR-IDN-01 | JWT issued on valid login | T | TC-IDN-001 | Valid user credentials |
| FR-IDN-05 | No account lock; Gateway throttles after 10 requests/IP/15 min | T | TC-IDN-005 | Requests from one client IP |
| FR-SYN-01 | Core workflows available offline | T | TC-SYN-001 | Tablet in airplane mode / LAN disconnected |
| FR-SYN-03 | Sync lag ≤5 min on reconnect | T | TC-SYN-003 | 100 offline operations, then reconnect |
| FR-SYN-04 | Conflict detected and surfaced | T | TC-SYN-004 | Same record modified on device and server |
| NFR-SEC-01 | All endpoints require valid JWT | T | TC-SEC-001 | Unauthenticated API calls to all endpoints |
| NFR-SEC-02 | Role enforcement at API level | T | TC-SEC-002 | Role with insufficient permissions calls restricted endpoint |
| SRS-SEC-05 | HTTPS enforced; HTTP rejected | T | TC-SEC-005 | HTTP request to server |
| SRS-SEC-08 | Password stored as bcrypt hash | I + T | TC-SEC-008 | Inspect DB; attempt login |
| SRS-SEC-12 | PHI not in error responses | T | TC-SEC-012 | Trigger various error conditions; inspect responses |
| SRS-BAK-01 | Daily backup created | T + D | TC-BAK-001 | Backup scheduled job runs; backup file exists |
| SRS-BAK-03 | RTO ≤ 2 hours | T | TC-BAK-003 | Restore from backup; measure time to operational |
| NFR-PERF-01 | API response ≤2s under 20 concurrent users | T + A | TC-PERF-001 | Load testing tool; 20 concurrent requests |

## 15.1 Testing Strategy Summary

**[SRS-VER-01] SHALL** Unit tests SHALL cover all service-layer business logic with a minimum 80% line coverage. [PROPOSED target]

**[SRS-VER-02] SHALL** API contract tests SHALL be written for every published API endpoint using a contract testing framework.

**[SRS-VER-03] SHALL** Integration tests SHALL cover all inter-service communication paths.

**[SRS-VER-04] SHALL** Offline and synchronisation tests SHALL simulate tablet disconnection, offline data capture, reconnection, and conflict scenarios.

**[SRS-VER-05] SHALL** Security tests SHALL include: authentication bypass attempts, authorisation boundary testing, injection tests (SQL, XSS), and sensitive data exposure checks.

**[SRS-VER-06] SHALL** Performance tests SHALL validate NFR-PERF-01 targets under simulated concurrent load.

**[SRS-VER-07] SHALL** User Acceptance Testing (UAT) SHALL be conducted with trained clinic staff in Sprint 8, using real (or anonymised) patient data scenarios.

# Section 16: Requirements Traceability Matrix

This matrix traces every requirement from its source through to its responsible module/service, any related interface or data entity, and its corresponding test case. Test case IDs are proposed for assignment in the Test Plan.

| **SRS ID** | **FRS ID** | **Description (abbrev.)** | **Source** | **Module / Service** | **Related Interface / Entity** | **Test Case ID** | **Status** |
| --- | --- | --- | --- | --- | --- | --- | --- |
| FR-PAT-01 | FR-PAT-01 | Patient registration | FRS §5.1.5 | Patient Svc | Patient entity; POST /patients | TC-PAT-001 | In scope |
| FR-PAT-02 | FR-PAT-02 | Unique permanent patient ID | FRS §5.1.5 | Patient Svc | Patient entity; clinicId field | TC-PAT-002 | Blocked on OD-01 |
| FR-PAT-03 | FR-PAT-03 | Mandatory demographics | FRS §5.1.5 | Patient Svc | Patient entity; required fields | TC-PAT-003 | In scope |
| FR-PAT-04 | FR-PAT-04 | Optional patient contacts | FRS §5.1.5 | Patient Svc | Patient entity; contact fields | TC-PAT-004 | In scope |
| FR-PAT-05 | FR-PAT-05 | Search by patient ID, name, phone, or date of birth | FRS §5.1.5 | Patient Svc | INT-PAT-03 | TC-PAT-005 | In scope |
| FR-PAT-06 | FR-PAT-06 | List multiple search matches | FRS §5.1.5 | Patient Svc | Patient search API | TC-PAT-006 | In scope |
| FR-PAT-07 | FR-PAT-07 | Duplicate warning on exact name/date-of-birth match | FRS §5.1.5 | Patient Svc | SRS-BRL-01 | TC-PAT-007 | In scope |
| FR-PAT-08 | FR-PAT-08 | Explicit duplicate-warning override | FRS §5.1.5 | Patient Svc | AuditLog; patient registration | TC-PAT-008 | In scope |
| FR-PAT-09 | FR-PAT-09 | Update non-clinical patient details | FRS §5.1.5 | Patient Svc | Patient entity; audit history | TC-PAT-009 | In scope |
| FR-PAT-10 | FR-PAT-10 | Registration details and visit-history summary | FRS §5.1.5 | Patient Svc | Patient detail view | TC-PAT-010 | In scope |
| FR-PAT-11 | FR-PAT-11 | Prevent deletion with dependent records | FRS §5.1.5 | Patient Svc | Patient entity; dependent records | TC-PAT-011 | In scope |
| FR-PAT-12 | FR-PAT-12 | Offline registration and provisional ID | FRS §5.1.5 | Patient Svc / Sync Svc | Offline queue; ID mapping | TC-PAT-012 | In scope |
| FR-APT-01 | FR-APT-01 | Appointment booking | FRS §10.2 | Appointment Svc | INT-APT-01; Appointment entity | TC-APT-001 | In scope |
| FR-APT-02 | FR-APT-02 | Appointment calendar | FRS §10.2 | Appointment Svc | INT-APT-02 | TC-APT-002 | In scope |
| FR-APT-03 | FR-APT-03 | Queue management | FRS §10.2 | Appointment Svc | INT-APT-04 | TC-APT-003 | In scope |
| FR-APT-04 | FR-APT-04 | Cancellation with reason | FRS §10.2 | Appointment Svc | FR-NOT-01; SRS-BRL-01 | TC-APT-004 | In scope |
| FR-APT-05 | FR-APT-05 | No-show recording | FRS §10.2 | Appointment Svc | Appointment.status | TC-APT-005 | In scope |
| FR-APT-06 | FR-APT-06 | Walk-in queue | FRS §10.2 | Appointment Svc | Appointment.isWalkIn | TC-APT-006 | In scope |
| FR-APT-07 | FR-APT-07 | Schedule configuration | FRS §10.2 | Appointment Svc | Admin role only | TC-APT-007 | In scope |
| FR-CLN-01 | FR-CLN-01 | Create encounter | FRS §10.3 | Clinical Svc | Encounter entity; INT-CLN-01 | TC-CLN-001 | In scope |
| FR-CLN-02 | FR-CLN-02 | SOAP note interface | FRS §10.3 | Clinical Svc | Encounter.soapSubjective etc. | TC-CLN-002 | In scope |
| FR-CLN-03 | FR-CLN-03 | ICD-10 diagnosis coding | FRS §10.3 | Clinical Svc | ICD-10 bundle; FR-CLN-03 | TC-CLN-003 | In scope |
| FR-CLN-04 | FR-CLN-04 | Vital signs recording | FRS §10.3 | Clinical Svc | VitalSigns entity | TC-CLN-004 | In scope |
| FR-CLN-05 | FR-CLN-05 | Prescription generation | FRS §10.3 | Clinical Svc | Prescription entity; INT-CLN-03 | TC-CLN-005 | In scope |
| FR-CLN-06 | FR-CLN-06 | Lab test request | FRS §10.3 | Clinical Svc | LabRequest entity; INT-CLN-04 | TC-CLN-006 | In scope |
| FR-CLN-07 | FR-CLN-07 | Referral documentation | FRS §10.3 | Clinical Svc | Encounter.referral | TC-CLN-007 | In scope |
| FR-CLN-08 | FR-CLN-08 | Lab results in encounter | FRS §10.3 | Clinical Svc | INT-CLN; FR-NOT-02 | TC-CLN-008 | In scope |
| FR-CLN-09 | FR-CLN-09 | Encounter immutable on finalise; amendment policy unresolved | FRS §10.3 | Clinical Svc | SRS-BRL-03 | TC-CLN-009 | In scope; amendment workflow open |
| FR-LAB-01 | FR-LAB-01 | Receive lab requests | FRS §10.4 | Lab Svc | LabRequest entity; INT-LAB-01 | TC-LAB-001 | In scope |
| FR-LAB-02 | FR-LAB-02 | Specimen receipt | FRS §10.4 | Lab Svc | LabRequest.status | TC-LAB-002 | In scope |
| FR-LAB-03 | FR-LAB-03 | Enter test results | FRS §10.4 | Lab Svc | LabRequest.resultValue | TC-LAB-003 | In scope |
| FR-LAB-04 | FR-LAB-04 | Validation step | FRS §10.4 | Lab Svc | SRS-BRL-04; LabRequest.validatedBy | TC-LAB-004 | In scope |
| FR-LAB-05 | FR-LAB-05 | Printable result report | FRS §10.4 | Lab Svc | INT-LAB-04 | TC-LAB-005 | In scope |
| FR-LAB-06 | FR-LAB-06 | Test catalogue | FRS §10.4 | Lab Svc | TestCatalogue entity | TC-LAB-006 | In scope |
| FR-PHA-01 | FR-PHA-01 | Receive prescriptions | FRS §10.5 | Pharmacy Svc | INT-PHA-01; event: prescription.created | TC-PHA-001 | In scope |
| FR-PHA-02 | FR-PHA-02 | Dispense medications | FRS §10.5 | Pharmacy Svc | Prescription.status; DispenseRecord | TC-PHA-002 | In scope |
| FR-PHA-03 | FR-PHA-03 | Drug inventory | FRS §10.5 | Pharmacy Svc | InventoryItem; StockMovement entities | TC-PHA-003 | In scope |
| FR-PHA-04 | FR-PHA-04 | Low-stock alerts | FRS §10.5 | Pharmacy Svc | Alert; configurable threshold | TC-PHA-004 | In scope |
| FR-PHA-05 | FR-PHA-05 | Zero-stock prevention | FRS §10.5 | Pharmacy Svc | SRS-BRL-05 | TC-PHA-005 | In scope |
| FR-PHA-06 | FR-PHA-06 | Drug catalogue | FRS §10.5 | Pharmacy Svc | DrugCatalogue entity | TC-PHA-006 | In scope |
| FR-BIL-01 | FR-BIL-01 | Invoice generation | FRS §10.6 | Billing Svc | Invoice entity; INT-BIL-01 | TC-BIL-001 | In scope |
| FR-BIL-02 | FR-BIL-02 | Cash payment recording | FRS §10.6 | Billing Svc | PaymentTransaction entity | TC-BIL-002 | In scope |
| FR-BIL-03 | FR-BIL-03 | MTN MoMo integration | FRS §10.6 | Billing Svc | SRS-INT-14–17; Section 5.3.1 | TC-BIL-003 | Blocked on OD-06 |
| FR-BIL-04 | FR-BIL-04 | Orange Money (conditional) | FRS §10.6 | Billing Svc | SRS-INT-18; OD-06 | TC-BIL-004 | Blocked on OD-06 |
| FR-BIL-05 | FR-BIL-05 | Receipt generation | FRS §10.6 | Billing Svc | Invoice + Payment | TC-BIL-005 | In scope |
| FR-BIL-06 | FR-BIL-06 | Duplicate payment prevention | FRS §10.6 | Billing Svc | PaymentTransaction.idempotencyKey | TC-BIL-006 | In scope |
| FR-BIL-07 | FR-BIL-07 | Daily reconciliation | FRS §10.6 | Billing Svc | Reporting Svc | TC-BIL-007 | In scope |
| FR-MAT-01 | FR-MAT-01 | Pregnancy record | FRS §10.7 | Maternity Svc | PregnancyRecord entity | TC-MAT-001 | In scope |
| FR-MAT-02 | FR-MAT-02 | ANC visit recording | FRS §10.7 | Maternity Svc | AntenatalVisit entity | TC-MAT-002 | In scope |
| FR-MAT-03 | FR-MAT-03 | Partograph | FRS §10.7 | Maternity Svc | Partograph entity | TC-MAT-003 | In scope |
| FR-MAT-04 | FR-MAT-04 | Delivery outcomes | FRS §10.7 | Maternity Svc | DeliveryRecord entity | TC-MAT-004 | In scope |
| FR-MAT-05 | FR-MAT-05 | ANC schedule / reminders | FRS §10.7 | Maternity Svc | FR-NOT-03; SRS-BRL-10 | TC-MAT-005 | Blocked on OD-05 |
| FR-RPT-01 | FR-RPT-01 | Clinical dashboard | FRS §10.8 | Reporting Svc | Multi-service data aggregation | TC-RPT-001 | In scope |
| FR-RPT-02 | FR-RPT-02 | Operational dashboard | FRS §10.8 | Reporting Svc | Multi-service data aggregation | TC-RPT-002 | In scope |
| FR-RPT-03 | FR-RPT-03 | Financial dashboard | FRS §10.8 | Reporting Svc | Billing Svc data | TC-RPT-003 | In scope |
| FR-RPT-04 | FR-RPT-04 | Ad-hoc report export | FRS §10.8 | Reporting Svc | PDF / CSV export | TC-RPT-004 | In scope |
| FR-RPT-05 | FR-RPT-05 | Scheduled report delivery | FRS §10.8 | Reporting Svc | SRS-CON-10; email TBD | TC-RPT-005 | Conditional on SRS-CON-10 |
| FR-IDN-01 | FR-IDN-01 | Username/password auth | FRS §10.9 | Identity Svc | User entity; JWT | TC-IDN-001 | In scope |
| FR-IDN-02 | FR-IDN-02 | RBAC at API Gateway | FRS §10.9 | Identity Svc + API GW | NFR-SEC-02 | TC-IDN-002 | In scope |
| FR-IDN-03 | FR-IDN-03 | Audit log | FRS §10.9 | Identity Svc | AuditLog entity; FR-IDN-03 | TC-IDN-003 | In scope |
| FR-IDN-04 | FR-IDN-04 | MFA for Admin | FRS §10.9 | Identity Svc | OD-02 | TC-IDN-004 | Blocked on OD-02 |
| FR-IDN-05 | FR-IDN-05 | No account lock; Gateway throttles after 10 requests/IP/15 min | FRS §5.9.5 | Identity Svc / API Gateway | SRS-BRL-09 | TC-IDN-005 | In scope |
| FR-IDN-06 | FR-IDN-06 | User management | FRS §10.9 | Identity Svc | User entity | TC-IDN-006 | In scope |
| FR-NOT-01 | FR-NOT-01 | Appointment SMS | FRS §10.10 | Notification Svc | SRS-INT-19; OD-05 | TC-NOT-001 | Blocked on OD-05 |
| FR-NOT-02 | FR-NOT-02 | In-app lab result notify | FRS §10.10 | Notification Svc | INT-NOT-01 event | TC-NOT-002 | In scope |
| FR-NOT-03 | FR-NOT-03 | ANC SMS reminder | FRS §10.10 | Notification Svc | SRS-INT-19; OD-05 | TC-NOT-003 | Blocked on OD-05 |
| FR-NOT-04 | FR-NOT-04 | Bilingual notification templates | FRS §10.10 | Notification Svc | SRS-LOC-01 | TC-NOT-004 | In scope |
| FR-SYN-01 | FR-SYN-01 | Offline core workflows | FRS §10.11 | Sync Svc | SRS-INT-30–32 | TC-SYN-001 | In scope |
| FR-SYN-02 | FR-SYN-02 | Provisional UUIDs offline | FRS §10.11 | Sync Svc | SRS-INT-35 | TC-SYN-002 | In scope |
| FR-SYN-03 | FR-SYN-03 | Auto sync on reconnect | FRS §10.11 | Sync Svc | SRS-INT-36–38; ≤5 min lag | TC-SYN-003 | In scope |
| FR-SYN-04 | FR-SYN-04 | Conflict detection | FRS §10.11 | Sync Svc | SRS-INT-40–42 | TC-SYN-004 | In scope |
| FR-SYN-05 | FR-SYN-05 | Duplicate sync prevention | FRS §10.11 | Sync Svc | SRS-INT-37; idempotency key | TC-SYN-005 | In scope |

*Rows with status **"**Blocked on OD-xx**"** cannot be fully developed until the corresponding Open Decision is resolved (see Section 17).*

# Section 17: Open Issues and Decisions Required

| **OD ID** | **Description** | **Affected Reqs.** | **Why Needed** | **Recommended Option** | **Alternatives** | **Owner** | **Priority** | **Status** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OD-01 | Patient ID format and check-digit algorithm | FR-PAT-02 and dependent patient-ID links | Cannot implement the permanent patient-ID format without confirmation; proposed barcode extension also depends on the ID format | CC-YYYY-NNNNNN with Luhn check digit | Numeric-only sequential; QR code with UUID | Product Owner (Dr. Ngwa) | CRITICAL — blocks Sprint 2 | Open |
| OD-02 | MFA method for Admin role | FR-IDN-04 | Cannot implement Admin MFA without method selection | TOTP (authenticator app) — no SMS cost; works offline | SMS OTP — simpler but requires SMS gateway | Product Owner + IT Admin | HIGH — needed by Sprint 2 | Open |
| OD-03 | Database engine selection | All data requirements (Section 8) | Architecture and backup tooling depend on engine | PostgreSQL — robust, open-source, strong JSON support | MySQL, SQLite (insufficient for multi-service) | Technical Lead / Architect | HIGH — needed before Sprint 1 | Open |
| OD-04 | Cloud connectivity scope | FR-SYN-*, SRS-CON-01, SRS-DEP-* | Determines whether cloud backup/sync is included; impacts infrastructure cost | On-premises only (simplest, lowest cost) | Hybrid: on-premises primary + cloud backup | Product Owner + IT Admin | MEDIUM — needed by Sprint 3 | Open |
| OD-05 | SMS gateway provider | FR-NOT-01, FR-NOT-03, SRS-INT-19 | Notification service cannot be built without provider selection | Twilio — well-documented, Cameroon coverage | Orange Business SMS, Infobip, local provider | Product Owner | HIGH — needed by Sprint 4 | Open |
| OD-06 | MTN MoMo and Orange Money contracts | FR-BIL-03, FR-BIL-04 | Payment integration cannot be developed without API credentials and sandbox access | Proceed with MTN MoMo first; defer Orange Money to v2 | Both in v1; neither in v1 | Product Owner / Administration | CRITICAL — needed by Sprint 5 | Open |
| OD-07 | Android app development framework | SRS-DEP-05, all Android interface requirements | Development framework affects all Android development work from Sprint 1 | React Native — cross-platform, shares web skills | Flutter, native Kotlin | Technical Lead | HIGH — needed before Sprint 1 | Open |
| OD-08 | Event bus / message broker technology | SRS-INT-21–29 | Internal async event architecture depends on this | In-process Node.js EventEmitter (simplest for LAN) | Redis pub/sub, RabbitMQ (more robust) | Technical Lead / Architect | MEDIUM — needed by Sprint 2 | Open |
| OD-09 | Session timeout duration | SRS-INT-10, SRS-SEC-01 | Access token and session timeout must balance security and clinical usability | Access token: 15 min; refresh: 8 hr (clinical shift) | 30 min access token; 1 hr refresh | Product Owner + Clinical Staff | MEDIUM — needed by Sprint 2 | Open |
| OD-10 | Legal compliance review | SRS-SEC-15, SRS-CON-13 | Cameroon Law No. 2010/012 compliance must be verified before go-live | Engage qualified Cameroonian IT law counsel | Internal review only | Polyclinic Administration | HIGH — resolve by Sprint 7 | Open |

# Section 18: Appendices

## 18.1 Glossary

| **Term** | **Definition** |
| --- | --- |
| Encounter | A single clinical consultation event between a patient and a doctor, encompassing all clinical documentation for that visit. |
| Provisional UUID | A locally-generated UUID assigned to a record created offline, before server-side UUID assignment during synchronisation. |
| Idempotency key | A unique token included in a request so that re-submitting the same request does not create a duplicate transaction. |
| Soft delete | Marking a record as inactive without physically removing it from the database, preserving the audit trail. |
| SOAP note | A structured clinical documentation format: Subjective, Objective, Assessment, Plan. |
| Finalised encounter | An encounter whose clinical record is immutable for all users. The amendment workflow remains unresolved. |
| Check digit | A calculated digit appended to an identifier to allow detection of transcription errors. |
| Webhook / callback | An HTTP request sent by an external system (e.g. MTN MoMo) to notify ClinicCare of an event. |
| Dead-letter store | A holding area for messages or events that have exhausted retry attempts and require manual investigation. |
| LAN | Local Area Network — the internal network within the clinic connecting the server, tablets, and desktop computers. |

## 18.2 Requirement ID Conventions

- FR-{MODULE}-{NN}: Functional requirements from FRS. MODULE = PAT, APT, CLN, LAB, PHA, BIL, MAT, RPT, IDN, NOT, SYN.

- NFR-{CATEGORY}-{NN}: Non-functional requirements. CATEGORY = PERF, SEC, REL.

- SRS-{CATEGORY}-{NN}: SRS-added requirements. CATEGORY = INT, SEC, ERR, DEP, CON, BRL, LOC, USE, MNT, SCL, REL, BAK, VER, PERF.

- OD-{NN}: Open Decisions requiring stakeholder resolution.

- TC-{MODULE}-{NNN}: Test case IDs (assigned in Test Plan).

- SRS-CON-{NN}: Assumptions, dependencies, and constraints.

## 18.3 Recommended Subsequent Engineering Artifacts

| **Artifact** | **SRS Sections Informing It** |
| --- | --- |
| Software Design Description (SDD) | Sections 4, 5, 6, 7, 8 — microservice boundaries, API contracts, data models |
| API Contract / OpenAPI Specification | Section 5.2 — interface table with methods and paths |
| Database Logical / Physical Data Model | Section 8 — data dictionary entities and relationships |
| Component Diagram | Section 6 — service interaction matrix |
| Sequence Diagrams | Sections 4, 6 — workflows and service interactions |
| Deployment Diagram | Section 12 — hardware, network, and deployment requirements |
| UI/UX Design | Section 5.1 — user interface requirements; Section 3 — role workflows |
| Security Design | Section 10 — security and privacy requirements |
| Test Plan | Section 15 — verification requirements and test case stubs |
| Test Cases | Section 16 — traceability matrix; Section 15 — per-requirement test case IDs |
| Operational Runbook | Section 12 — deployment and backup requirements |
| Open Decisions Log | Section 17 — full open decision register |

## 18.4 Requirements Coverage Summary

| **Metric** | **Count** |
| --- | --- |
| Total original FRS functional requirements preserved | 73 (FR-PAT: 8, FR-APT: 7, FR-CLN: 9, FR-LAB: 6, FR-PHA: 6, FR-BIL: 7, FR-MAT: 5, FR-RPT: 5, FR-IDN: 6, FR-NOT: 4, FR-SYN: 5) |
| Total original NFR requirements preserved | 5 (NFR-PERF: 3, NFR-SEC: 3, NFR-REL: 1) |
| New SRS requirements added | 68 (SRS-INT: 42, SRS-SEC: 15, SRS-ERR: 8, SRS-DEP: 10, SRS-CON: 13, SRS-BRL: 10, SRS-LOC: 3, SRS-VER: 7, SRS-REL: 3, SRS-BAK: 4, SRS-USE: 3, SRS-MNT: 3, SRS-SCL: 2, SRS-PERF: 2) |
| Requirements requiring stakeholder clarification (PROPOSED) | 27 |
| Requirements marked TBD | 8 |
| Unresolved open decisions | 10 (OD-01 through OD-10) |
| Requirements blocked on open decisions | 12 (see Section 16, status column) |
| Requirements without test case ID | 0 (all assigned proposed TC-* IDs) |

## 18.5 Change History

| **Version** | **Date** | **Author** | **Change Description** |
| --- | --- | --- | --- |
| 1.0 | December 2026 | Systems Analysis Team | Initial SRS — expansion of CC-FRS-v1.0. All 18 sections completed. All FRS requirements preserved. |

# Deliverable B: Requirements Change and Addition Register

This register provides a consolidated view of changes from CC-FRS-v1.0 to this SRS.

## B.1 FRS Requirements Preserved

All 73 original functional requirements (FR-PAT-01 through FR-SYN-05) and 5 non-functional requirements (NFR-PERF-01 through NFR-REL-01) have been preserved verbatim with original IDs. No requirement has been removed, simplified, or reworded.

## B.2 New SRS Requirements Added

68 new SRS-prefixed requirements have been added. These cover external interfaces (SRS-INT), security (SRS-SEC), error handling (SRS-ERR), deployment (SRS-DEP), constraints (SRS-CON), business rules (SRS-BRL), localisation (SRS-LOC), verification (SRS-VER), and non-functional attributes (SRS-PERF, SRS-REL, SRS-SCL, SRS-BAK, SRS-USE, SRS-MNT).

## B.3 Proposed Clarifications

27 requirements are marked [PROPOSED]. These are technically reasonable specifications recommended by the systems analysis team that have not yet received explicit Product Owner approval. They SHALL be reviewed at the next requirements review meeting before development proceeds.

## B.4 Conflicts Identified

No direct conflicts between requirements have been identified. The following potential tensions are flagged for Product Owner review:

- OD-04 (cloud scope): On-premises-only deployment vs. cloud backup capability — these are complementary but require an explicit scope decision.

- SRS-SEC-04 (cross-patient access restriction) vs. clinical emergency access: The recommended restriction means a Doctor cannot access a patient not on their queue. Emergency override procedures are not currently specified. Product Owner should confirm whether an emergency access mechanism is required (new requirement candidate).

- OD-01 (patient ID format) affects barcode format, QR size, and check-digit implementation in multiple modules. Resolution is critical-path.

## B.5 Open Decisions

10 open decisions (OD-01 through OD-10) are registered in Section 17. OD-01, OD-03, OD-06, and OD-07 are CRITICAL blockers that must be resolved before the sprints that depend on them begin.

CONFIDENTIAL – Santé Plus Polyclinic    Page  of
