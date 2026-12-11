ClinicCare – Functional Requirements Specification   |   Version 1.0 – DRAFT

**CLINICCARE**

**Functional Requirements Specification**

*Patient Management System*

Santé Plus Polyclinic · Bamenda, Cameroon

**Version 1.0 — BASELINE DRAFT**

*Subject to Product Owner and Stakeholder Approval*

Date: December 2026

# 1. Document Control

## 1.1 Document Identification

| **Attribute** | **Value** |
| --- | --- |
| Document Title | ClinicCare – Functional Requirements Specification |
| Project Name | ClinicCare – Patient Management System |
| Client | Santé Plus Polyclinic, Bamenda, Cameroon |
| Supplier | NovaCode Solutions |
| Document Version | 1.0 – Baseline Draft |
| Status | DRAFT – Subject to Product Owner and Stakeholder Approval |
| Date | December 2026 |
| Prepared by | Business Analysis and Requirements Engineering Team |
| Reviewed by | Technical Lead / Scrum Master – Pending |
| Approved by | Product Owner (Dr. Ngwa Mirabel) – Pending |

## 1.2 Revision History

| **Version** | **Date** | **Author** | **Change Description** |
| --- | --- | --- | --- |
| 0.1 | Nov 2026 | Requirements Team | Initial draft – requirements elicitation |
| 1.0 | Dec 2026 | Requirements Team | Baseline draft for stakeholder review |

## 1.3 Document Purpose

This Functional Requirements Specification (FRS) defines the complete functional and non-functional requirements for the ClinicCare Patient Management System. It serves as the authoritative reference for all development, testing, and acceptance activities.

This document is a baseline draft. It becomes binding only after formal approval by the Product Owner, Medical Director, and Technical Lead. All items marked as open decisions or assumptions must be resolved before the corresponding module enters development.

## 1.4 Intended Audience

| **Role** | **Purpose** |
| --- | --- |
| Product Owner / Medical Director | Approve requirements; resolve open decisions |
| Frontend Developers | Implement user interfaces per UI specifications |
| Backend Developers | Implement business logic and microservice APIs |
| Database Developers | Design and manage service-owned database schemas |
| API Developers | Define and implement inter-service contracts |
| Software Testers / QA | Derive test cases from acceptance criteria |
| System Architect | Validate architectural decisions against requirements |
| Scrum Master | Decompose requirements into sprint-ready backlog items |

**NOTE:** *This document does not constitute a final technical design. Technology choices, specific API URLs, event broker configurations, and database implementations are open decisions to be resolved by the development team and Product Owner.*

# 2. Introduction

## 2.1 Project Background

Santé Plus Polyclinic is a private, 45-bed health facility in Bamenda, Cameroon, serving approximately 180 outpatients daily across general consultation, maternity and antenatal care (ANC), laboratory, and pharmacy departments. All patient records are currently maintained on paper. Cardboard patient folders are stored in a central records room, and on busy mornings patients queue for up to two hours while clerks manually retrieve folders.

Five months ago the Medical Director, Dr. Ngwa Mirabel, contracted NovaCode Solutions—a four-person software firm in Bamenda—to develop ClinicCare. The contract value is 30 million XAF; 12 million has been paid. The project board has set a final deadline: ClinicCare must go live in at least the outpatient department within six months, or the contract will not be renewed.

## 2.2 Business Problem

The clinic currently suffers from the following operational problems:

- Lost and misfiled patient records causing clinical risk and patient delays.

- Laboratory results not reliably linked to patient records; doctors cannot retrieve previous results during consultation.

- Pharmacy stock managed on paper, leading to undetected stock-outs and expiry.

- Billing errors, including duplicate charges; no reliable financial reporting for management.

- No ability to compile monthly statistics for the District Health Service automatically.

- No offline capability: during power cuts (several per week), all digital operations cease and data is lost.

- No role-based access control; patient confidentiality cannot be enforced.

## 2.3 Project Objectives

1. Provide a centralized, searchable electronic patient registry accessible to all authorized clinical staff.

2. Digitize outpatient consultations with structured EMR capturing vital signs, diagnoses (ICD-10), and prescriptions.

3. Automate laboratory request and result workflows, linking results to the patient record and the requesting doctor.

4. Replace the paper-based pharmacy stock system with a unit-level dispensing and inventory management system.

5. Provide reliable, auditable billing supporting cash, MTN Mobile Money, Orange Money, and insurance.

6. Digitize maternity and antenatal care (ANC) workflows.

7. Provide management dashboards and automated reporting for the District Health Service.

8. Enforce role-based access control and maintain a complete audit trail of all sensitive data access.

9. Support designated offline operations and reliable data synchronization when connectivity is restored.

## 2.4 Product Vision

ClinicCare is a centralized, microservices-based healthcare information system that digitizes and integrates all outpatient operations of Santé Plus Polyclinic. It allows healthcare workers to manage patients, appointments, clinical consultations, laboratory investigations, pharmacy dispensing, billing, and maternity services through a secure, role-controlled, bilingual (English/French) platform that continues to operate during power or network outages.

## 2.5 Scope

### 2.5.1 In Scope

- Patient registration, search, and record management.

- Appointment scheduling and walk-in queue management with SMS notifications.

- Electronic medical records: consultations, vital signs, diagnoses, and prescriptions.

- Laboratory investigation requests and result management.

- Pharmacy dispensing (by unit), stock management, and expiry tracking.

- Billing, invoice generation, and payment recording (cash, mobile money, insurance).

- Maternity and ANC registration and visit tracking.

- Operational and financial reporting and management dashboards.

- Role-based access control, user management, and audit logging.

- Offline operation and synchronization for designated workflows.

### 2.5.2 Out of Scope (Current Release)

- Inpatient ward management (45 beds).

- Advanced imaging or diagnostic equipment integration.

- National health insurance portal integration (beyond basic claim capture).

- Patient-facing mobile application.

- Advanced analytics, predictive modelling, or AI-assisted diagnosis.

## 2.6 Expected Benefits

| **Benefit** | **Stakeholder** |
| --- | --- |
| Elimination of paper-based patient folder retrieval; patient wait times reduced. | Patients, Nursing staff |
| Complete, chronological clinical record available to the consulting doctor. | Doctors |
| Laboratory results electronically linked to patient records and requesting doctors. | Doctors, Lab staff |
| Pharmacy stock managed by unit with real-time depletion and expiry alerts. | Pharmacist |
| Accurate, tamper-resistant billing with full transaction history. | Finance / Administrator |
| Automated monthly statistics for the District Health Service. | Medical Director |
| Audit trail of all patient data access; enforceable role-based access control. | Medical Director, Regulator |
| Continuity of core operations during power or network interruptions. | All clinical staff |

## 2.7 Definitions and Abbreviations

| **Term / Abbreviation** | **Definition** |
| --- | --- |
| ANC | Antenatal Care |
| API | Application Programming Interface |
| CRUD | Create, Read, Update, Delete |
| EMR | Electronic Medical Record |
| FRS | Functional Requirements Specification |
| ICD-10 | International Classification of Diseases, 10th Revision |
| JWT | JSON Web Token (proposed authentication mechanism) |
| MoMo | Mobile Money (MTN or Orange) |
| MVP | Minimum Viable Product |
| NFR | Non-Functional Requirement |
| RBAC | Role-Based Access Control |
| REST | Representational State Transfer |
| SMS | Short Message Service |
| XAF | Central African CFA Franc |
| Patient Service | Microservice owning patient registration and identity data |
| Clinical Service | Microservice owning EMR consultations, diagnoses, and prescriptions |
| Billing Service | Microservice owning invoices, charges, and payment records |
| Identity Service | Microservice owning user accounts, roles, and authentication |
| Sync Service | Microservice owning offline transaction storage and synchronization |

# 3. System Overview

## 3.1 Overall System Functionality

ClinicCare is a distributed patient management system built on a microservices architecture. It provides a unified digital platform for all outpatient operations of Santé Plus Polyclinic. Frontend applications running on Android tablets and desktop computers communicate with backend microservices through a central API Gateway. Each microservice owns a clearly bounded business domain, its own database, and a documented API contract.

## 3.2 Major Modules

| **Module** | **Description** |
| --- | --- |
| Patient Management | Central patient registry: registration, unique ID, search, and record history. |
| Appointment & Queue Management | Scheduled appointments, walk-in queue numbers, and SMS reminders. |
| Clinical Management / EMR | Consultations, vital signs, ICD-10 diagnoses, prescriptions. |
| Laboratory Management | Lab requests from doctors, results entry and validation, result retrieval. |
| Pharmacy & Inventory | Medicine catalogue, unit-level dispensing, stock management, expiry tracking. |
| Billing & Payment | Invoicing, payment recording (cash, MoMo, insurance), receipts. |
| Maternity & ANC | Pregnant patient registration, ANC visit tracking, risk flags. |
| Reporting & Dashboard | Operational dashboards, clinical and financial reports, District Health statistics. |
| Identity, Access & Audit | Authentication, role management, permission enforcement, audit logging. |
| Offline & Synchronization | Local storage for offline operations, sync when connectivity returns. |

## 3.3 User Roles

| **Application Role** | **Description** |
| --- | --- |
| Admin | System administrator: manages users, roles, and system configuration. |
| Doctor | Creates consultations, diagnoses, prescriptions, and lab requests. |
| Nurse | Performs patient registration and triage, records vital signs, manages ANC visits. |
| Laboratory | Manages lab requests, enters results, and validates test reports. |
| Pharmacy | Views prescriptions, dispenses medicines, manages stock. |
| Cashier | Generates invoices, records payments, and prints receipts. |

## 3.4 Deployment Environment

- Primary deployment: local server hosted at the clinic premises.

- Client devices: low-cost Android tablets (clinical staff) and two desktop computers (reception, administration).

- Network: local area network; internet connectivity present but unreliable (several power cuts per week).

- No dependency on a cloud provider for core operations.

## 3.5 External Integrations

| **External System** | **Purpose** | **Status** |
| --- | --- | --- |
| SMS Provider | Appointment reminders; ANC reminders | Provider not yet confirmed |
| MTN Mobile Money | Patient payment processing | Integration details not yet confirmed |
| Orange Money | Patient payment processing | Integration details not yet confirmed |
| Insurance Provider(s) | Insurance claim submission and reconciliation | Workflow details not yet confirmed |
| District Health Service | Monthly statistical reporting | Reporting format not yet confirmed |

## 3.6 Architectural Overview

The system follows a microservices architecture pattern. Each service is independently deployable, owns its database, and communicates with other services either through synchronous REST APIs (for real-time queries) or asynchronous events (for workflows that do not require an immediate response). An API Gateway is the single entry point for all client requests, enforcing authentication and routing.

The following diagram illustrates the high-level microservices architecture:

**Architecture Diagram (Mermaid):**

```mermaid
graph TB
  FE["Frontend\nAndroid Tablets / Desktop"] --> GW
  GW["API Gateway\nAuth · Routing"]
  GW --> PAT[Patient Service]
  GW --> APT[Appointment Service]
  GW --> CLI[Clinical Service]
  GW --> LAB[Laboratory Service]
  GW --> PHA[Pharmacy Service]
  GW --> BIL[Billing Service]
  GW --> MAT[Maternity Service]
  GW --> IDN[Identity Service]
  GW --> REP[Reporting Service]
  GW --> SYN[Sync Service]
  IDN --> GW
  CLI -->|prescription.created| PHA
  CLI -->|labRequest.created| LAB
  BIL -->|payment.recorded| REP
  PAT -->|patient.registered| APT
  NOT[Notification Service] -.->|SMS| EXT[SMS Provider]
  BIL -.->|payment| EXT2[MoMo / Orange Money]
  SYN -.->|sync| ALL[All Services]
```

**NOTE:** *The Mermaid diagram above is provided as source for rendering in documentation tools. The architectural topology is proposed; infrastructure technology choices (message broker, service discovery) are open decisions.*

# 4. Stakeholder and User Role Analysis

## 4.1 Stakeholder Descriptions

| **Stakeholder** | **Role** | **Main Interest in ClinicCare** |
| --- | --- | --- |
| Dr. Ngwa Mirabel | Medical Director / Product Owner | Shorter queues; reliable records; contract delivery; monthly statistics. |
| Mr. Tabi Elvis | Administrator / Finance | Accurate billing; MoMo and insurance payments; revenue reporting. |
| Mrs. Mbah Grace | Nursing Supervisor | Fast patient registration; triage support; maternity follow-up. |
| Mr. Che Rodrigue | Head of Laboratory | Lab requests linked to patient records; timely result entry and validation. |
| Ms. Akwa Prudence | Pharmacist | Unit-level dispensing; stock alerts; expiry tracking. |
| Patients | End Users (indirect) | Short waits; SMS reminders; privacy of medical data. |
| District Health Service | Regulator / Data Recipient | Correct monthly health statistics in prescribed format. |
| NovaCode Solutions | Development Supplier | Deliver a working system; receive final payment. |
| System Administrator | Technical Operations | User account management; system configuration; backups. |

## 4.2 Application Role Definitions

| **Role** | **Module Access** | **Description** |
| --- | --- | --- |
| Admin | All modules (read/manage) | Creates and manages user accounts; assigns roles; views audit logs; manages system configuration. |
| Doctor | EMR, Lab, Pharmacy (prescribe), Billing (view), Reports (clinical) | Creates consultations, diagnoses, prescriptions, and lab requests. Reads patient history. |
| Nurse | Patient Mgmt, Appointments, EMR (vitals), Maternity, Billing (view) | Registers patients, records vital signs, manages ANC visits, updates queue status. |
| Laboratory | Laboratory, Patient (read), Billing (view) | Views lab requests, enters and validates results, accesses patient identification. |
| Pharmacy | Pharmacy, Clinical (read prescriptions), Billing (view) | Views prescriptions, dispenses medicines, manages stock and catalogue. |
| Cashier | Billing, Patient (read), Reports (financial) | Generates invoices, records payments, issues receipts, views financial reports. |

## 4.3 Role-Based Access Control Matrix

**NOTE:** *C = Create · R = Read · U = Update · D = Delete · A = Approve. Cells marked [PO] require Product Owner confirmation. Cells marked [Clinical] require clinical stakeholder sign-off.*

| **Role** | **Patient Mgmt** | **Appointments** | **EMR** | **Laboratory** | **Pharmacy** | **Billing** | **Reports** | **User Mgmt** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Doctor | R | R/U | CRU | CR | R (Rx) | R | R (Clin) | - |
| Nurse | CRU | CRU | R/U (vitals) | R | R | R | - | - |
| Laboratory | R | - | R | CRU/A | - | R | R (Lab) | - |
| Pharmacy | R | - | R (Rx) | R | CRUD | R | R (Pharm) | - |
| Cashier | R | R | - | - | - | CRU | R (Fin) | - |
| Admin | R | R | R [Clinical] | R | R | R | R | CRUD |

**⚠ OPEN DECISION:** *The exact read permissions for the Admin role on clinical records (EMR, ANC) must be confirmed by the Medical Director, balancing administrative oversight against patient confidentiality.*

# 5. Functional Requirements by Module

## 5.1 Module 1: Patient Management

### 5.1.1 Module Overview

The Patient Management module is the foundational module of ClinicCare. It maintains the central patient registry from which all other modules draw patient identity information. It is responsible for patient registration, unique patient ID generation, demographic data management, duplicate detection, and patient search and retrieval.

Without a reliable patient registry, all clinical, billing, and reporting functions are compromised. All other modules reference a patient by the unique identifier generated here.

### 5.1.2 Objectives

10. Provide a single, authoritative record for every patient at the clinic.

11. Generate a unique, permanent patient identifier for every registered patient.

12. Prevent duplicate patient registrations through intelligent detection.

13. Enable fast patient lookup by name, phone number, date of birth, or patient ID.

14. Maintain a longitudinal registration history enabling repeat visits to be linked.

### 5.1.3 Actors

- Primary: Nurse (registers patients, updates records).

- Secondary: Admin (may register patients; manages records); Doctor (read-only).

- System: Patient Service (data owner); Appointment Service (consumes patient ID); Clinical Service (consumes patient ID); Billing Service (consumes patient ID).

### 5.1.4 Preconditions

| **Operation** | **Precondition** |
| --- | --- |
| Register new patient | User is authenticated. User has Nurse or Admin role. |
| Update patient record | Patient record exists. User has Nurse or Admin role. |
| Search for patient | User is authenticated with any clinical role. |
| View patient history | Patient record exists. User is authenticated with appropriate role. |

### 5.1.5 Functional Requirements

| **Req. ID** | **Requirement Description** | **Actor** | **Priority** | **Acceptance Criteria** |
| --- | --- | --- | --- | --- |
| FR-PAT-01 | The system shall allow authenticated Nurse or Admin users to register new patients by capturing required demographic and contact information. | Nurse, Admin | Must Have | Given a Nurse submits a complete registration form, the system creates a patient record and displays a unique patient ID. |
| FR-PAT-02 | The system shall generate a unique, non-repeating, permanent patient identification number for every successfully registered patient. | System | Must Have | No two patients share the same patient ID. Patient ID format is confirmed and consistent. |
| FR-PAT-03 | The system shall capture mandatory demographic information: full name, date of birth, biological sex, and registration date. | Nurse, Admin | Must Have | Registration fails if any mandatory field is missing; a specific error message identifies the missing field. |
| FR-PAT-04 | The system shall capture optional contact information: phone number, residential address, and emergency contact name and phone. | Nurse, Admin | Should Have | Optional fields are stored when provided; absence does not prevent registration. |
| FR-PAT-05 | The system shall allow authenticated users to search for patients by patient ID, full name, phone number, or date of birth. | Nurse, Admin, Doctor, Cashier | Must Have | Search returns matching records within 3 seconds for a population of 50,000 records. |
| FR-PAT-06 | The system shall display a list of matching results when a search returns more than one record. | System | Must Have | Partial name search returns all records where the name contains the search string, up to a configurable maximum. |
| FR-PAT-07 | The system shall detect potential duplicate registrations when a new patient's name and date of birth match an existing record and display a warning to the registering user. | System | Must Have | Given an exact name and date of birth match, the system displays a duplication warning before allowing the registration to proceed. |
| FR-PAT-08 | The system shall allow the authorized user to override a duplicate warning and proceed with registration only after explicitly confirming the new patient is a distinct individual. | Nurse, Admin | Must Have | Overriding a duplicate warning requires a confirmation action; the event is recorded in the audit log. |
| FR-PAT-09 | The system shall allow authenticated Nurse or Admin users to update non-clinical patient information (name, contact details, address). | Nurse, Admin | Must Have | Updates are saved and reflected immediately; previous values are retained in an audit history. |
| FR-PAT-10 | The system shall display the patient's registration date, assigned patient ID, and visit history summary on the patient detail screen. | Nurse, Admin, Doctor | Should Have | Patient detail screen shows all historical visits associated with the patient ID. |
| FR-PAT-11 | The system shall prevent deletion of a patient record that has associated clinical, billing, or laboratory records. | System | Must Have | Attempting to delete an active patient record returns an error indicating associated records exist. |
| FR-PAT-12 | The system shall support offline registration of patients, storing the record locally until synchronization. | Nurse | Must Have | Patient registered offline is assigned a provisional ID; a permanent ID is assigned on sync. See Module 10. |

### 5.1.6 Use Cases

#### UC-PAT-01: Register New Patient

| **UC-PAT-01:** **Register New Patient** |  |
| --- | --- |
| **Use Case ID** | UC-PAT-01 |
| **Name** | Register New Patient |
| **Primary Actor** | Nurse |
| **Secondary Actors** | Patient Service, Identity Service, Notification Service (optional) |
| **Description** | A nurse registers a new patient presenting at the clinic for the first time, creating a permanent patient record and unique ID. |
| **Preconditions** | User is authenticated with Nurse or Admin role. Patient has not previously been registered (or duplicate has been confirmed). |
| **Trigger** | Nurse opens the patient registration form. |
| **Main Success Flow** | 1. Nurse opens the patient registration screen. 2. Nurse enters: full name, date of birth, biological sex, phone number, address, emergency contact. 3. Nurse submits the form. 4. System validates all mandatory fields are present and correctly formatted. 5. System searches for potential duplicates by name and date of birth. 6. No duplicate found: system generates a unique patient ID. 7. System saves the patient record. 8. System displays a registration confirmation with the patient ID. 9. System optionally prints or displays a QR card. |
| **Alternative Flows** | Alt-A (Duplicate detected): System displays duplicate warning with existing match details. Nurse confirms the patient is distinct, then proceeds. Event recorded in audit log. Alt-B (Offline mode): System stores registration locally with provisional ID; permanent ID assigned on synchronization. |
| **Exception Flows** | Exc-1 (Missing mandatory field): System highlights the missing field and prevents submission. Exc-2 (System unavailable): System displays an error; Nurse uses offline mode. Exc-3 (Duplicate confirmed as same person): Nurse selects the existing record instead of registering. |
| **Postconditions** | Patient record exists in the Patient Service database. Patient ID is unique and permanent. Audit log records the registration event with the registering user's identity. |

#### UC-PAT-02: Search for Existing Patient

| **UC-PAT-02:** **Search for Existing Patient** |  |
| --- | --- |
| **Use Case ID** | UC-PAT-02 |
| **Name** | Search for Existing Patient |
| **Primary Actor** | Nurse, Doctor, Cashier |
| **Secondary Actors** | Patient Service |
| **Description** | An authenticated user searches for a patient record using name, phone number, date of birth, or patient ID. |
| **Preconditions** | User is authenticated. At least one search criterion is entered. |
| **Trigger** | User enters a search term in the patient search field. |
| **Main Success Flow** | 1. User enters search criteria (patient ID, name, phone, or date of birth). 2. System queries the Patient Service. 3. System returns matching records. 4. User selects the correct record from the list. 5. System displays the patient detail screen. |
| **Alternative Flows** | Alt-A (Multiple results): System displays a list; user selects the correct match. Alt-B (No results): System displays 'No patients found' and allows the user to refine the search or register a new patient. |
| **Exception Flows** | Exc-1 (Invalid format): System displays format validation error without querying the backend. Exc-2 (System offline): System searches locally stored records (offline mode). |
| **Postconditions** | The correct patient record is displayed. The access event is recorded in the audit log. |

### 5.1.7 Business Rules

| **Rule ID** | **Business Rule** | **Status** |
| --- | --- | --- |
| BR-PAT-01 | Every patient must have a unique patient ID. The system must never assign the same ID to two patients. | Confirmed |
| BR-PAT-02 | Patient IDs are permanent and must never be reused, even if a patient record is archived. | Confirmed |
| BR-PAT-03 | A duplicate warning is mandatory when name and date of birth match exactly. The user may override with explicit confirmation. | Confirmed |
| BR-PAT-04 | Patient records cannot be physically deleted while clinical, billing, or laboratory records reference the patient ID. | Confirmed |
| BR-PAT-05 | Patient ID format (prefix, length, check digit) must be agreed with the Product Owner before implementation. | Open Decision |
| BR-PAT-06 | Offline-registered patients receive a provisional ID; the final ID is assigned on first synchronization. | Proposed – confirm with architect |

### 5.1.8 Data Requirements

| **Field** | **Description** | **Data Type** | **Mandatory** | **Validation Rules** |
| --- | --- | --- | --- | --- |
| patient_id | Unique permanent patient identifier | String | Yes | System-generated; unique; format TBD [Open Decision] |
| first_name | Patient's given name(s) | String (100) | Yes | Non-empty; letters, spaces, hyphens only |
| last_name | Patient's family name | String (100) | Yes | Non-empty; letters, spaces, hyphens only |
| date_of_birth | Patient's date of birth | Date (ISO 8601) | Yes | Must be in the past; not more than 120 years ago |
| sex | Biological sex | Enum (Male/Female/Other) | Yes | Must be one of the defined values [Clinical validation] |
| phone_number | Primary contact phone | String (20) | No | Cameroon phone format (MTN/Orange) if present |
| address | Residential address | String (500) | No | Free text |
| emergency_contact_name | Name of emergency contact | String (200) | No | Free text |
| emergency_contact_phone | Phone of emergency contact | String (20) | No | Phone format validation if present |
| registration_date | Date patient was first registered | DateTime | Yes | System-generated; not editable |
| registered_by | ID of user who performed registration | UUID | Yes | Foreign key to Identity Service (logical) |
| is_active | Whether the record is active or archived | Boolean | Yes | Default: true |

### 5.1.9 API and Integration Requirements

**NOTE:** *API contracts below are proposals. Final endpoints, authentication schemes, and versioning must be agreed by the development team.*

| **Operation** | **HTTP Method** | **Description** | **Consuming Services** |
| --- | --- | --- | --- |
| Register patient [PROPOSED: POST /patients] | POST | Create a new patient record. Returns patient_id. | Appointment, Clinical, Billing |
| Search patients [PROPOSED: GET /patients?q=] | GET | Search by name, phone, DOB, or ID. Returns list. | All services requiring patient lookup |
| Get patient by ID [PROPOSED: GET /patients/{id}] | GET | Return full patient record for a given ID. | Clinical, Lab, Pharmacy, Billing, Maternity |
| Update patient [PROPOSED: PUT /patients/{id}] | PUT | Update demographic/contact fields. | Patient Service only |

Events published by Patient Service:

- patient.registered — published when a new patient record is successfully created. Consumed by Appointment Service, Notification Service.

- patient.updated — published when demographic data is modified. Consumed by Reporting Service.

### 5.1.10 User Interface Requirements

- Patient Registration Screen: form with all required and optional fields; inline validation; duplicate warning dialog; submit and cancel buttons; accessible from main navigation.

- Patient Search Screen: search bar accepting any identifier; results list showing patient ID, name, DOB, and phone; row click navigates to patient detail.

- Patient Detail Screen: displays all patient fields; visit history summary; navigation buttons to current consultation, appointment, and billing; edit button (Nurse/Admin only).

- All text labels, field names, button labels, and error messages must be available in English and French.

- Duplicate warning dialog must clearly show the existing matching record and require deliberate confirmation to override.

### 5.1.11 Validation and Error Handling

| **Scenario** | **System Response** |
| --- | --- |
| Mandatory field missing on submission | Highlight the field; display specific error message; prevent submission. |
| Date of birth is in the future | Display 'Date of birth must be in the past'; prevent submission. |
| Duplicate name + DOB detected | Display duplicate warning with existing record details; require confirmation. |
| Patient ID not found on lookup | Display 'No patient found'; suggest alternative search terms. |
| Network unavailable during registration | Switch to offline mode; store locally; display offline indicator. |
| Database write failure | Display generic error; log the failure server-side; do not display internal details. |

### 5.1.12 Acceptance Criteria

- Given a Nurse submits a complete registration form with no duplicate match, the system creates a record and displays a unique patient ID within 2 seconds.

- Given a name and date of birth that exactly match an existing record, the system displays a duplicate warning before allowing registration to proceed.

- Given a patient search by name containing 'Fon', all patients whose first or last name contains 'Fon' are returned.

- Given a mandatory field is empty, the system prevents submission and identifies the missing field by name.

- Given the network is unavailable, the system stores the registration locally and assigns a provisional ID.

### 5.1.13 Dependencies

- Identity Service: user authentication and role verification.

- Sync Service: offline registration storage and synchronization.

- API Gateway: request routing and authentication enforcement.

**⚠ OPEN DECISION:** *Patient ID format (prefix, numeric length, check-digit algorithm) must be confirmed by the Product Owner before Patient Service development begins.*

### 5.1.14 Testing Requirements

- Unit: patient ID generation (uniqueness, format), duplicate detection algorithm, field validation logic.

- API: POST /patients with valid data; POST with missing fields; GET /patients search; GET /patients/{id} with valid and invalid IDs.

- Integration: patient registered → patient.registered event consumed by Appointment Service.

- Security: unauthenticated request returns 401; Cashier cannot create or update patient records.

- Offline: register a patient with no network; verify local storage; restore network; verify synchronization and permanent ID assignment.

- Performance: search returning results within 3 seconds for a dataset of 50,000 patients.

## 5.2 Module 2: Appointment and Queue Management

### 5.2.1 Module Overview

The Appointment and Queue Management module handles all patient scheduling and visit flow activities. It supports both scheduled appointments (booked in advance by clinic staff or over the phone) and walk-in patients who arrive without prior booking. The module generates queue numbers, manages queue status, and triggers SMS notifications to patients.

### 5.2.2 Objectives

15. Allow clinic staff to schedule, reschedule, and cancel patient appointments.

16. Generate queue numbers for walk-in patients and manage the daily waiting queue.

17. Send SMS appointment reminders to patients with confirmed phone numbers.

18. Provide real-time queue status visibility to clinical staff.

### 5.2.3 Actors

- Primary: Nurse (schedules appointments, manages queue).

- Secondary: Doctor (views own queue, updates consultation status); Admin (views and manages all appointments).

- System: Appointment Service; Patient Service (patient lookup); Notification Service (SMS delivery); Clinical Service (consultation started event).

### 5.2.4 Preconditions

| **Operation** | **Precondition** |
| --- | --- |
| Schedule appointment | Patient is registered (exists in Patient Service). User has Nurse or Admin role. |
| Generate queue number | Patient record exists or walk-in patient is registered. User has Nurse role. |
| Update queue status | Queue entry exists. User has Nurse or Doctor role for own queue. |
| Cancel appointment | Appointment exists and is in a cancellable status. User has Nurse or Admin role. |

### 5.2.5 Functional Requirements

| **Req. ID** | **Requirement Description** | **Actor** | **Priority** | **Acceptance Criteria** |
| --- | --- | --- | --- | --- |
| FR-APT-01 | The system shall allow authenticated Nurse users to schedule appointments for registered patients, specifying date, time, and reason for visit. | Nurse, Admin | Must Have | Appointment created; patient ID, date, time, and reason stored; confirmation displayed. |
| FR-APT-02 | The system shall validate that the requested appointment date is not in the past and does not conflict with an existing appointment for the same patient on the same date. | System | Must Have | Past-date selection is blocked; duplicate appointment warning is shown. |
| FR-APT-03 | The system shall allow authorized users to reschedule an existing appointment to a new date and time. | Nurse, Admin | Should Have | Rescheduled appointment shows new date and time; original date retained in history. |
| FR-APT-04 | The system shall allow authorized users to cancel an appointment, requiring a cancellation reason. | Nurse, Admin | Should Have | Cancelled appointment status changes to 'Cancelled'; reason recorded; SMS notification sent if phone available. |
| FR-APT-05 | The system shall generate a daily appointment schedule listing all patients booked for the current day, ordered by appointment time. | System | Must Have | Daily schedule is accessible to Nurse and Doctor roles; updates in real time as new appointments are added. |
| FR-APT-06 | The system shall generate a unique queue number for each walk-in patient or patient arriving for a scheduled appointment. | System | Must Have | Queue number is sequential per day; resets daily; displayed to the patient. |
| FR-APT-07 | The system shall display the current waiting queue to authorized Nurse and Doctor users, showing queue number, patient name, arrival time, and current status. | Nurse, Doctor | Must Have | Queue list is visible and refreshes without requiring a manual page reload. |
| FR-APT-08 | The system shall allow authorized Nurse users to update the status of a queue entry through the following states: Waiting → Called → In Consultation → Completed. | Nurse, Doctor | Must Have | Status transitions are valid only in the defined sequence; invalid transitions are blocked. |
| FR-APT-09 | The system shall allow a queue entry to be marked as Cancelled by an authorized Nurse. | Nurse | Should Have | Cancelled queue entries are removed from the active queue view but retained in daily history. |
| FR-APT-10 | The system shall send an SMS reminder to patients with a confirmed phone number 24 hours before a scheduled appointment. | System, Notification Service | Should Have | SMS is sent; delivery status is logged; failure is recorded without preventing the appointment. |
| FR-APT-11 | The system shall send an SMS notification to a patient when their queue number is called, if a phone number is available. | System, Notification Service | Could Have | SMS sent when status changes to 'Called'; logged. |

### 5.2.6 Use Cases

#### UC-APT-01: Schedule Patient Appointment

| **UC-APT-01:** **Schedule Patient Appointment** |  |
| --- | --- |
| **Use Case ID** | UC-APT-01 |
| **Name** | Schedule Patient Appointment |
| **Primary Actor** | Nurse |
| **Secondary Actors** | Patient Service, Appointment Service, Notification Service |
| **Description** | A nurse books an appointment for a registered patient for a specific future date and time. |
| **Preconditions** | Patient is registered. User is authenticated with Nurse or Admin role. |
| **Trigger** | Nurse selects 'Schedule Appointment' and searches for the patient. |
| **Main Success Flow** | 1. Nurse searches for and selects the patient. 2. Nurse selects the appointment date and time. 3. Nurse enters the reason for the visit. 4. System validates: date is in future; no conflicting appointment. 5. System creates the appointment record. 6. System displays confirmation. 7. System schedules SMS reminder for 24 hours before the appointment. |
| **Alternative Flows** | Alt-A (Past date selected): System rejects with 'Appointment date must be in the future'. Alt-B (Duplicate date/patient): System warns of existing appointment; Nurse confirms or reschedules. |
| **Exception Flows** | Exc-1 (Patient not found): Nurse registers the patient first. Exc-2 (SMS delivery fails): Appointment is created; SMS failure is logged. |
| **Postconditions** | Appointment record created. Queue-ready status set for appointment day. SMS reminder queued. |

#### UC-APT-02: Register Walk-in and Generate Queue Number

| **UC-APT-02:** **Register Walk-in and Issue Queue Number** |  |
| --- | --- |
| **Use Case ID** | UC-APT-02 |
| **Name** | Register Walk-in and Issue Queue Number |
| **Primary Actor** | Nurse |
| **Secondary Actors** | Patient Service, Appointment Service |
| **Description** | A patient arrives at the clinic without a prior appointment. A nurse finds the patient record and assigns a queue number. |
| **Preconditions** | User is authenticated with Nurse role. Patient record exists or is created. |
| **Trigger** | Patient arrives at reception. |
| **Main Success Flow** | 1. Nurse searches for the patient by name, phone, or ID. 2. Nurse selects the patient record. 3. Nurse selects 'Issue Queue Number'. 4. System generates the next sequential queue number for the day. 5. System creates a queue entry with status 'Waiting'. 6. System displays the queue number and estimated wait (if calculable). |
| **Alternative Flows** | Alt-A (New patient): Nurse registers the patient first (UC-PAT-01), then issues queue number. |
| **Exception Flows** | Exc-1 (System offline): Queue number is generated locally; synchronization occurs when connectivity is restored. |
| **Postconditions** | Queue entry created with status 'Waiting'. Queue number displayed. Daily queue updated. |

### 5.2.7 Business Rules

| **Rule ID** | **Business Rule** | **Status** |
| --- | --- | --- |
| BR-APT-01 | Queue numbers reset to 1 at the start of each calendar day. | Confirmed |
| BR-APT-02 | A patient may appear on the queue only once per day per department. [To be confirmed per department type] | Proposed |
| BR-APT-03 | Queue status transitions must follow the defined sequence: Waiting → Called → In Consultation → Completed. No backward transitions. | Confirmed |
| BR-APT-04 | SMS reminders are only sent to patients who have provided a valid phone number. Missing phone number is not an error. | Confirmed |
| BR-APT-05 | Cancelled appointments are retained for audit and reporting purposes and must not be physically deleted. | Confirmed |

### 5.2.8 Data Requirements

| **Field** | **Description** | **Data Type** | **Mandatory** | **Validation Rules** |
| --- | --- | --- | --- | --- |
| appointment_id | Unique appointment identifier | UUID | Yes | System-generated |
| patient_id | Reference to Patient Service | String | Yes | Must exist in Patient Service |
| appointment_date | Scheduled date | Date | Yes | Must not be in the past |
| appointment_time | Scheduled time | Time | Yes | Format HH:MM 24h |
| reason | Clinical reason for visit | String (500) | No | Free text |
| status | Appointment status | Enum | Yes | Scheduled / Arrived / Completed / Cancelled / No-show |
| queue_number | Daily sequential queue number | Integer | Yes (if walked in or arrived) | Positive integer; unique per day |
| queue_status | Current queue status | Enum | Yes | Waiting / Called / In Consultation / Completed / Cancelled |
| arrived_at | Time patient checked in | DateTime | No | System-generated on check-in |
| completed_at | Time consultation completed | DateTime | No | System-generated on completion |
| created_by | User who created the entry | UUID | Yes | Foreign key to Identity Service |

### 5.2.9 API and Integration Requirements

**NOTE:** *Contracts are proposals pending team agreement.*

| **Operation** | **Method** | **Description** | **Consuming Services** |
| --- | --- | --- | --- |
| Create appointment [PROPOSED: POST /appointments] | POST | Creates a scheduled appointment. | Notification Service |
| Get daily schedule [PROPOSED: GET /appointments/schedule?date=] | GET | Returns all appointments for a given date. | Frontend, Reporting |
| Issue queue number [PROPOSED: POST /queue] | POST | Creates a queue entry and returns queue number. | Frontend |
| Get queue [PROPOSED: GET /queue?date=] | GET | Returns the current day's queue with statuses. | Frontend (Nurse, Doctor views) |
| Update queue status [PROPOSED: PATCH /queue/{id}/status] | PATCH | Advances queue entry to next status. | Clinical Service |

Events published:

- appointment.scheduled — patient ID, appointment date/time. Consumed by Notification Service.

- appointment.cancelled — Consumed by Notification Service.

- queue.called — patient ID, queue number. Consumed by Notification Service (SMS).

- queue.consultation_started — Consumed by Clinical Service.

### 5.2.10 User Interface Requirements

- Appointment Scheduling Screen: patient search; date/time picker; reason field; submit/cancel buttons.

- Daily Queue Screen: auto-refreshing list of queue entries; colour-coded by status; call next / mark in consultation / mark completed actions.

- Appointment Calendar View: view by day; show appointment count per day; click to drill into daily schedule.

- All text in English and French.

### 5.2.11 Validation and Error Handling

| **Scenario** | **Response** |
| --- | --- |
| Appointment date in past | Block submission; display 'Date must be in the future'. |
| Patient not found when scheduling | Display search results prompt; offer to register new patient. |
| Invalid queue status transition | Block action; display current status and valid next states. |
| SMS delivery failure | Log failure; do not block appointment creation; display warning to user. |

### 5.2.12 Acceptance Criteria

- Given a Nurse schedules an appointment for a future date, the appointment appears in the daily schedule for that date.

- Given a walk-in patient checks in, the system assigns the next available queue number and sets status to 'Waiting'.

- Given a queue number transitions to 'Called', an SMS is dispatched to the patient's phone if a phone number exists.

- Given a status is set to 'In Consultation', it cannot be reverted to 'Waiting'.

### 5.2.13 Dependencies

- Patient Service: patient lookup and ID.

- Notification Service: SMS dispatch.

- Identity Service: user authentication.

**⚠ OPEN DECISION:** *Queue SMS trigger policy (time-based vs. status-based) and SMS provider must be confirmed before Notification Service implementation.*

### 5.2.14 Testing Requirements

- Unit: queue number generation and daily reset; status transition validation.

- API: POST /appointments; GET /appointments/schedule; POST /queue; PATCH /queue/{id}/status (valid and invalid transitions).

- Integration: queue.called event → SMS dispatch by Notification Service.

- Offline: queue number generated while offline; synchronized on reconnection.

## 5.3 Module 3: Clinical Management / Electronic Medical Records (EMR)

### 5.3.1 Module Overview

The Clinical Management module digitizes all aspects of the doctor–patient consultation. It enables doctors to access a patient's complete medical history, record clinical observations, vital signs, diagnoses (using ICD-10 codes), and issue prescriptions and laboratory investigation requests. All clinical records are protected and accessible only to authorized clinical personnel.

### 5.3.2 Objectives

19. Provide doctors with instant access to a patient's complete chronological medical history.

20. Capture structured consultation records including vital signs, presenting complaints, diagnoses, and clinical notes.

21. Support ICD-10 diagnosis coding for clinical accuracy and reporting.

22. Enable doctors to issue prescriptions consumed by the Pharmacy module.

23. Enable doctors to issue laboratory requests consumed by the Laboratory module.

24. Protect clinical records against unauthorized access and modification.

### 5.3.3 Actors

- Primary: Doctor (creates consultations, diagnoses, prescriptions, lab requests).

- Secondary: Nurse (records vital signs, updates triage information).

- Consumers: Pharmacy Service (reads prescriptions); Laboratory Service (reads lab requests); Billing Service (reads consultation charges); Reporting Service.

### 5.3.4 Preconditions

| **Operation** | **Precondition** |
| --- | --- |
| Start consultation | Patient has an active queue entry with status 'Called' or 'In Consultation'. Doctor is authenticated. |
| Record vital signs | Consultation is open. User has Nurse or Doctor role. |
| Record diagnosis | Consultation is open. User has Doctor role. |
| Issue prescription | Consultation is open. Doctor is authenticated. |
| Issue lab request | Consultation is open. Doctor is authenticated. |
| View medical history | Patient record exists. User is authenticated with Doctor or Nurse role. |

### 5.3.5 Functional Requirements

| **Req. ID** | **Requirement Description** | **Actor** | **Priority** | **Acceptance Criteria** |
| --- | --- | --- | --- | --- |
| FR-EMR-01 | The system shall allow authenticated Doctor users to retrieve and view the complete chronological consultation history for any registered patient. | Doctor | Must Have | Doctor can view all prior consultations, diagnoses, and prescriptions for a selected patient. |
| FR-EMR-02 | The system shall allow an authenticated Doctor to open a new consultation record for a patient who is currently in the queue with status 'Called' or 'In Consultation'. | Doctor | Must Have | New consultation record is linked to patient ID and timestamped with the current date and time. |
| FR-EMR-03 | The system shall allow an authenticated Nurse or Doctor to record vital signs within an open consultation, including at minimum: blood pressure, pulse rate, temperature, respiratory rate, and weight. | Nurse, Doctor | Must Have | Vital signs stored with values and units; ranges and units require clinical validation [Clinical]. |
| FR-EMR-04 | The system shall allow an authenticated Doctor to record the patient's presenting complaints as free text. | Doctor | Must Have | Presenting complaint stored and displayed in consultation record. |
| FR-EMR-05 | The system shall allow an authenticated Doctor to record clinical observations and examination findings as free text or structured data. | Doctor | Must Have | Observations stored and displayed in consultation record. |
| FR-EMR-06 | The system shall allow an authenticated Doctor to record one or more diagnoses, associating each with an ICD-10 code selected from a searchable code list. | Doctor | Must Have | At least one diagnosis with ICD-10 code can be recorded; free-text description allowed in addition to code. |
| FR-EMR-07 | The system shall provide an ICD-10 code search capability allowing doctors to search by description keyword or code prefix. | Doctor | Must Have | Doctor enters at least 3 characters; matching codes and descriptions are displayed. |
| FR-EMR-08 | The system shall allow an authenticated Doctor to create a prescription within a consultation, specifying one or more medicines with dose, frequency, duration, and optional instructions. | Doctor | Must Have | Prescription created; published as prescription.created event consumed by Pharmacy Service. |
| FR-EMR-09 | The system shall allow an authenticated Doctor to issue one or more laboratory investigation requests within a consultation. | Doctor | Must Have | Lab request created; published as labRequest.created event consumed by Laboratory Service. |
| FR-EMR-10 | The system shall display validated laboratory results associated with the current patient within the consultation view, allowing the doctor to review them without leaving the consultation. | Doctor | Must Have | Lab results from Laboratory Service are visible in the consultation screen for the same patient. |
| FR-EMR-11 | The system shall allow an authenticated Doctor to add clinical notes (free text) to a consultation at any point during the consultation. | Doctor | Should Have | Clinical notes stored and displayed in consultation record. |
| FR-EMR-12 | The system shall prevent non-Doctor users from recording diagnoses or creating prescriptions. | System | Must Have | Role enforcement: 403 Forbidden returned for non-Doctor users attempting diagnosis or prescription creation. |
| FR-EMR-13 | The system shall maintain each consultation record as an immutable or append-only record after the consultation is finalized by the Doctor. | System | Must Have [PO/Clinical] | Finalized consultation record cannot be modified; addendum mechanism TBD [Open Decision]. |
| FR-EMR-14 | The system shall associate each consultation record with the unique IDs of the consulting doctor, the patient, and the date and time of consultation. | System | Must Have | Consultation record contains patient_id, doctor_id, start_time, end_time. |

### 5.3.6 Use Cases

#### UC-EMR-01: Conduct Patient Consultation

| **UC-EMR-01:** **Conduct Patient Consultation** |  |
| --- | --- |
| **Use Case ID** | UC-EMR-01 |
| **Name** | Conduct Patient Consultation |
| **Primary Actor** | Doctor |
| **Secondary Actors** | Patient Service, Clinical Service, Laboratory Service, Pharmacy Service, Billing Service |
| **Description** | A doctor opens a consultation for a queued patient, reviews history, records vitals, diagnosis, and issues orders. |
| **Preconditions** | Patient is in the queue with status 'Called'. Doctor is authenticated. |
| **Trigger** | Doctor selects the next patient from the queue. |
| **Main Success Flow** | 1. Doctor selects patient from queue. 2. System retrieves patient demographics and consultation history. 3. Doctor reviews prior consultations, diagnoses, and lab results. 4. Nurse records vital signs (or Doctor records them). 5. Doctor enters presenting complaints and clinical observations. 6. Doctor searches for and selects ICD-10 diagnosis code(s). 7. Doctor optionally creates a prescription. 8. Doctor optionally issues a laboratory request. 9. Doctor adds clinical notes. 10. Doctor finalizes the consultation. 11. System marks queue entry as 'Completed'. 12. System publishes consultation.completed event. |
| **Alternative Flows** | Alt-A (No prior history): System displays 'No prior consultations' message. Alt-B (Lab results available from prior request): System displays results in the consultation view. |
| **Exception Flows** | Exc-1 (ICD-10 search returns no results): Doctor may enter diagnosis as free text pending code lookup. Exc-2 (Pharmacy service unavailable): Prescription is stored locally; synchronization pending. |
| **Postconditions** | Consultation record is immutable. Prescription event published to Pharmacy Service. Lab request event published to Laboratory Service. Billing event published. Queue entry marked Completed. |

### 5.3.7 Business Rules

| **Rule ID** | **Business Rule** | **Status** |
| --- | --- | --- |
| BR-EMR-01 | Only a Doctor may create or finalize a consultation record. | Confirmed |
| BR-EMR-02 | Only a Doctor may issue prescriptions and laboratory requests. | Confirmed |
| BR-EMR-03 | A consultation must be associated with a registered patient (patient_id must exist in Patient Service). | Confirmed |
| BR-EMR-04 | After finalization, a consultation record may not be modified. An addendum mechanism may be provided but the original record must be preserved. | Open Decision – requires PO/Clinical sign-off |
| BR-EMR-05 | Every access to a patient's clinical record must be recorded in the audit log. | Confirmed |
| BR-EMR-06 | ICD-10 version and code list to be used must be confirmed by the clinical team. | Open Decision |

### 5.3.8 Data Requirements

| **Field** | **Description** | **Data Type** | **Mandatory** | **Validation Rules** |
| --- | --- | --- | --- | --- |
| consultation_id | Unique consultation identifier | UUID | Yes | System-generated |
| patient_id | Patient being consulted | String | Yes | Must exist in Patient Service |
| doctor_id | Doctor conducting consultation | UUID | Yes | Must exist in Identity Service |
| start_time | Consultation start timestamp | DateTime | Yes | System-generated |
| end_time | Consultation end timestamp | DateTime | No | Set on finalization |
| presenting_complaint | Patient's reported symptoms | Text | No | Free text |
| vitals_bp | Blood pressure (systolic/diastolic) | String | No | Format: NNN/NNN mmHg [Clinical validation] |
| vitals_pulse | Pulse rate (bpm) | Integer | No | Clinical range validation required [Clinical] |
| vitals_temperature | Body temperature | Decimal | No | Unit: °C. Range [Clinical] |
| vitals_weight | Patient weight (kg) | Decimal | No | Clinical range validation required [Clinical] |
| diagnoses | List of ICD-10 diagnosis codes + descriptions | JSON Array | No | Each entry: icd10_code, description, type (primary/secondary) |
| clinical_notes | Doctor's clinical notes | Text | No | Free text |
| is_finalized | Whether consultation is closed | Boolean | Yes | Default: false. Once true, record is immutable. |
| prescription_id | Reference to issued prescription (if any) | UUID | No | FK to Pharmacy Service |
| lab_request_ids | References to issued lab requests | UUID[] | No | FK to Laboratory Service |

### 5.3.9 API and Integration Requirements

| **Operation** | **Method** | **Description** | **Consuming Services** |
| --- | --- | --- | --- |
| Get patient consultations [PROPOSED: GET /consultations?patient_id=] | GET | Return all consultations for a patient. | Frontend (Doctor view) |
| Create consultation [PROPOSED: POST /consultations] | POST | Start a new consultation. | Frontend |
| Update consultation [PROPOSED: PUT /consultations/{id}] | PUT | Add vitals, notes, diagnoses. | Frontend |
| Finalize consultation [PROPOSED: POST /consultations/{id}/finalize] | POST | Lock the record. | Frontend |
| Create prescription [PROPOSED: POST /prescriptions] | POST | Create a prescription. | Pharmacy Service |
| Create lab request [PROPOSED: POST /lab-requests] | POST | Create a lab request. | Laboratory Service |

Events published:

- prescription.created — Consumed by Pharmacy Service.

- labRequest.created — Consumed by Laboratory Service.

- consultation.completed — Consumed by Billing Service, Reporting Service.

### 5.3.10 User Interface Requirements

- Consultation Screen: patient header (ID, name, DOB, photo if available); prior visit summary; vital signs entry panel; presenting complaints text area; ICD-10 search and selection; prescription form; lab request form; clinical notes; finalize button.

- Medical History Screen: chronological list of consultations; click to expand any consultation; show diagnoses, vitals, prescriptions, and lab results.

- ICD-10 Search Widget: type-ahead search by description or code; display code, description, category; select to add to consultation.

- Prescription Form: add rows for medicine name, dose, frequency, duration, instructions; supports multiple items.

### 5.3.11 Validation and Error Handling

| **Scenario** | **Response** |
| --- | --- |
| Consultation opened without an active queue entry | Block; display 'Patient must be in queue to start consultation'. |
| Non-Doctor attempts to record diagnosis | Return 403 Forbidden; display 'You do not have permission to record diagnoses'. |
| Attempt to modify finalized consultation | Return 409 Conflict; display 'This consultation has been finalized and cannot be modified'. |
| ICD-10 code not found | Allow free-text entry; flag for clinical validation. |
| Pharmacy Service unavailable on prescription creation | Store locally; display sync indicator; retry on reconnection. |

### 5.3.12 Acceptance Criteria

- Given a Doctor selects an ICD-10 keyword 'malaria', at least one matching ICD-10 code is returned.

- Given a Doctor finalizes a consultation, subsequent edit attempts return an error.

- Given a prescription is created, the Pharmacy Service receives a prescription.created event within 5 seconds.

- Given a non-Doctor user attempts to create a diagnosis, the system returns 403 Forbidden.

### 5.3.13 Dependencies

- Patient Service: patient lookup and ID validation.

- Identity Service: role-based access control.

- Laboratory Service: lab result retrieval.

- Pharmacy Service: prescription consumption.

- Billing Service: consultation charge trigger.

**⚠ OPEN DECISION:** *Can a finalized consultation be amended? If so, what is the amendment process and who may approve it?*

**⚠ OPEN DECISION:** *Which version of ICD-10 will be deployed? Who is responsible for maintaining the code list?*

### 5.3.14 Testing Requirements

- Unit: ICD-10 search, prescription creation, finalization immutability enforcement.

- API: Create consultation; update vitals; finalize; attempt modification of finalized record; role-based access enforcement.

- Integration: prescription.created event consumed by Pharmacy Service; labRequest.created consumed by Laboratory Service.

- Security: non-Doctor role cannot create diagnoses or prescriptions.

## 5.4 Module 4: Laboratory Management

### 5.4.1 Module Overview

The Laboratory Management module digitizes laboratory investigation workflows. Doctors issue investigation requests from the Clinical module; laboratory personnel receive, process, and enter results; validated results are made available to the requesting doctor. The module maintains a complete, traceable history of all laboratory investigations per patient.

### 5.4.2 Objectives

25. Provide laboratory staff with a digital worklist of pending investigation requests.

26. Enable structured result entry with validation.

27. Ensure results are linked to the correct patient and requesting doctor.

28. Control result visibility—only validated results are made available to clinical staff.

### 5.4.3 Actors

- Primary: Laboratory personnel (receives requests, enters and validates results).

- Secondary: Doctor (issues requests, views validated results); Admin (views laboratory reports).

- System: Clinical Service (source of requests); Billing Service (receives lab charge events); Reporting Service.

### 5.4.4 Preconditions

| **Operation** | **Precondition** |
| --- | --- |
| View lab request | Lab request exists. User has Laboratory role. |
| Enter test results | Lab request status is 'Pending'. User has Laboratory role. |
| Validate results | Results have been entered. User has Laboratory role (or Senior Lab role [Open Decision]). |
| Doctor views results | Results are validated. Doctor is authenticated. |

### 5.4.5 Functional Requirements

| **Req. ID** | **Requirement Description** | **Actor** | **Priority** | **Acceptance Criteria** |
| --- | --- | --- | --- | --- |
| FR-LAB-01 | The system shall display a worklist of pending laboratory investigation requests to authenticated Laboratory personnel, ordered by request time. | Laboratory | Must Have | Worklist shows all pending requests; updates within 30 seconds of a new request. |
| FR-LAB-02 | The system shall display for each laboratory request: patient name, patient ID, requesting doctor, test name, and request timestamp. | Laboratory | Must Have | All specified fields visible in the worklist. |
| FR-LAB-03 | The system shall allow authorized Laboratory personnel to update the status of a lab request (Pending → In Progress → Results Entered → Validated). | Laboratory | Must Have | Status transitions are enforced; backward transitions are blocked. |
| FR-LAB-04 | The system shall allow authorized Laboratory personnel to enter structured test results, including one or more result values with units and reference ranges. | Laboratory | Must Have | Results stored with values, units, and reference ranges per test type. Reference ranges require clinical validation [Clinical]. |
| FR-LAB-05 | The system shall allow authorized Laboratory personnel to validate entered results, changing the status to 'Validated' and making them available to the requesting doctor. | Laboratory | Must Have | Only validated results are visible to Doctor role. |
| FR-LAB-06 | The system shall associate every result entry with the laboratory personnel user ID and timestamp of entry. | System | Must Have | result_entered_by and result_entered_at are stored and non-editable after save. |
| FR-LAB-07 | The system shall notify the requesting doctor (via in-app notification or flag) when laboratory results for their patient are validated. | System, Notification Service | Should Have | Doctor receives notification within 60 seconds of validation. |
| FR-LAB-08 | The system shall maintain a complete history of all laboratory investigations per patient, accessible to authorized clinical staff. | Doctor, Laboratory | Must Have | All historical lab requests and results for a patient are retrievable. |
| FR-LAB-09 | The system shall allow authorized Laboratory personnel to flag abnormal results, automatically highlighting values outside reference range. | Laboratory, System | Should Have | Values outside reference range are flagged visually; flag stored in result record. |
| FR-LAB-10 | The system shall prevent modification of validated laboratory results. An amendment workflow requiring authorization must be provided. | System | Must Have [PO] | Validated result cannot be edited; amendment process TBD [Open Decision]. |

### 5.4.6 Use Cases

#### UC-LAB-01: Process Laboratory Investigation

| **UC-LAB-01:** **Process Laboratory Investigation** |  |
| --- | --- |
| **Use Case ID** | UC-LAB-01 |
| **Name** | Process Laboratory Investigation |
| **Primary Actor** | Laboratory Personnel |
| **Secondary Actors** | Clinical Service, Laboratory Service, Notification Service, Billing Service |
| **Description** | A laboratory staff member receives a request, performs the investigation, enters and validates results. |
| **Preconditions** | Lab request exists with status 'Pending'. User is authenticated with Laboratory role. |
| **Trigger** | Laboratory staff opens the pending worklist. |
| **Main Success Flow** | 1. Lab staff views the pending worklist. 2. Lab staff selects a request and updates status to 'In Progress'. 3. Lab staff performs the physical investigation. 4. Lab staff enters result values, units, and reference ranges. 5. System flags any values outside reference range. 6. Lab staff validates the results. 7. System changes status to 'Validated'. 8. System sends in-app notification to requesting doctor. 9. System publishes lab.results.validated event to Billing Service. |
| **Alternative Flows** | Alt-A (Result requires senior review): Lab staff marks result as 'Pending Validation'; senior validates separately [Open Decision on who can validate]. |
| **Exception Flows** | Exc-1 (Missing mandatory result fields): System blocks validation and highlights missing fields. Exc-2 (System offline): Results stored locally; published on reconnection. |
| **Postconditions** | Result status is 'Validated'. Result is accessible to the requesting doctor. Billing event published. |

### 5.4.7 Business Rules

| **Rule ID** | **Business Rule** | **Status** |
| --- | --- | --- |
| BR-LAB-01 | Only validated results are visible to Doctor users. | Confirmed |
| BR-LAB-02 | Lab request status must transition forward only: Pending → In Progress → Results Entered → Validated. | Confirmed |
| BR-LAB-03 | Every result entry must record the user who entered it and the timestamp. | Confirmed |
| BR-LAB-04 | Validated results may not be modified. An amendment process requiring explicit authorization must be defined. | Open Decision – who may authorize amendments? |
| BR-LAB-05 | Reference ranges used for flagging are clinically validated values agreed by the medical team. | Open Decision – clinical team to supply reference ranges |

### 5.4.8 Data Requirements

| **Field** | **Description** | **Data Type** | **Mandatory** | **Validation Rules** |
| --- | --- | --- | --- | --- |
| lab_request_id | Unique lab request identifier | UUID | Yes | System-generated |
| patient_id | Patient associated with the request | String | Yes | Must exist in Patient Service |
| consultation_id | Consultation that generated the request | UUID | Yes | Must exist in Clinical Service |
| doctor_id | Requesting doctor | UUID | Yes | Must exist in Identity Service |
| test_name | Name of the investigation | String (200) | Yes | From test catalogue or free text |
| test_category | Type of test (e.g., haematology, biochemistry) | String (100) | No | Test catalogue reference |
| status | Current request status | Enum | Yes | Pending / In Progress / Results Entered / Validated / Cancelled |
| result_values | Structured result values | JSON Array | No | Each: parameter, value, unit, reference_range, is_abnormal |
| result_entered_by | Lab staff user ID | UUID | No | Set on result entry; immutable |
| result_entered_at | Timestamp of result entry | DateTime | No | System-generated |
| validated_by | Lab staff user ID who validated | UUID | No | Set on validation; immutable |
| validated_at | Timestamp of validation | DateTime | No | System-generated |
| notes | Additional comments | Text | No | Free text |

### 5.4.9 API and Integration Requirements

| **Operation** | **Method** | **Description** | **Consuming Services** |
| --- | --- | --- | --- |
| Get worklist [PROPOSED: GET /lab-requests?status=pending] | GET | Returns pending requests for lab staff. | Frontend (Lab) |
| Update status [PROPOSED: PATCH /lab-requests/{id}/status] | PATCH | Advances request status. | Frontend |
| Enter results [PROPOSED: PUT /lab-requests/{id}/results] | PUT | Store result values. | Frontend |
| Validate results [PROPOSED: POST /lab-requests/{id}/validate] | POST | Mark results as validated. | Frontend |
| Get patient lab history [PROPOSED: GET /lab-requests?patient_id=] | GET | Return all lab records for patient. | Clinical Service, Frontend (Doctor) |

Events:

- labRequest.created — from Clinical Service, consumed by Laboratory Service.

- lab.results.validated — from Laboratory Service, consumed by Clinical Service (notification), Billing Service, Reporting Service.

### 5.4.10 User Interface Requirements

- Lab Worklist Screen: filterable list of pending requests; status badges; click to open request detail.

- Result Entry Screen: request details header; result entry form with parameter name, value, unit, reference range; submit and validate buttons; abnormal value highlight.

- Lab History Screen (Doctor view): patient-specific history list; click to view full results.

### 5.4.11 Validation and Error Handling

| **Scenario** | **Response** |
| --- | --- |
| Missing mandatory result field on validation attempt | Block validation; highlight missing fields. |
| Attempt to validate without entering results | Block; display 'Results must be entered before validation'. |
| Doctor attempts to view unvalidated results | Return 403; display 'Results are pending validation'. |
| Attempt to modify validated result | Return 409; display amendment process information. |

### 5.4.12 Acceptance Criteria

- Given a lab request is created by a Doctor, it appears in the lab worklist within 30 seconds.

- Given results are validated, the requesting Doctor receives a notification.

- Given a Doctor attempts to view unvalidated results, the system returns a 'pending validation' message.

- Given a lab staff member enters a value outside the reference range, it is flagged visually.

### 5.4.13 Dependencies

- Clinical Service: lab requests originate from consultations.

- Billing Service: consumes lab.results.validated to generate charges.

**⚠ OPEN DECISION:** *Who may validate laboratory results? Only the entering technician, or a senior/supervising laboratory officer?*

**⚠ OPEN DECISION:** *Will a standard test catalogue be pre-loaded, or will tests be created by laboratory staff? Who maintains it?*

### 5.4.14 Testing Requirements

- Unit: status transition enforcement; abnormal value flagging algorithm.

- API: worklist retrieval; result entry; validation; role-based access.

- Integration: labRequest.created from Clinical Service; lab.results.validated to Billing Service.

- Security: non-Laboratory user cannot enter or validate results.

## 5.5 Module 5: Pharmacy and Inventory Management

### 5.5.1 Module Overview

The Pharmacy module replaces the incorrectly built stock-by-box system with a unit-level medicine management system. It manages the medicine catalogue, tracks stock by dispensing unit, processes prescriptions from the Clinical module, records dispensing events, and raises alerts for low stock and near-expiry items.

### 5.5.2 Objectives

29. Manage the complete medicine catalogue with unit-level stock quantities.

30. Receive prescriptions from the Clinical module and enable dispensing against them.

31. Deduct stock accurately upon dispensing completion.

32. Track medicine expiry dates and alert pharmacy staff.

33. Raise low-stock alerts to prevent stock-outs.

### 5.5.3 Actors

- Primary: Pharmacist (manages catalogue, dispenses medicines, manages stock).

- Secondary: Admin (manages catalogue and stock in Pharmacist's absence).

- System: Clinical Service (source of prescriptions); Billing Service (receives dispensing charges); Reporting Service.

### 5.5.4 Preconditions

| **Operation** | **Precondition** |
| --- | --- |
| View prescription | Prescription created by Doctor. User has Pharmacy role. |
| Dispense medicine | Prescription exists; medicine in stock; stock quantity ≥ dispensing quantity. User has Pharmacy role. |
| Register new medicine | User has Pharmacy or Admin role. |
| Adjust stock | Medicine exists in catalogue. User has Pharmacy or Admin role. |

### 5.5.5 Functional Requirements

| **Req. ID** | **Requirement Description** | **Actor** | **Priority** | **Acceptance Criteria** |
| --- | --- | --- | --- | --- |
| FR-PHA-01 | The system shall allow authenticated Pharmacy or Admin users to register medicines in the catalogue, specifying name, generic name, unit of dispensing, unit of purchase, and standard charge. | Pharmacy, Admin | Must Have | Medicine created; searchable by name and generic name. |
| FR-PHA-02 | The system shall maintain a real-time stock quantity for each medicine at the unit-of-dispensing level. | System | Must Have | Stock quantity reflects all recorded dispensing and stock additions. |
| FR-PHA-03 | The system shall display a list of pending prescriptions to authenticated Pharmacy personnel, ordered by prescription time. | Pharmacy | Must Have | Pending prescriptions visible in worklist; show patient name, medicine(s), dose. |
| FR-PHA-04 | The system shall allow an authenticated Pharmacist to dispense a prescription, recording the quantity dispensed per medicine item. | Pharmacy | Must Have | Dispensing recorded; stock deducted; dispensing.completed event published. |
| FR-PHA-05 | The system shall prevent dispensing of a medicine if the requested quantity exceeds the available stock, displaying the current stock level. | System | Must Have | Dispensing blocked; current stock level displayed; Pharmacist notified. |
| FR-PHA-06 | The system shall deduct the dispensed quantity from stock only after the dispensing transaction is successfully recorded, preventing partial deductions. | System | Must Have | Stock deduction is atomic with dispensing record creation. |
| FR-PHA-07 | The system shall allow partial dispensing of a prescription item when insufficient stock is available, recording the quantity dispensed and the outstanding quantity. | Pharmacy | Should Have [PO] | Partial dispensing stored; outstanding balance visible for follow-up. [Open Decision – confirm with PO] |
| FR-PHA-08 | The system shall track expiry dates for each medicine stock batch and display medicines expiring within a configurable number of days. | System, Pharmacy | Must Have | Expiry alerts displayed for medicines within configured threshold (default 30 days [Open Decision]). |
| FR-PHA-09 | The system shall raise a low-stock alert when a medicine's available quantity falls below a configurable minimum threshold. | System | Must Have | Low-stock alert displayed to Pharmacy staff; threshold configurable per medicine [Open Decision]. |
| FR-PHA-10 | The system shall maintain a dispensing history recording patient, prescription, pharmacist, medicines dispensed, quantities, and timestamp. | System | Must Have | Full dispensing history retrievable; visible to Pharmacy and Admin roles. |
| FR-PHA-11 | The system shall allow authorized Pharmacy or Admin users to record stock additions (purchasing and restocking) with quantity, batch number, and expiry date. | Pharmacy, Admin | Must Have | Stock addition recorded; stock quantity updated; batch details stored. |

### 5.5.6 Use Cases

#### UC-PHA-01: Dispense Prescription

| **UC-PHA-01:** **Dispense Prescription** |  |
| --- | --- |
| **Use Case ID** | UC-PHA-01 |
| **Name** | Dispense Prescription |
| **Primary Actor** | Pharmacist |
| **Secondary Actors** | Pharmacy Service, Clinical Service, Billing Service |
| **Description** | A pharmacist receives a prescription from the worklist and dispenses the specified medicines. |
| **Preconditions** | Prescription exists in the worklist. Medicines are in stock. User is authenticated with Pharmacy role. |
| **Trigger** | Pharmacist opens the prescription worklist. |
| **Main Success Flow** | 1. Pharmacist views pending prescriptions. 2. Pharmacist selects a prescription. 3. System displays medicines, doses, frequencies, and durations. 4. Pharmacist verifies stock availability for each item. 5. Pharmacist confirms quantities to dispense. 6. Pharmacist submits dispensing. 7. System deducts quantities from stock atomically. 8. System records dispensing transaction. 9. System publishes dispensing.completed event to Billing Service. 10. System marks prescription as dispensed. |
| **Alternative Flows** | Alt-A (Insufficient stock for one item): System alerts Pharmacist; Pharmacist may partially dispense or contact procurement. Alt-B (Partial dispensing allowed): Pharmacist enters partial quantity; balance marked as outstanding. |
| **Exception Flows** | Exc-1 (Billing Service unavailable): Dispensing is recorded; charge event will be retried. Exc-2 (System offline): Dispensing stored locally; synchronized on reconnection. |
| **Postconditions** | Dispensing transaction recorded. Stock updated. Billing event published. Prescription status updated. |

### 5.5.7 Business Rules

| **Rule ID** | **Business Rule** | **Status** |
| --- | --- | --- |
| BR-PHA-01 | Stock quantities are managed at the unit-of-dispensing level (e.g., tablets, capsules, ml), not by box or pack. | Confirmed |
| BR-PHA-02 | Stock deduction must be atomic with the dispensing record. No partial deductions. | Confirmed |
| BR-PHA-03 | Only an authenticated Pharmacy user may dispense medicines. | Confirmed |
| BR-PHA-04 | Dispensing cannot exceed the prescribed quantity without a clinical override. Override policy requires PO sign-off. | Open Decision |
| BR-PHA-05 | Low-stock and expiry thresholds are configurable per medicine by an authorized Pharmacy or Admin user. | Proposed |
| BR-PHA-06 | Partial dispensing policy: can a prescription be partially dispensed across multiple visits? Requires PO/clinical sign-off. | Open Decision |

### 5.5.8 Data Requirements

| **Field** | **Description** | **Data Type** | **Mandatory** | **Validation Rules** |
| --- | --- | --- | --- | --- |
| medicine_id | Unique medicine catalogue identifier | UUID | Yes | System-generated |
| medicine_name | Brand or trade name | String (200) | Yes | Non-empty |
| generic_name | Generic / INN name | String (200) | No | Recommended [Clinical] |
| dispensing_unit | Unit in which medicine is dispensed (tablet, ml, etc.) | String (50) | Yes | From unit catalogue; clinical validation |
| purchase_unit | Unit in which medicine is purchased (box, bottle) | String (50) | No | Free text or catalogue |
| units_per_purchase | Number of dispensing units per purchase unit | Integer | Yes | Positive integer |
| stock_quantity | Current stock in dispensing units | Integer | Yes | Non-negative; updated atomically on dispensing |
| min_stock_threshold | Low-stock alert threshold (dispensing units) | Integer | No | Default configurable [Open Decision] |
| unit_charge | Standard charge per dispensing unit (XAF) | Decimal | No | Required for billing integration |
| expiry_batches | List of stock batches with expiry dates | JSON Array | No | Each: batch_no, quantity, expiry_date |
| dispensing_id | Unique dispensing transaction ID | UUID | Yes | System-generated |
| prescription_id | Reference to prescription | UUID | Yes | Must exist in Clinical Service |
| dispensed_by | Pharmacist user ID | UUID | Yes | Must exist in Identity Service |
| dispensed_at | Timestamp of dispensing | DateTime | Yes | System-generated |

### 5.5.9 API and Integration Requirements

| **Operation** | **Method** | **Description** | **Consuming Services** |
| --- | --- | --- | --- |
| Get prescription worklist [PROPOSED: GET /prescriptions?status=pending] | GET | Returns pending prescriptions. | Frontend (Pharmacy) |
| Dispense prescription [PROPOSED: POST /dispensing] | POST | Record dispensing; deduct stock atomically. | Billing Service |
| Get stock levels [PROPOSED: GET /medicines/stock] | GET | Returns current stock for all medicines. | Frontend |
| Add stock [PROPOSED: POST /medicines/{id}/stock] | POST | Record stock addition. | Frontend |
| Get low-stock alerts [PROPOSED: GET /medicines/alerts/low-stock] | GET | Returns medicines below threshold. | Frontend, Reporting |

Events:

- prescription.created — from Clinical Service, consumed by Pharmacy Service.

- dispensing.completed — from Pharmacy Service, consumed by Billing Service, Reporting Service.

### 5.5.10 User Interface Requirements

- Prescription Worklist: list of pending prescriptions; patient name, medicines; click to open.

- Dispensing Screen: prescription details; medicine name; prescribed quantity; available stock; dispensing quantity input; submit; stock warnings.

- Medicine Catalogue Screen: list of all medicines; stock level; expiry status; add/edit medicine; add stock.

- Stock Alert Dashboard: medicines below threshold (colour-coded); expiry alerts.

### 5.5.11 Validation and Error Handling

| **Scenario** | **Response** |
| --- | --- |
| Dispensing quantity exceeds available stock | Block; display 'Insufficient stock: N units available'. |
| Medicine has no active stock batch | Display out-of-stock warning on prescription. |
| Expiry date is in the past for a batch | Display expired stock warning; block dispensing from expired batch. |
| Duplicate dispensing submission (idempotency) | Return existing dispensing record; do not create duplicate. |

### 5.5.12 Acceptance Criteria

- Given a pharmacist dispenses 10 tablets and stock was 25, stock is updated to 15 immediately.

- Given a prescription is fully dispensed, the status is marked 'Dispensed' and no further dispensing is possible.

- Given a medicine's stock falls below the minimum threshold, a low-stock alert appears on the pharmacy dashboard.

- Given a duplicate dispensing request is submitted, the system does not create a second record.

### 5.5.13 Dependencies

- Clinical Service: prescriptions consumed as prescription.created events.

- Billing Service: dispensing.completed events trigger charge generation.

**⚠ OPEN DECISION:** *Partial dispensing policy: can prescriptions be partially dispensed across visits?*

**⚠ OPEN DECISION:** *Low-stock and expiry thresholds: global defaults or per-medicine settings?*

### 5.5.14 Testing Requirements

- Unit: stock deduction atomicity; low-stock alert trigger; expiry calculation.

- API: dispense prescription; stock deduction verification; low-stock alert retrieval.

- Integration: prescription.created from Clinical Service; dispensing.completed to Billing.

- Idempotency: submit identical dispensing request twice; verify no duplicate record.

## 5.6 Module 6: Billing and Payment Management

### 5.6.1 Module Overview

The Billing module generates invoices for all patient services, records payments via multiple payment methods, and produces receipts and financial reports. It aggregates charges from the Clinical, Laboratory, and Pharmacy modules. It must be reliable and idempotent—the scenario describes prior billing failures, including doubled consultation fees—so correctness and idempotency are the highest priorities for this module.

### 5.6.2 Objectives

34. Generate accurate invoices aggregating all chargeable service events for a patient visit.

35. Support payment recording via cash, MTN Mobile Money, Orange Money, and insurance.

36. Prevent duplicate payment recording through idempotent transaction processing.

37. Provide cashiers with outstanding balance management.

38. Generate daily cash reports and financial summaries.

### 5.6.3 Actors

- Primary: Cashier (generates invoices, records payments, issues receipts).

- Secondary: Admin (views financial reports); Doctor/Nurse (views own patient's billing summary).

- System: Clinical Service, Laboratory Service, Pharmacy Service (source of charge events); Billing Service (owns all financial data).

### 5.6.4 Preconditions

| **Operation** | **Precondition** |
| --- | --- |
| Generate invoice | Service charge event exists. Patient is registered. |
| Record payment | Invoice exists and has an outstanding balance. User has Cashier role. |
| View outstanding balance | Invoice exists. User has Cashier or Admin role. |
| Generate financial report | User has Admin or Cashier role with report permission. |

### 5.6.5 Functional Requirements

| **Req. ID** | **Requirement Description** | **Actor** | **Priority** | **Acceptance Criteria** |
| --- | --- | --- | --- | --- |
| FR-BIL-01 | The system shall automatically generate or update an invoice for a patient visit when a chargeable event is received from the Clinical, Laboratory, or Pharmacy services. | System | Must Have | Invoice created on first charge event; subsequent events update the same invoice for the same visit. |
| FR-BIL-02 | The system shall calculate the total amount payable on an invoice as the sum of all line items, applying any agreed discounts or exemptions. | System | Must Have | Invoice total equals sum of line items; re-calculated accurately on update. |
| FR-BIL-03 | The system shall allow authenticated Cashier users to view the invoice for a specified patient visit. | Cashier | Must Have | Invoice with all line items, amounts, and outstanding balance is displayed. |
| FR-BIL-04 | The system shall allow authenticated Cashier users to record a payment against an invoice, specifying the amount, payment method, and reference (for MoMo payments). | Cashier | Must Have | Payment recorded; outstanding balance updated; receipt available. |
| FR-BIL-05 | The system shall support cash payments. | Cashier | Must Have | Cash payment recorded; change calculation displayed. |
| FR-BIL-06 | The system shall support MTN Mobile Money payments. | Cashier | Must Have | MoMo payment recorded with transaction reference number. Provider integration details TBD. |
| FR-BIL-07 | The system shall support Orange Money payments. | Cashier | Must Have | Orange Money payment recorded with transaction reference number. Provider integration details TBD. |
| FR-BIL-08 | The system shall support insurance billing by recording the insurer name, policy number, and claimed amount. | Cashier | Should Have | Insurance payment recorded; claim reference stored. Workflow details TBD [Open Decision]. |
| FR-BIL-09 | The system shall generate a printable or displayable payment receipt upon successful payment recording. | System | Must Have | Receipt shows patient name, invoice number, services, amounts, payment method, date, and cashier name. |
| FR-BIL-10 | The system shall implement idempotent payment recording using a unique idempotency key for each logical payment attempt. | System | Must Have | Retrying a submission with the same idempotency key returns the existing payment; identical details with a different key may create a separate payment record. |
| FR-BIL-11 | The system shall maintain a complete, immutable transaction history for every payment event. | System | Must Have | Transaction history is auditable and cannot be modified after recording. |
| FR-BIL-12 | The system shall allow authorized users to view outstanding balances for specified patients. | Cashier, Admin | Must Have | Outstanding balance is accurate and reflects all payments made. |
| FR-BIL-13 | The system shall generate a daily cash report summarizing total receipts by payment method. | System | Must Have | Daily report generated; accessible to Cashier and Admin. |

### 5.6.6 Use Cases

#### UC-BIL-01: Record Patient Payment

| **UC-BIL-01:** **Record Patient Payment** |  |
| --- | --- |
| **Use Case ID** | UC-BIL-01 |
| **Name** | Record Patient Payment |
| **Primary Actor** | Cashier |
| **Secondary Actors** | Billing Service, Notification Service |
| **Description** | A cashier records payment for a patient invoice and issues a receipt. |
| **Preconditions** | Invoice exists with outstanding balance. User is authenticated with Cashier role. |
| **Trigger** | Cashier retrieves the patient's invoice. |
| **Main Success Flow** | 1. Cashier searches for the patient. 2. System displays the current invoice with line items and outstanding balance. 3. Cashier enters payment amount and selects payment method. 4. For MoMo/Orange Money: Cashier enters transaction reference. 5. Cashier submits payment. 6. System validates amount and idempotency key. 7. System records payment and updates outstanding balance. 8. System generates receipt. 9. Cashier prints or displays receipt. |
| **Alternative Flows** | Alt-A (Overpayment): System confirms the amount exceeds the balance; Cashier confirms; change is calculated. Alt-B (Partial payment): Payment recorded; outstanding balance updated; invoice remains open. |
| **Exception Flows** | Exc-1 (Duplicate payment key): System returns existing receipt without creating new record. Exc-2 (System offline): Payment queued locally; synchronized on reconnection with idempotency enforcement. |
| **Postconditions** | Payment recorded. Balance updated. Receipt generated. Transaction in audit log. |

### 5.6.7 Business Rules

| **Rule ID** | **Business Rule** | **Status** |
| --- | --- | --- |
| BR-BIL-01 | Every payment transaction must have a unique idempotency key to prevent duplicate recording. | Confirmed |
| BR-BIL-02 | Invoice totals must equal the sum of all line items. No manual override of the total is permitted. | Confirmed |
| BR-BIL-03 | Payment transactions are immutable after recording. Voids or reversals require an explicit reversal workflow with authorization. | Open Decision – who may authorize reversals? |
| BR-BIL-04 | MoMo and Orange Money payment references must be recorded and stored with every electronic payment. | Confirmed |
| BR-BIL-05 | Insurance billing workflow and claim calculation formula must be defined by the Product Owner before implementation. | Open Decision |
| BR-BIL-06 | Daily financial reports close at a configurable end-of-day time. Report period definition requires PO confirmation. | Open Decision |

### 5.6.8 Data Requirements

| **Field** | **Description** | **Data Type** | **Mandatory** | **Validation Rules** |
| --- | --- | --- | --- | --- |
| invoice_id | Unique invoice identifier | UUID | Yes | System-generated |
| patient_id | Patient associated with the invoice | String | Yes | Must exist in Patient Service |
| visit_date | Date of the clinical visit | Date | Yes | System-generated from first charge event |
| line_items | List of chargeable services | JSON Array | Yes | Each: service_type, description, unit_price, quantity, total |
| total_amount | Sum of all line item totals | Decimal (XAF) | Yes | Calculated; not manually editable |
| amount_paid | Total amount paid to date | Decimal (XAF) | Yes | Calculated from payment records |
| outstanding_balance | Total amount – amount paid | Decimal (XAF) | Yes | Calculated |
| payment_id | Unique payment record identifier | UUID | Yes | System-generated |
| payment_method | Method of payment | Enum | Yes | Cash / MTN_MoMo / Orange_Money / Insurance / Other |
| payment_amount | Amount of this payment | Decimal (XAF) | Yes | Positive; ≤ outstanding balance unless overpayment confirmed |
| payment_reference | External transaction reference (MoMo, insurance) | String (100) | No | Required for electronic payment methods |
| idempotency_key | Client-generated key to prevent duplicates | String (100) | Yes | Unique per payment attempt |
| recorded_by | Cashier user ID | UUID | Yes | Must exist in Identity Service |
| recorded_at | Payment timestamp | DateTime | Yes | System-generated |

### 5.6.9 API and Integration Requirements

| **Operation** | **Method** | **Description** | **Consuming Services** |
| --- | --- | --- | --- |
| Get invoice [PROPOSED: GET /invoices?patient_id=&date=] | GET | Return invoice for a patient visit. | Frontend (Cashier) |
| Record payment [PROPOSED: POST /payments] | POST | Record a payment; idempotency key required. | Frontend |
| Get receipt [PROPOSED: GET /payments/{id}/receipt] | GET | Return receipt for a payment. | Frontend |
| Get daily report [PROPOSED: GET /reports/daily?date=] | GET | Financial summary for a date. | Frontend, Reporting |

Events consumed:

- consultation.completed — from Clinical Service: adds consultation fee to invoice.

- lab.results.validated — from Laboratory Service: adds lab charge to invoice.

- dispensing.completed — from Pharmacy Service: adds dispensing charge to invoice.

### 5.6.10 User Interface Requirements

- Invoice Screen: patient header; line items table with service, amount; total; outstanding balance; payment form; receipt button.

- Payment Form: amount entry; payment method selector; reference number field (conditional); submit; cancel.

- Daily Report Screen: total by payment method; individual transaction list; date selector; print/export.

### 5.6.11 Validation and Error Handling

| **Scenario** | **Response** |
| --- | --- |
| Duplicate idempotency key on payment submission | Return existing payment record; do not create duplicate. |
| Payment amount exceeds outstanding balance (without overpayment confirmation) | Warn cashier; require explicit confirmation before accepting. |
| MoMo reference number missing for electronic payment | Block submission; display 'Transaction reference is required for mobile money payments'. |
| Charge event received for unknown patient ID | Log error; alert admin; do not create orphaned invoice. |

### 5.6.12 Acceptance Criteria

- Given consultation.completed is received, a consultation line item appears on the patient's invoice.

- Given a cashier records a MoMo payment without a reference number, the submission is blocked.

- Given a payment is submitted twice with the same idempotency key, only one payment record is created.

- Given a payment is recorded, the outstanding balance decreases by the payment amount.

### 5.6.13 Dependencies

- Clinical, Laboratory, Pharmacy Services: charge events.

- Identity Service: Cashier authentication.

**⚠ OPEN DECISION:** *Insurance billing calculation formula must be defined before Billing module development is complete.*

**⚠ OPEN DECISION:** *Payment reversal/void policy and authorization level must be confirmed.*

### 5.6.14 Testing Requirements

- Unit: invoice total calculation; idempotency key enforcement; outstanding balance calculation.

- API: record payment; duplicate payment rejection; receipt retrieval.

- Integration: charge events from Clinical, Lab, Pharmacy arrive correctly.

- Idempotency: retry a payment with the same idempotency key; verify one record. Identical payment details with a different idempotency key are separate attempts.

## 5.7 Module 7: Maternity and Antenatal Care (ANC) Management

### 5.7.1 Module Overview

The Maternity and ANC module supports registration of pregnant patients for antenatal care, recording of scheduled ANC visits, and tracking of pregnancy-related clinical information. It is closely linked to the main EMR module and the Patient module. Detailed clinical fields and visit protocols for ANC require clinical validation before implementation.

### 5.7.2 Objectives

39. Register pregnant patients for ANC programs.

40. Track scheduled and completed ANC visits with clinical observations.

41. Associate ANC records with the patient's main medical record.

42. Send SMS reminders for upcoming ANC visits.

### 5.7.3 Actors

- Primary: Nurse (registers patients, records ANC visits).

- Secondary: Doctor (reviews ANC records, makes clinical notes).

- System: Patient Service (patient identity); Clinical Service (clinical record linkage); Notification Service (SMS reminders).

### 5.7.4 Preconditions

| **Operation** | **Precondition** |
| --- | --- |
| Register for ANC | Patient is registered in Patient Service. User has Nurse or Doctor role. |
| Record ANC visit | Patient is registered for ANC. Visit is scheduled. User has Nurse or Doctor role. |
| View ANC history | ANC enrollment record exists. User is authenticated with appropriate role. |

### 5.7.5 Functional Requirements

| **Req. ID** | **Requirement Description** | **Actor** | **Priority** | **Acceptance Criteria** |
| --- | --- | --- | --- | --- |
| FR-ANC-01 | The system shall allow authenticated Nurse or Doctor users to register a pregnant patient for ANC, recording the enrollment date and estimated due date. | Nurse, Doctor | Must Have | ANC enrollment record created; linked to patient ID. |
| FR-ANC-02 | The system shall maintain a pregnancy record capturing clinically validated fields including last menstrual period (LMP), estimated due date (EDD), gravidity, and parity. | Nurse, Doctor | Must Have [Clinical] | Pregnancy record stores LMP, EDD, gravidity, parity. Clinical field definitions must be validated. |
| FR-ANC-03 | The system shall allow authorized Nurse or Doctor users to record ANC visit data, including visit date, gestational age, blood pressure, weight, fundal height, foetal heart rate, and clinical notes. | Nurse, Doctor | Must Have [Clinical] | ANC visit record stored with all specified fields. Clinical validation required for ranges. |
| FR-ANC-04 | The system shall maintain a chronological history of all ANC visits for a registered patient. | System | Must Have | Complete visit history is retrievable by Nurse, Doctor. |
| FR-ANC-05 | The system shall associate the ANC enrollment record with the patient's main medical record by patient ID. | System | Must Have | ANC record is linked to the same patient_id used by the Clinical and Patient Services. |
| FR-ANC-06 | The system shall allow the Nurse or Doctor to flag a risk condition in an ANC visit record and add a risk description. | Nurse, Doctor | Should Have [Clinical] | Risk flag visible in ANC summary; clinical risk categories TBD. |
| FR-ANC-07 | The system shall send an SMS reminder to the patient before scheduled ANC appointments if a phone number is available. | System, Notification Service | Should Have | SMS sent 24 hours before scheduled visit; logged. |

### 5.7.6 Use Cases

#### UC-ANC-01: Register Patient for ANC

| **UC-ANC-01:** **Register Patient for ANC** |  |
| --- | --- |
| **Use Case ID** | UC-ANC-01 |
| **Name** | Register Patient for ANC |
| **Primary Actor** | Nurse |
| **Secondary Actors** | Patient Service, Maternity Service, Notification Service |
| **Description** | A nurse enrolls a pregnant patient in the ANC program and schedules the first ANC visit. |
| **Preconditions** | Patient is registered. User has Nurse or Doctor role. |
| **Trigger** | Nurse selects ANC registration for a patient. |
| **Main Success Flow** | 1. Nurse searches for and selects the patient. 2. Nurse enters: LMP, EDD, gravidity, parity. 3. Nurse schedules the first ANC appointment date. 4. System creates ANC enrollment record linked to patient_id. 5. System schedules SMS reminder. 6. System displays enrollment confirmation. |
| **Alternative Flows** | Alt-A (Patient not yet registered): Nurse registers patient first (UC-PAT-01). |
| **Exception Flows** | Exc-1 (Missing LMP or EDD): System blocks submission; highlights missing fields. |
| **Postconditions** | ANC enrollment record created. SMS reminder scheduled. First visit scheduled. |

### 5.7.7 Business Rules

| **Rule ID** | **Business Rule** | **Status** |
| --- | --- | --- |
| BR-ANC-01 | Every ANC enrollment must be linked to an existing patient record in the Patient Service. | Confirmed |
| BR-ANC-02 | ANC clinical fields (LMP, EDD, foetal heart rate ranges, risk flag categories) must be defined and validated by the clinical team before implementation. | Open Decision |
| BR-ANC-03 | Risk flags in ANC visits must be visible in the ANC summary to both Nurse and Doctor. | Proposed |
| BR-ANC-04 | ANC records must be retained for the full legal retention period for maternity records. Retention period requires confirmation per Cameroon health regulations. | Open Decision |

### 5.7.8 Data Requirements

| **Field** | **Description** | **Data Type** | **Mandatory** | **Validation Rules** |
| --- | --- | --- | --- | --- |
| anc_id | Unique ANC enrollment identifier | UUID | Yes | System-generated |
| patient_id | Patient enrolled for ANC | String | Yes | Must exist in Patient Service |
| enrollment_date | Date of ANC enrollment | Date | Yes | System-generated |
| lmp | Last Menstrual Period date | Date | Yes [Clinical] | Must be in past; within plausible range |
| edd | Estimated Due Date | Date | Yes [Clinical] | Calculated from LMP or entered by clinician |
| gravidity | Total number of pregnancies | Integer | Yes [Clinical] | Positive integer; clinical validation |
| parity | Number of previous viable deliveries | Integer | Yes [Clinical] | Non-negative integer; clinical validation |
| anc_visit_id | Unique ANC visit identifier | UUID | Yes | System-generated per visit |
| visit_date | Date of ANC visit | Date | Yes | Current or past date |
| gestational_age_weeks | Gestational age at visit (weeks) | Integer | No [Clinical] | 0–42 weeks [Clinical validation] |
| visit_bp | Blood pressure at visit | String | No [Clinical] | Format: NNN/NNN mmHg |
| visit_weight_kg | Weight at visit (kg) | Decimal | No [Clinical] | Clinical range validation |
| visit_fundal_height_cm | Fundal height measurement (cm) | Decimal | No [Clinical] | Clinical range validation |
| foetal_heart_rate | Foetal heart rate (bpm) | Integer | No [Clinical] | Clinical range validation |
| risk_flag | Whether a risk condition is flagged | Boolean | Yes | Default: false |
| risk_description | Description of the risk condition | Text | No | Required if risk_flag is true |
| visit_notes | Clinical notes for visit | Text | No | Free text |
| recorded_by | User ID of recording staff | UUID | Yes | Must exist in Identity Service |

### 5.7.9 API and Integration Requirements

**NOTE:** *ANC API contracts are proposals pending clinical and PO validation.*

| **Operation** | **Method** | **Description** |
| --- | --- | --- |
| Enroll in ANC [PROPOSED: POST /anc/enrollments] | POST | Create ANC enrollment for a patient. |
| Get ANC history [PROPOSED: GET /anc/enrollments?patient_id=] | GET | Return enrollment and visit history. |
| Record ANC visit [PROPOSED: POST /anc/visits] | POST | Create a visit record for an enrolled patient. |

### 5.7.10 User Interface Requirements

- ANC Registration Screen: patient search; LMP, EDD, gravidity, parity entry; first appointment scheduling.

- ANC Visit Screen: visit date; gestational age; vital signs; clinical observations; risk flag toggle and description; save button.

- ANC Summary Screen: enrollment details; chronological visit history; risk flag indicators.

### 5.7.11 Validation and Error Handling

| **Scenario** | **Response** |
| --- | --- |
| LMP is in the future | Block; display 'LMP must be in the past'. |
| Risk flag set without description | Block; require risk description. |
| Gestational age not plausible for LMP | Display warning; allow override with clinical confirmation. |

### 5.7.12 Acceptance Criteria

- Given a Nurse enrolls a patient, an ANC enrollment record is created with LMP, EDD, gravidity, and parity.

- Given a risk flag is set, the visit record requires a risk description before saving.

- Given a scheduled ANC visit, an SMS reminder is sent 24 hours before the appointment.

### 5.7.13 Dependencies

- Patient Service: patient identity.

- Notification Service: ANC appointment reminders.

**⚠ OPEN DECISION:** *Detailed ANC clinical fields, risk categories, and reference ranges must be defined and approved by Mrs. Mbah Grace (Nursing Supervisor) and the Medical Director before implementation.*

**⚠ OPEN DECISION:** *Should ANC records trigger automatic Billing entries? If so, what is the ANC service charge model?*

### 5.7.14 Testing Requirements

- Unit: LMP/EDD validation; gestational age calculation.

- API: ANC enrollment creation; visit record creation; ANC history retrieval.

- Clinical validation: clinical field ranges reviewed and confirmed before testing.

## 5.8 Module 8: Reporting and Dashboard

### 5.8.1 Module Overview

The Reporting module aggregates data from multiple microservices to provide management dashboards, operational reports, and financial summaries. It supports the clinic's obligation to provide monthly statistics to the District Health Service. All report data is read-only from the Reporting Service's perspective—it consumes events and maintains read models without modifying source service data.

### 5.8.2 Objectives

43. Provide a real-time operational dashboard for management and clinical supervisors.

44. Generate daily, weekly, and monthly reports covering patient, clinical, laboratory, pharmacy, and financial dimensions.

45. Automate production of the monthly statistics report for the District Health Service.

46. Restrict report access according to user role and report type.

### 5.8.3 Actors

- Primary: Medical Director, Admin (all reports); Cashier (financial reports).

- Secondary: Doctor (clinical reports); Nurse (operational dashboard); Laboratory, Pharmacy (own department reports).

### 5.8.4 Preconditions

| **Operation** | **Precondition** |
| --- | --- |
| View dashboard | User is authenticated with any clinical or administrative role. |
| Generate report | User is authenticated with appropriate role for report type. |
| Export report | Report exists. User has export permission. |

### 5.8.5 Functional Requirements

| **Req. ID** | **Requirement Description** | **Actor** | **Priority** | **Acceptance Criteria** |
| --- | --- | --- | --- | --- |
| FR-REP-01 | The system shall display a real-time operational dashboard showing: today's patient count, queue length, pending lab requests, low-stock medicine alerts, and outstanding invoice total. | Medical Director, Nurse, Admin | Must Have | Dashboard data refreshes automatically every 60 seconds (target [Open Decision]). |
| FR-REP-02 | The system shall allow authorized users to generate a daily patient statistics report showing new registrations, outpatient visits, and queue completion rates. | Admin, Medical Director | Must Have | Report generated for any selected date; data matches Patient and Appointment service records. |
| FR-REP-03 | The system shall allow authorized users to generate a clinical summary report by date range, showing consultation counts, top diagnoses by ICD-10 code, and prescription frequency. | Medical Director, Doctor | Should Have | Report covers selected date range; ICD-10 aggregation is correct. |
| FR-REP-04 | The system shall allow authorized users to generate a laboratory report showing request counts, test type distribution, and result turnaround times. | Admin, Laboratory | Should Have | Report covers selected date range. |
| FR-REP-05 | The system shall allow authorized users to generate a pharmacy inventory report showing current stock levels, low-stock items, and dispensing summary. | Admin, Pharmacy | Must Have | Report shows current stock levels and dispensing totals for selected period. |
| FR-REP-06 | The system shall allow authorized Cashier and Admin users to generate a financial report showing total revenue by payment method and outstanding balances. | Cashier, Admin | Must Have | Financial totals match Billing Service transaction records. |
| FR-REP-07 | The system shall allow authorized Admin users to generate a monthly District Health Service statistics report in a format agreed with the District Health Service. | Admin, Medical Director | Should Have [PO] | Report format and data elements confirmed with District Health Service [Open Decision]. |
| FR-REP-08 | The system shall enforce role-based access to reports: Cashier may only access financial reports; Pharmacy may only access pharmacy and inventory reports. | System | Must Have | Unauthorized report access returns 403 Forbidden. |
| FR-REP-09 | The system shall allow report filtering by date range for all date-sensitive reports. | All authorized users | Must Have | Date filter applied correctly; reports with no data for the period return a 'No data' message. |

### 5.8.6 Business Rules

| **Rule ID** | **Business Rule** | **Status** |
| --- | --- | --- |
| BR-REP-01 | Report data is derived from events consumed from other services. Source service data must not be queried directly by the Reporting Service's production database. | Confirmed (Architecture) |
| BR-REP-02 | Financial reports are accessible only to Cashier and Admin roles. | Confirmed |
| BR-REP-03 | Clinical reports containing patient-identifiable data are accessible only to Doctor and Admin roles. | Confirmed – confirm Admin access scope with PO |
| BR-REP-04 | Dashboard refresh interval is configurable. Default is 60 seconds. [Open Decision] | Proposed |
| BR-REP-05 | District Health Service report format and data elements must be agreed before this report is implemented. | Open Decision |

### 5.8.7 Data Requirements

The Reporting Service maintains its own read-optimized data store (e.g., denormalized view tables or a document store) derived from consumed events. It does not expose a write API to other services.

| **Field** | **Description** | **Data Type** | **Mandatory** | **Validation Rules** |
| --- | --- | --- | --- | --- |
| daily_patient_count | Number of patients seen per day | Integer | Yes | Aggregated from Patient and Appointment events |
| diagnosis_frequency | Count per ICD-10 code per period | JSON/Aggregate | No | Aggregated from Clinical events |
| lab_turnaround_minutes | Minutes from request to validation per test | Decimal | No | Calculated from Lab events |
| revenue_by_method | Total revenue per payment method per period | Decimal (XAF) | Yes | Aggregated from Billing events |
| stock_snapshot | Stock levels at report generation time | JSON | Yes | From Pharmacy stock events |

### 5.8.8 API and Integration Requirements

**NOTE:** *Reporting Service exposes read-only APIs; all data originates from consumed events.*

| **Operation** | **Method** | **Description** |
| --- | --- | --- |
| Get dashboard data [PROPOSED: GET /reporting/dashboard] | GET | Returns all dashboard KPIs. |
| Get patient report [PROPOSED: GET /reporting/patients?from=&to=] | GET | Patient statistics for date range. |
| Get financial report [PROPOSED: GET /reporting/financial?from=&to=] | GET | Revenue by payment method. |
| Get pharmacy report [PROPOSED: GET /reporting/pharmacy?from=&to=] | GET | Stock and dispensing summary. |

Events consumed by Reporting Service:

- patient.registered, consultation.completed, lab.results.validated, dispensing.completed, payment.recorded.

### 5.8.9 User Interface Requirements

- Dashboard: KPI tiles (patient count, queue length, lab pending, low stock, outstanding balance); colour-coded alerts; auto-refresh indicator.

- Report Screen: report type selector; date range picker; generate button; results table or chart; export to PDF/CSV button.

- All reports available in English and French.

### 5.8.10 Acceptance Criteria

- Given today's patient count is 32, the dashboard displays '32' for today's patient count.

- Given a Cashier attempts to access a clinical report, the system returns 403 Forbidden.

- Given a date range is selected with no data, the report displays 'No data for the selected period'.

### 5.8.11 Dependencies

- All service modules: Reporting Service consumes events from all other services.

**⚠ OPEN DECISION:** *District Health Service report format and submission channel must be agreed before Report FR-REP-07 can be implemented.*

**⚠ OPEN DECISION:** *Should reports support export to PDF, CSV, or both?*

### 5.8.12 Testing Requirements

- Unit: aggregation calculations for each report type.

- Integration: Reporting Service correctly processes events from all source services.

- Security: role-based report access enforcement.

## 5.9 Module 9: Identity, Access Control, and Audit

### 5.9.1 Module Overview

The Identity module is the central security layer for ClinicCare. It manages user accounts, role assignments, and authentication. It enforces role-based access control across all microservices through the API Gateway. It maintains an audit log of all significant system activities. This module is a mandatory P0 dependency for all other modules.

### 5.9.2 Objectives

47. Provide secure authentication for all system users.

48. Manage user accounts and role assignments.

49. Issue and validate authentication tokens for all protected API calls.

50. Maintain a comprehensive, tamper-resistant audit log.

51. Prevent unauthorized access to patient data and system functions.

### 5.9.3 Actors

- Primary: Admin (creates users, assigns roles, views audit log).

- All users: authenticate at login; subject to RBAC enforcement.

- System: API Gateway (token validation on every request).

### 5.9.4 Preconditions

| **Operation** | **Precondition** |
| --- | --- |
| Login | User account exists and is active. Device is registered (if applicable [Open Decision]). |
| Create user | Requesting user has Admin role. |
| Assign role | Target user exists. Requesting user has Admin role. |
| View audit log | Requesting user has Admin role. |

### 5.9.5 Functional Requirements

| **Req. ID** | **Requirement Description** | **Actor** | **Priority** | **Acceptance Criteria** |
| --- | --- | --- | --- | --- |
| FR-SEC-01 | The system shall require all users to authenticate with a username and password before accessing any protected function. | All users | Must Have | Unauthenticated requests to protected endpoints return 401 Unauthorized. |
| FR-SEC-02 | The system shall issue a time-limited authentication token upon successful login. | System | Must Have | Token issued; token lifetime is configurable [Open Decision]. Token expires after the configured period. |
| FR-SEC-03 | The system shall allow authenticated Admin users to create user accounts, specifying username, role(s), and initial password. | Admin | Must Have | User account created; user can log in with the assigned credentials. |
| FR-SEC-04 | The system shall allow authenticated Admin users to assign or modify user roles. | Admin | Must Have | Role change takes effect on the user's next login (or immediately if live session invalidation is supported [Open Decision]). |
| FR-SEC-05 | The system shall allow authenticated Admin users to deactivate a user account, preventing further logins. | Admin | Must Have | Deactivated user cannot log in; existing sessions are invalidated. |
| FR-SEC-06 | The system shall enforce role-based access control for all protected operations, as defined in the RBAC matrix (Section 4.3). | System (API Gateway) | Must Have | Requests from a user without the required role return 403 Forbidden. |
| FR-SEC-07 | The system shall record all significant user actions in an immutable audit log, including: login, logout, patient record access, clinical record creation, prescription creation, payment recording, user management actions. | System | Must Have | Audit log entry created for every listed action; includes user ID, timestamp, action type, and affected resource ID. |
| FR-SEC-08 | The system shall allow authenticated Admin users to query the audit log by date range, user, and action type. | Admin | Must Have | Audit log query returns matching entries; supports pagination. |
| FR-SEC-09 | The system shall enforce password complexity requirements for all user accounts. | System | Must Have [PO] | Password requirements (minimum length, complexity) confirmed [Open Decision]. |
| FR-SEC-10 | The system shall not lock an individual account because of failed login attempts; the API Gateway applies the approved per-client-IP throttle in BR-SEC-06. | System | Must Have | After 10 login or MFA verification requests from one client IP within 15 minutes, further requests receive HTTP 429 with `Retry-After`; the account remains usable. |
| FR-SEC-11 | The system shall log out all active sessions for a user when their account is deactivated. | System | Must Have | Active tokens for the user are invalidated upon deactivation. |

### 5.9.6 Use Cases

#### UC-SEC-01: User Login

| **UC-SEC-01:** **User Login** |  |
| --- | --- |
| **Use Case ID** | UC-SEC-01 |
| **Name** | User Login |
| **Primary Actor** | Any User |
| **Secondary Actors** | Identity Service, API Gateway |
| **Description** | A user authenticates with username and password to obtain an access token. |
| **Preconditions** | User account exists and is active. |
| **Trigger** | User opens the login screen. |
| **Main Success Flow** | 1. User enters username and password. 2. System validates credentials. 3. System issues a time-limited authentication token. 4. System records login event in audit log. 5. User is redirected to their role-appropriate home screen. |
| **Alternative Flows** | Alt-A (Device selection required): User selects the device they are logging into [Open Decision on device binding]. |
| **Exception Flows** | Exc-1 (Invalid credentials): Display 'Invalid username or password' and record the security event; do not lock the account. Exc-2 (Gateway IP throttle exceeded): Return HTTP 429 with `Retry-After`; the account remains usable. Exc-3 (Account deactivated): System displays 'Account disabled; contact administrator'. |
| **Postconditions** | Authentication token issued. Login event recorded in audit log. |

#### UC-SEC-02: Create User Account

| **UC-SEC-02:** **Create User Account** |  |
| --- | --- |
| **Use Case ID** | UC-SEC-02 |
| **Name** | Create User Account |
| **Primary Actor** | Admin |
| **Secondary Actors** | Identity Service |
| **Description** | An administrator creates a new user account for a clinic staff member. |
| **Preconditions** | Requesting user has Admin role. |
| **Trigger** | Admin opens User Management screen. |
| **Main Success Flow** | 1. Admin selects 'Create User'. 2. Admin enters: full name, username, role(s), and initial password. 3. System validates: username is unique; password meets complexity requirements. 4. System creates user account. 5. System records account creation in audit log. 6. System displays confirmation. |
| **Alternative Flows** | Alt-A (Username already exists): System displays 'Username already in use'. |
| **Exception Flows** | Exc-1 (Password does not meet requirements): System highlights requirements not met; prevents submission. |
| **Postconditions** | User account created. Admin can assign the credentials to the staff member. Audit log entry created. |

### 5.9.7 Business Rules

| **Rule ID** | **Business Rule** | **Status** |
| --- | --- | --- |
| BR-SEC-01 | All API calls to protected endpoints must carry a valid, unexpired authentication token. | Confirmed |
| BR-SEC-02 | The API Gateway enforces role-based access on every request; individual services may also validate roles. | Confirmed (Architecture) |
| BR-SEC-03 | Audit log entries are immutable; no service or user may delete or modify them. | Confirmed |
| BR-SEC-04 | Password complexity requirements (minimum length, character classes) must be agreed before implementation. | Open Decision |
| BR-SEC-05 | Authentication token lifetime must be agreed balancing security and usability for clinical workflows on Android tablets. | Open Decision |
| BR-SEC-06 | Individual accounts are not locked after failed logins; the API Gateway limits login and MFA verification to 10 requests per client IP per 15-minute window. | Confirmed by Product Owner (2026-12-05) |

### 5.9.8 Data Requirements

| **Field** | **Description** | **Data Type** | **Mandatory** | **Validation Rules** |
| --- | --- | --- | --- | --- |
| user_id | Unique user identifier | UUID | Yes | System-generated |
| username | Login identifier | String (100) | Yes | Unique; no spaces; case-insensitive |
| full_name | Staff member's full name | String (200) | Yes | Non-empty |
| password_hash | Hashed password | String | Yes | NEVER stored in plain text; algorithm TBD |
| roles | Assigned application roles | String[] / Enum[] | Yes | One or more from: Admin, Doctor, Nurse, Laboratory, Pharmacy, Cashier |
| is_active | Whether account is enabled | Boolean | Yes | Default: true |
| failed_login_count | Legacy failed-login counter | Integer | Yes | No longer incremented; existing values cleared by Identity migration 010 |
| audit_id | Unique audit event identifier | UUID | Yes | System-generated |
| audit_user_id | User performing the action | UUID | Yes | Must exist in Identity Service |
| audit_action | Type of action performed | Enum/String | Yes | login, logout, record_access, record_create, payment_recorded, user_created, role_changed, etc. |
| audit_resource_id | ID of the affected resource | String | No | Patient ID, consultation ID, etc. |
| audit_timestamp | When the action occurred | DateTime | Yes | System-generated; UTC |

### 5.9.9 API and Integration Requirements

| **Operation** | **Method** | **Description** |
| --- | --- | --- |
| Login [PROPOSED: POST /auth/login] | POST | Validate credentials; return access token. |
| Logout [PROPOSED: POST /auth/logout] | POST | Invalidate current token; log logout event. |
| Create user [PROPOSED: POST /users] | POST | Admin creates user account. |
| Update role [PROPOSED: PATCH /users/{id}/roles] | PATCH | Admin modifies user roles. |
| Deactivate user [PROPOSED: PATCH /users/{id}/deactivate] | PATCH | Admin deactivates account. |
| Query audit log [PROPOSED: GET /audit?user=&action=&from=&to=] | GET | Return filtered audit log entries. |
| Validate token [PROPOSED: POST /auth/validate] | POST | API Gateway validates token on each request. |

### 5.9.10 User Interface Requirements

- Login Screen: username and password fields; show/hide password toggle; login button; language selector (English/French).

- User Management Screen: list of users with status and roles; create user button; deactivate/activate toggle; role editor.

- Audit Log Screen: filter by user, action type, date range; paginated results; export to CSV.

### 5.9.11 Validation and Error Handling

| **Scenario** | **Response** |
| --- | --- |
| Invalid credentials on login | Display 'Invalid username or password'; audit the failure without changing the account lock state. |
| Excessive login attempts | After 10 login/MFA requests from one client IP within 15 minutes, return HTTP 429 with `Retry-After`; do not lock the account. |
| Expired token on API call | Return 401 with message 'Session expired; please log in again'. |
| Duplicate username on user creation | Return 409; display 'Username already in use'. |

### 5.9.12 Acceptance Criteria

- Given valid credentials, the user is authenticated and an access token is returned.

- Given more than 10 login/MFA requests from one client IP within 15 minutes, further requests from that IP receive HTTP 429 until the window expires; the account remains usable.

- Given a user with Pharmacy role attempts to access billing data, the system returns 403 Forbidden.

- Given any user accesses a patient record, an audit log entry is created with user ID, patient ID, and timestamp.

### 5.9.13 Dependencies

- API Gateway: consumes Identity Service token validation on every request.

- All other services: depend on Identity Service being operational.

**⚠ OPEN DECISION:** *Authentication token type (JWT or session-based) and lifetime must be confirmed before implementation.*

**⚠ OPEN DECISION:** *Should multi-device login be allowed for the same user?*

### 5.9.14 Testing Requirements

- Unit: password hashing; token issuance and expiry; Gateway login/MFA throttling.

- API: login; invalid credentials; expired token; user creation; role assignment; audit log query.

- Security: excessive login/MFA attempts from one client IP are throttled; accounts remain usable; deactivated users cannot access system.

- Integration: API Gateway correctly enforces roles from Identity Service.

## 5.10 Module 10: Offline Operations and Synchronization

### 5.10.1 Module Overview

The Offline and Synchronization module ensures ClinicCare continues to function during network or power interruptions—which are described as occurring multiple times per week at the clinic. The module defines which operations may be performed offline, how transactions are stored locally, how they are synchronized when connectivity is restored, and how conflicts are detected and resolved.

**NOTE:** *Offline support must be defined per workflow. **'**The whole system works offline**'** is not a valid requirement. Each operation listed here has specific consistency and reconciliation rules.*

### 5.10.2 Objectives

52. Define the specific operations that must work offline.

53. Store offline transactions locally on the device in a durable format.

54. Synchronize local transactions to the server when connectivity is restored.

55. Detect and report synchronization conflicts.

56. Prevent duplicate transaction processing during synchronization.

### 5.10.3 Actors

- Primary: All clinical users on Android tablets (Nurse, Doctor, Laboratory, Pharmacy).

- System: Sync Service; all source services receiving synchronized records.

### 5.10.4 Preconditions

| **Operation** | **Precondition** |
| --- | --- |
| Offline registration | Device has the offline module installed. Device has local storage available. |
| Synchronization | Device is connected to the local server network. Sync Service is running. |
| Conflict resolution | Conflict has been detected during synchronization. |

### 5.10.5 Functional Requirements

| **Req. ID** | **Requirement Description** | **Actor** | **Priority** | **Acceptance Criteria** |
| --- | --- | --- | --- | --- |
| FR-SYN-01 | The system shall support patient registration in offline mode, assigning a provisional patient ID locally. | Nurse | Must Have | Patient registered offline; provisional ID assigned; permanent ID assigned on first sync. |
| FR-SYN-02 | The system shall support queue number issuance in offline mode. | Nurse | Must Have | Queue number generated locally; synchronized to server on reconnection. |
| FR-SYN-03 | The system shall support consultation record creation in offline mode. | Doctor | Must Have [PO/Clinical] | Consultation stored locally; published to Clinical Service on sync. |
| FR-SYN-04 | The system shall support vital signs recording in offline mode. | Nurse, Doctor | Must Have [PO/Clinical] | Vital signs stored locally; synchronized to consultation record on reconnection. |
| FR-SYN-05 | The system shall not support Mobile Money or Orange Money payment processing in offline mode. Cash payment recording may be supported offline if confirmed by Product Owner. | System | Must Have | Electronic payments require an active server connection. [PO: confirm offline cash recording] |
| FR-SYN-06 | The system shall automatically detect when connectivity to the local server is restored and initiate synchronization of pending offline transactions. | System | Must Have | Synchronization initiates within 60 seconds of connectivity restoration. |
| FR-SYN-07 | The system shall synchronize offline transactions in the order they were created, preserving causal ordering. | System | Must Have | Transactions synchronized in timestamp order; out-of-order delivery handled gracefully. |
| FR-SYN-08 | The system shall use idempotency keys for all synchronized transactions to prevent duplicate record creation. | System | Must Have | Resent transaction with same idempotency key is not processed twice. |
| FR-SYN-09 | The system shall detect synchronization conflicts when the same record has been modified both offline and on the server during the offline period. | System | Must Have | Conflict detected; flagged for review; neither version silently overwritten. |
| FR-SYN-10 | The system shall display a synchronization status indicator on all client devices, showing: online/offline status, number of pending transactions, and last successful sync time. | System | Must Have | Status indicator visible in application UI at all times. |
| FR-SYN-11 | The system shall notify an Admin user of synchronization failures and unresolved conflicts. | System, Admin | Must Have | Admin notified via dashboard alert; failure logged. |
| FR-SYN-12 | The system shall preserve data integrity during synchronization, ensuring no transaction is lost due to interrupted synchronization. | System | Must Have | Interrupted synchronization resumes from the last successfully synchronized transaction. |

### 5.10.6 Supported Offline Operations

| **Operation** | **Offline Support** | **Notes** |
| --- | --- | --- |
| Patient registration | Yes | Provisional ID assigned; permanent ID on sync. |
| Patient search | Partial – locally cached patients only | Recent patients cached; full search requires connectivity. |
| Queue number issuance | Yes | Local generation; synchronized on reconnection. |
| Consultation creation | Yes [PO/Clinical] | Stored locally; synchronized to Clinical Service. |
| Vital signs recording | Yes [PO/Clinical] | Stored locally; synchronized to consultation. |
| Prescription creation | Yes [PO/Clinical] | Stored locally; Pharmacy notified on sync. |
| Lab request creation | Yes [PO/Clinical] | Stored locally; Lab Service notified on sync. |
| Lab result entry | Yes [PO/Clinical] | Stored locally; synchronized on reconnection. |
| Medicine dispensing | Yes – stock deduction is local [PO/Clinical] | Local stock maintained; deducted offline; reconciled on sync. |
| Cash payment recording | Open Decision [PO] | Requires explicit PO confirmation. |
| Mobile Money payment | No | Electronic payments require server connectivity. |
| User login (new session) | No – token issuance requires server | Existing valid sessions may continue; new logins require connectivity. |

### 5.10.7 Business Rules

| **Rule ID** | **Business Rule** | **Status** |
| --- | --- | --- |
| BR-SYN-01 | Every offline transaction must carry a device-generated idempotency key to prevent duplication on sync. | Confirmed |
| BR-SYN-02 | Conflicts must not be silently resolved; they must be flagged to the Admin for review. | Confirmed |
| BR-SYN-03 | The conflict resolution policy must be approved by the Product Owner. Conflicts must flag both versions and neither may be silently overwritten; no precedence or manual-resolution method is prescribed. | Open Decision |
| BR-SYN-04 | Provisional patient IDs assigned offline must be replaced by the permanent ID from the Patient Service on first sync. All offline records referencing the provisional ID must be updated. | Confirmed – architecture to define the mapping mechanism |
| BR-SYN-05 | The list of operations supported offline is confirmed by the Product Owner. No assumption shall be made that an operation works offline without explicit PO confirmation. | Open Decision – final list requires PO sign-off |

### 5.10.8 Data Requirements

| **Field** | **Description** | **Data Type** | **Mandatory** | **Validation Rules** |
| --- | --- | --- | --- | --- |
| offline_transaction_id | Unique local transaction identifier | UUID | Yes | Device-generated |
| idempotency_key | Unique key for deduplication on sync | UUID | Yes | Device-generated; same as offline_transaction_id or separate |
| transaction_type | Type of offline transaction | Enum | Yes | patient_registration, consultation, vital_signs, etc. |
| payload | Serialized transaction data | JSON | Yes | Full request payload for the target service API |
| target_service | Service that will process the transaction on sync | String | Yes | patient, appointment, clinical, lab, pharmacy |
| created_at_local | Device timestamp when transaction was created | DateTime | Yes | Device clock; may differ from server time |
| sync_status | Current sync state | Enum | Yes | Pending / Syncing / Synced / Conflict / Failed |
| sync_attempted_at | Last sync attempt timestamp | DateTime | No | Server timestamp |
| conflict_details | Description of detected conflict | Text | No | Present only for Conflict status |

### 5.10.9 API and Integration Requirements

**NOTE:** *Sync Service API contracts are proposals pending architectural decision on sync mechanism.*

| **Operation** | **Method** | **Description** |
| --- | --- | --- |
| Submit batch [PROPOSED: POST /sync/batch] | POST | Submit batch of offline transactions for processing. |
| Get sync status [PROPOSED: GET /sync/status] | GET | Return current sync queue status. |
| Resolve conflict [PROPOSED: POST /sync/conflicts/{id}/resolve] | POST | Admin resolves a flagged conflict. |

### 5.10.10 User Interface Requirements

- Sync Status Indicator: visible on every screen; shows online/offline; pending transaction count; last sync time.

- Offline Mode Banner: clearly visible banner when device is offline.

- Sync Conflict Dashboard (Admin): list of unresolved conflicts with record details; resolve / accept options.

### 5.10.11 Validation and Error Handling

| **Scenario** | **Response** |
| --- | --- |
| Sync interrupted mid-batch | Resume from last successfully processed transaction; do not reprocess completed transactions. |
| Idempotency key collision on sync | Return existing record; log deduplication event. |
| Provisional patient ID cannot be mapped on sync | Flag as conflict; alert Admin; do not create duplicate patient. |
| Offline transaction payload validation fails on server | Mark transaction as Failed; notify Admin; retain payload for review. |

### 5.10.12 Acceptance Criteria

- Given a patient is registered offline, the transaction is queued locally and synchronized to the Patient Service when connectivity is restored.

- Given a sync request is submitted twice with the same idempotency key, only one transaction is processed.

- Given a conflict is detected, the Admin receives a notification and the conflict is visible in the conflict dashboard.

- Given connectivity is lost, the offline status banner is displayed within 10 seconds.

### 5.10.13 Dependencies

- All source services: each service must implement idempotent endpoints accepting sync submissions.

- Identity Service: device or user authentication for sync requests.

**⚠ OPEN DECISION:** *Conflict resolution policy per record type must be defined by the Product Owner before implementation.*

**⚠ OPEN DECISION:** *Which offline operations are confirmed? The list in Section 5.10.6 is proposed and requires explicit PO sign-off.*

**⚠ OPEN DECISION:** *Technology stack for offline storage on Android tablets (e.g., SQLite, Room, local JSON store) is an open architectural decision.*

### 5.10.14 Testing Requirements

- Unit: idempotency key generation; conflict detection logic; provisional ID mapping.

- Integration: register patient offline; sync; verify permanent ID assignment.

- Offline: disconnect device from network; perform supported operations; reconnect; verify synchronization.

- Idempotency: submit same batch twice; verify no duplicate records.

- Conflict: create conflicting edits on two devices; sync both; verify conflict flag and admin notification.

# 6. Cross-Microservice Workflows

## 6.1 Workflow 1: Patient Registration to Consultation

| **Attribute** | **Detail** |
| --- | --- |
| Starting Event | Patient arrives at reception (walk-in or scheduled appointment). |
| Actors | Nurse, Doctor |
| Participating Services | Patient Service, Appointment Service, Clinical Service, Identity Service |
| Sequence | 1. Nurse searches for patient; 2. If new, registers patient (Patient Service creates record and publishes patient.registered); 3. Appointment Service creates queue entry; 4. Nurse updates queue to 'Called'; 5. Doctor opens consultation (Clinical Service creates consultation record linked to patient_id); 6. Doctor records vitals, diagnosis, notes; 7. Doctor finalizes consultation (consultation.completed published). |
| Events Published | patient.registered, queue.called, consultation.completed |
| Expected Outcome | Consultation record linked to patient, consultation charge event sent to Billing Service. |
| Failure Scenario | Patient Service unavailable: use offline registration. Clinical Service unavailable: store consultation locally. |
| Recovery | Sync Service synchronizes offline transactions on reconnection. |

Mermaid Sequence Diagram — Workflow 1:

```mermaid
sequenceDiagram
  participant N as Nurse
  participant P as Patient Service
  participant A as Appointment Service
  participant D as Doctor
  participant C as Clinical Service
  participant B as Billing Service

  N->>P: Register Patient
  P-->>N: patient_id
  P->>A: patient.registered (event)
  N->>A: Issue Queue Number
  A-->>N: queue_number
  N->>A: Update Status → Called
  A->>D: Notification: patient called
  D->>C: Open Consultation (patient_id)
  D->>C: Record Vitals / Diagnosis
  D->>C: Finalize Consultation
  C->>B: consultation.completed (event)
  B-->>B: Add consultation line item to invoice
```

## 6.2 Workflow 2: Consultation to Laboratory and Result Retrieval

| **Attribute** | **Detail** |
| --- | --- |
| Starting Event | Doctor issues a laboratory investigation request during a consultation. |
| Actors | Doctor, Laboratory Personnel |
| Participating Services | Clinical Service, Laboratory Service, Billing Service, Notification Service |
| Sequence | 1. Doctor creates lab request in consultation (Clinical Service publishes labRequest.created); 2. Laboratory Service receives request; 3. Lab staff views worklist and updates status to In Progress; 4. Lab staff enters result values; 5. Lab staff validates results (status → Validated); 6. lab.results.validated event published; 7. Doctor receives in-app notification; 8. Billing Service adds lab charge to invoice; 9. Doctor views results in consultation view. |
| Events Published | labRequest.created, lab.results.validated |
| Expected Outcome | Validated results visible to Doctor. Lab charge added to invoice. |
| Failure Scenario | Lab Service unavailable: request stored in Clinical Service and retried. Doctor does not see results until lab service recovers. |
| Recovery | Retry policy on labRequest.created event publication. |

## 6.3 Workflow 3: Consultation to Prescription and Pharmacy Dispensing

| **Attribute** | **Detail** |
| --- | --- |
| Starting Event | Doctor creates a prescription during a consultation. |
| Actors | Doctor, Pharmacist |
| Participating Services | Clinical Service, Pharmacy Service, Billing Service |
| Sequence | 1. Doctor creates prescription in consultation; 2. Clinical Service publishes prescription.created; 3. Pharmacy Service receives prescription; 4. Pharmacist views prescription worklist; 5. Pharmacist verifies stock; 6. Pharmacist dispenses medicines; 7. Pharmacy Service deducts stock atomically; 8. dispensing.completed event published; 9. Billing Service adds dispensing charge to invoice. |
| Events Published | prescription.created, dispensing.completed |
| Expected Outcome | Medicines dispensed, stock updated, dispensing charge on invoice. |
| Failure Scenario | Insufficient stock: Pharmacist notified; partial dispensing (if allowed by PO) or procurement action. |

## 6.4 Workflow 4: Service Delivery to Billing and Payment

| **Attribute** | **Detail** |
| --- | --- |
| Starting Event | Any chargeable event (consultation.completed, lab.results.validated, dispensing.completed). |
| Actors | Cashier |
| Participating Services | Billing Service, Notification Service |
| Sequence | 1. Charge event received by Billing Service; 2. Invoice created or updated with new line item; 3. Cashier retrieves patient invoice; 4. Cashier records payment (cash, MoMo, or insurance); 5. Billing Service validates idempotency key; 6. Payment recorded; outstanding balance updated; 7. Receipt generated. |
| Events Published | payment.recorded |
| Failure Scenario | Duplicate payment submission: idempotency key returns existing record. MoMo integration unavailable: Cashier records manual reference. |

## 6.5 Workflow 5: User Authentication and Protected Service Access

| **Attribute** | **Detail** |
| --- | --- |
| Starting Event | User opens ClinicCare application. |
| Actors | Any user |
| Participating Services | Identity Service, API Gateway, All protected services |
| Sequence | 1. User submits credentials to Identity Service via API Gateway; 2. Identity Service validates credentials; 3. Identity Service issues access token; 4. User makes request to any protected endpoint through API Gateway; 5. API Gateway validates token with Identity Service; 6. API Gateway checks user role against required permission; 7. If authorized, request forwarded to target service; 8. If unauthorized, 403 returned. |
| Failure Scenario | Token expired: 401 returned; user prompted to re-authenticate. Account locked: access denied. |

## 6.6 Workflow 6: Offline Transactions and Synchronization

| **Attribute** | **Detail** |
| --- | --- |
| Starting Event | Device loses connectivity to local server. |
| Actors | Any clinical user, Admin, Sync Service |
| Participating Services | Sync Service, All source services |
| Sequence | 1. Device detects loss of connectivity; 2. Offline banner displayed; 3. User performs supported offline operations (registration, consultation, etc.); 4. Transactions stored locally with idempotency keys; 5. Device reconnects to server; 6. Sync Service initiates batch synchronization; 7. Each transaction submitted with idempotency key; 8. Target service processes or returns existing record (if key already seen); 9. Conflicts detected and flagged; 10. Admin reviews and resolves conflicts; 11. Sync complete; device returns to online mode. |
| Failure Scenario | Sync interrupted mid-batch: resume from last confirmed transaction. Conflict on patient ID: flag for Admin. |

# 7. Non-Functional Requirements

**NOTE:** *Where quantitative thresholds are not yet agreed, the requirement is marked [Open Decision]. Arbitrary values must not be treated as approved.*

| **NFR ID** | **Category** | **Requirement** | **Rationale** | **Status** |
| --- | --- | --- | --- | --- |
| NFR-01 | Performance | The system shall support approximately 180 concurrent outpatient visits per day without degradation of core workflows. | Clinic operational constraint. | Confirmed – threshold to be load-tested |
| NFR-02 | Performance | Patient search results shall be returned within 3 seconds for a patient registry of up to 50,000 records. | Clinical staff usability. | Open Decision – threshold to be agreed |
| NFR-03 | Availability | Core clinic workflows (registration, consultation, queue management) shall remain usable during local server availability for the target shift duration [Open Decision]. | Local-server deployment; not cloud-dependent. | Open Decision – uptime SLA to be defined |
| NFR-04 | Availability | Offline-supported operations shall remain available during network outages as defined in Module 10. | Multiple power cuts per week. | Confirmed – per offline operation list |
| NFR-05 | Security | Patient records shall only be accessible to users with an authenticated session and an authorized role. | Patient confidentiality requirement. | Confirmed |
| NFR-06 | Authentication | All protected API endpoints shall require a valid, unexpired authentication token. | Security baseline. | Confirmed |
| NFR-07 | Authorization | All access control decisions shall be based on user role as defined in the RBAC matrix (Section 4.3). | Security baseline. | Confirmed |
| NFR-08 | Privacy | Patient-identifiable information shall not be logged in application logs or error messages. | Patient confidentiality. | Confirmed |
| NFR-09 | Auditability | All significant user actions on patient data shall be recorded in an immutable audit log. | Regulatory and clinical governance. | Confirmed |
| NFR-10 | Data Integrity | The system shall prevent invalid, incomplete, and duplicate transactions across all modules. | Financial and clinical accuracy. | Confirmed |
| NFR-11 | Idempotency | All payment, dispensing, and synchronization transactions shall be idempotent. | Prevents duplicate financial records. | Confirmed |
| NFR-12 | Consistency | Cross-service operations shall follow documented eventual-consistency rules; temporary inconsistency is acceptable for defined workflows. | Microservices architecture. | Open Decision – consistency model per workflow to be agreed |
| NFR-13 | Scalability | Services shall be independently deployable to allow capacity increase for individual services without full system restart. | Microservices architecture principle. | Confirmed – local-server constraints apply |
| NFR-14 | Maintainability | Each microservice shall have documented API contracts and database schemas under version control. | Four-developer team; six-month deadline. | Confirmed |
| NFR-15 | Usability | Healthcare staff with no prior EHR experience shall be able to complete core workflows after one day of supervised training. | Low-cost Android tablets; variable digital literacy. | Open Decision – formal usability target to be agreed |
| NFR-16 | Localization | All user-facing text shall be available in both English and French. | Bilingual clinical environment. | Confirmed |
| NFR-17 | Device Compatibility | The frontend application shall run on low-cost Android tablets (minimum Android version TBD [Open Decision]) and two desktop browsers. | Hardware constraint. | Open Decision – minimum Android version to be confirmed |
| NFR-18 | Offline Resilience | Offline transactions shall not be lost due to device shutdown or battery failure during an offline session. | Multiple power cuts per week. | Open Decision – local persistence mechanism to be confirmed |
| NFR-19 | Backup | All service databases shall be backed up at a frequency agreed with the Product Owner [Open Decision]. | Clinical and financial data protection. | Open Decision – backup frequency and retention to be agreed |
| NFR-20 | Recovery | In the event of local server failure, the system shall be recoverable from the most recent backup with a Recovery Time Objective (RTO) agreed by the Product Owner [Open Decision]. | Business continuity. | Open Decision – RTO/RPO to be defined |
| NFR-21 | Monitoring | Service health endpoints shall be available for monitoring by the System Administrator. | Operational oversight. | Confirmed |
| NFR-22 | Documentation | API specifications, database schemas, service dependencies, and deployment procedures shall be documented and maintained under version control. | Four-developer team; onboarding. | Confirmed |

# 8. Database and Data Ownership Requirements

## 8.1 Data Ownership Matrix

**NOTE:** *Each microservice owns its data exclusively. No service may directly read from or write to another service**'**s database. Cross-service data access is through APIs or events.*

| **Microservice** | **Owned Entities** | **Data Responsibility** |
| --- | --- | --- |
| Patient Service | Patient records, patient_id, demographic data | Authoritative source for all patient identity information. |
| Appointment Service | Appointments, queue entries, queue statuses | Owns scheduling and queue data; references patient_id from Patient Service. |
| Clinical Service | Consultations, diagnoses, prescriptions, lab requests, vital signs | Owns all EMR data; prescriptions are logically owned here and published as events to Pharmacy. |
| Laboratory Service | Lab requests, results, result validations | Owns laboratory investigation data; receives request events from Clinical Service. |
| Pharmacy Service | Medicine catalogue, stock, dispensing transactions, batches | Owns all pharmacy inventory and dispensing data. |
| Billing Service | Invoices, line items, payments, receipts | Owns all financial transaction data; receives charge events from Clinical, Lab, Pharmacy. |
| Maternity Service | ANC enrollments, ANC visits, pregnancy records | Owns maternity data; references patient_id from Patient Service. |
| Identity Service | Users, roles, audit log entries, authentication tokens | Authoritative source for all authentication and access control data. |
| Reporting Service | Read-optimized event-derived aggregates and views | Owns reporting data store; derived from events; never modifies source service data. |
| Sync Service | Offline transaction queue, sync status, conflict records | Owns local transaction storage and synchronization state. |
| Notification Service | Notification queue, delivery logs | Owns notification dispatch state; references patient_id and event data. |

## 8.2 Cross-Service Data References

Cross-service data references use logical foreign keys — the ID of the referenced entity — not physical database foreign keys. Services are responsible for caching any read model data they need from other services rather than querying source service databases directly.

| **Service** | **References** | **Mechanism** |
| --- | --- | --- |
| Appointment Service | patient_id | Retrieved via Patient Service API or cached from patient.registered event. |
| Clinical Service | patient_id, doctor_id (user_id) | Patient ID via API; doctor ID from token claims. |
| Laboratory Service | patient_id, consultation_id, doctor_id | Received via labRequest.created event from Clinical Service. |
| Pharmacy Service | patient_id, prescription_id, consultation_id | Received via prescription.created event from Clinical Service. |
| Billing Service | patient_id, consultation_id, lab_request_id, dispensing_id | Received via charge events from source services; maintains local read model. |
| Maternity Service | patient_id | Retrieved via Patient Service API. |
| Reporting Service | patient_id, all entity IDs | Maintained in read models derived from consumed events. |

## 8.3 Data Retention and Audit

- Clinical records (consultations, diagnoses) must be retained for the period required by Cameroon health regulations. [Open Decision – confirm retention period with Medical Director/Legal]

- Financial transaction records are retained indefinitely for audit purposes.

- Audit log entries are immutable and must not be purged without explicit legal authorization.

- ANC and maternity records have specific legal retention requirements. [Open Decision – confirm]

## 8.4 Data Migration

The existing paper-based records will not be automatically migrated into ClinicCare at go-live. New patients will be registered as they present. Historical records will be referenced in the existing paper system.

**⚠ OPEN DECISION:** *Will any subset of existing patient data be digitized and loaded into ClinicCare before go-live? This would require a data migration plan and clinical validation.*

# 9. External System Integrations

**NOTE:** *All external integration details below are based on preliminary requirements. Provider-specific credentials, API specifications, and final integration contracts have not yet been confirmed. Each integration must be validated with the respective provider before implementation.*

## 9.1 SMS Provider

| **Attribute** | **Detail** |
| --- | --- |
| Purpose | Send appointment reminders, ANC appointment reminders, and queue call notifications to patients. |
| Trigger | appointment.scheduled event (24-hour reminder), queue.called event, ANC appointment created. |
| Data Exchanged | Recipient phone number, message text (English or French based on patient preference). |
| Authentication | Provider API key (provider not yet selected [Open Decision]). |
| Expected Response | Message acceptance confirmation with delivery ID; delivery status updates (optional). |
| Failure Handling | SMS delivery failure must be logged; must not block clinical workflows. Retry policy: TBD [Open Decision]. |
| Provider | NOT YET CONFIRMED [Open Decision] |

## 9.2 MTN Mobile Money

| **Attribute** | **Detail** |
| --- | --- |
| Purpose | Process patient payments via MTN Mobile Money. |
| Trigger | Cashier selects MTN MoMo as payment method. |
| Data Exchanged | Patient phone number, payment amount (XAF), transaction reference, merchant ID. |
| Authentication | MTN MoMo API credentials (not yet obtained [Open Decision]). |
| Expected Response | Transaction confirmation with MTN reference number; payment status. |
| Failure Handling | If the provider confirms rejection, do not record a payment and allow the Cashier to choose another method. If a network failure occurs after possible provider acceptance, preserve the attempt as uncertain for reconciliation using the provider reference; do not mark it failed or allow another payment method until reconciliation resolves the outcome. This handling remains proposed pending provider-contract approval. |
| Idempotency | MTN transaction reference stored; prevent duplicate recording if reference already exists. |
| Integration Details | NOT YET CONFIRMED [Open Decision]. Integration requires MTN Cameroon MoMo API access agreement. |

## 9.3 Orange Money

| **Attribute** | **Detail** |
| --- | --- |
| Purpose | Process patient payments via Orange Money. |
| Trigger | Cashier selects Orange Money as payment method. |
| Data Exchanged | Patient phone number, payment amount, transaction reference, merchant ID. |
| Authentication | Orange Money API credentials (not yet obtained [Open Decision]). |
| Expected Response | Transaction confirmation with Orange Money reference number. |
| Failure Handling | Same as MTN MoMo. |
| Integration Details | NOT YET CONFIRMED [Open Decision]. Requires Orange Cameroon API access agreement. |

## 9.4 Insurance Billing

| **Attribute** | **Detail** |
| --- | --- |
| Purpose | Support insurance claim capture and submission for insured patients. |
| Trigger | Cashier selects Insurance as payment method. |
| Data Exchanged | Insurer name, policy number, patient name, service codes, amounts. |
| Authentication | Insurer-specific credentials (not confirmed). |
| Workflow | NOT YET DEFINED [Open Decision]. Manual claim reference entry may be the initial approach. |
| Failure Handling | Claim submission failure recorded; manual follow-up required. |

## 9.5 District Health Service Reporting

| **Attribute** | **Detail** |
| --- | --- |
| Purpose | Provide mandatory monthly health statistics to the District Health Service. |
| Trigger | Monthly report generation (manual or scheduled [Open Decision]). |
| Data Exchanged | Aggregated patient counts, diagnosis frequencies, ANC visit counts, etc. |
| Format | NOT YET CONFIRMED [Open Decision]. Format and submission channel to be agreed with the District Health Service. |
| Authentication | Submission channel authentication TBD. |

# 10. Assumptions, Constraints, and Open Questions

## 10.A Confirmed Assumptions

| **#** | **Assumption** |
| --- | --- |
| A-01 | The system will be deployed on a local server at the clinic premises. No dependency on a public cloud provider for core operations. |
| A-02 | All clinical staff (Nurses, Doctors, Laboratory, Pharmacy) will use Android tablets as their primary device. |
| A-03 | Two desktop computers are available for administration, finance, and reception. |
| A-04 | The system must support English and French in all user-facing interfaces. |
| A-05 | Approximately 180 outpatients are served per day. This is the baseline load for performance planning. |
| A-06 | Power and network interruptions occur multiple times per week. Offline operation for core workflows is not optional. |
| A-07 | Patient confidentiality and role-based access control are mandatory requirements. |
| A-08 | The existing paper patient records will not be automatically migrated. New registrations begin at go-live. |
| A-09 | The system will use a microservices architecture with service-owned databases. |
| A-10 | The initial outpatient go-live target is six months from project restart. |

## 10.B Project Constraints

| **#** | **Constraint** | **Impact** |
| --- | --- | --- |
| C-01 | Remaining budget: 18 million XAF. | Technology choices must favour open-source or low-cost solutions. |
| C-02 | Development team: 4 developers. | Microservice boundaries must be clear but not over-engineered. |
| C-03 | Local-server deployment only; no cloud hosting. | Offline operation and synchronization must be robustly designed. |
| C-04 | Low-cost Android tablets; variable network quality. | Frontend must be lightweight; offline mode must be reliable. |
| C-05 | Six-month outpatient go-live. Full system delivery in a later phase. | MVP scope must be agreed and protected from scope creep. |
| C-06 | No dedicated infrastructure or DevOps specialist on the team. | Deployment must be manageable by developers with documentation. |

## 10.C Unresolved Product Owner Decisions

**NOTE:** *These items must be resolved before the corresponding module enters development. Items are ordered by implementation impact.*

| **#** | **Open Decision** | **Module(s) Affected** | **Priority** |
| --- | --- | --- | --- |
| OD-01 | Patient ID format: prefix, numeric length, and check-digit algorithm. | Patient | Critical – blocks Patient Service development |
| OD-02 | Authentication token type (JWT vs session) and token lifetime. | Identity, All | Critical – blocks all module development |
| OD-03 | Which operations are confirmed to work offline? | Sync, All | Critical – blocks Sync Service design |
| OD-04 | Conflict resolution policy per record type, including the approved reviewers and whether resolution is manual or automated. | Sync | Critical – blocks Sync Service design |
| OD-05 | SMS provider selection and API credentials. | Appointment, Maternity, Notification | High – blocks Notification Service |
| OD-06 | MTN Mobile Money and Orange Money API credentials and integration contract. | Billing | High – blocks payment integration |
| OD-07 | Insurance billing workflow and claim calculation formula. | Billing | High – blocks insurance payment flow |
| OD-08 | Can a finalized consultation record be amended? If so, by whom and with what process? | Clinical | High – affects EMR data model |
| OD-09 | Can prescriptions be partially dispensed across multiple visits? | Pharmacy | High – affects Pharmacy data model |
| OD-10 | Who may approve/validate laboratory results (entering technician or senior)? | Laboratory | High – affects Lab workflow |
| OD-11 | ICD-10 version and code list to be used. | Clinical, Reporting | Medium – required before EMR is tested |
| OD-12 | ANC clinical fields: LMP/EDD range validation, risk flag categories, foetal heart rate ranges. | Maternity | Medium – requires clinical sign-off |
| OD-13 | Payment reversal/void policy and authorization level. | Billing | Medium |
| OD-14 | District Health Service monthly report format and submission channel. | Reporting | Medium |
| OD-15 | Backup frequency, retention period, and RTO/RPO. | Infrastructure | Medium |
| OD-16 | Password complexity requirements. Account lockout is superseded by the approved no-lockout and Gateway IP-throttling policy in BR-SEC-06. | Identity | Medium |
| OD-17 | Minimum Android version for client application. | Frontend, Infrastructure | Medium |
| OD-18 | Dashboard data refresh interval. | Reporting | Low |
| OD-19 | Offline cash payment recording: is this required? | Billing, Sync | Medium |
| OD-20 | Clinical data retention periods per Cameroon health regulations. | All clinical modules | Medium – required before production deployment |

# 11. Requirements Traceability Matrix

**NOTE:** *This matrix provides a representative sample of requirements mapped to user stories, microservices, and acceptance tests. The full matrix must be maintained as a living document throughout development.*

| **Req. ID** | **Module** | **User Story** | **Microservice** | **API / Event** | **Acceptance Test** |
| --- | --- | --- | --- | --- | --- |
| FR-PAT-01 | Patient Mgmt | As a Nurse I want to register a new patient | Patient Service | POST /patients | AT-PAT-01: Register with valid data → patient ID returned |
| FR-PAT-02 | Patient Mgmt | As a Nurse I want a unique patient ID | Patient Service | POST /patients | AT-PAT-02: No duplicate IDs in a 10,000-registration test |
| FR-PAT-07 | Patient Mgmt | As a Nurse I want duplicate warnings | Patient Service | POST /patients | AT-PAT-07: Same name+DOB → warning displayed |
| FR-APT-06 | Appointments | As a Nurse I want to issue queue numbers | Appointment Service | POST /queue | AT-APT-06: Walk-in → sequential queue number assigned |
| FR-APT-10 | Appointments | As a patient I want an SMS reminder | Notification Service | appointment.scheduled event | AT-APT-10: Appointment scheduled → SMS logged within 60s |
| FR-EMR-06 | Clinical EMR | As a Doctor I want to record ICD-10 diagnoses | Clinical Service | POST /consultations | AT-EMR-06: ICD-10 code stored with consultation |
| FR-EMR-08 | Clinical EMR | As a Doctor I want to issue prescriptions | Clinical Service | POST /prescriptions; prescription.created event | AT-EMR-08: Prescription event received by Pharmacy within 5s |
| FR-LAB-05 | Laboratory | As lab staff I want to validate results | Laboratory Service | POST /lab-requests/{id}/validate | AT-LAB-05: Validated result visible to Doctor; unvalidated not |
| FR-PHA-06 | Pharmacy | As a Pharmacist I want atomic stock deduction | Pharmacy Service | POST /dispensing | AT-PHA-06: Concurrent dispensing test shows no over-dispensing |
| FR-BIL-10 | Billing | As a Cashier I want idempotent payments | Billing Service | POST /payments | AT-BIL-10: Same idempotency key returns the existing payment; identical details with a different key create separate records |
| FR-ANC-01 | Maternity | As a Nurse I want to register ANC patients | Maternity Service | POST /anc/enrollments | AT-ANC-01: Enrollment record created with LMP and EDD |
| FR-REP-08 | Reporting | As Admin I want role-restricted reports | Reporting Service | GET /reporting/financial | AT-REP-08: Cashier cannot access clinical reports → 403 |
| FR-SEC-07 | Identity | As Admin I want an audit log | Identity Service | POST /audit (internal) | AT-SEC-07: Patient record access creates audit entry |
| FR-SYN-08 | Sync | As a user I want idempotent sync | Sync Service | POST /sync/batch | AT-SYN-08: Same batch submitted twice → one set of records |
| NFR-05 | Security (all) | N/A – system-wide security requirement | API Gateway + Identity | POST /auth/validate | AT-NFR-05: Unauthenticated request to any endpoint → 401 |

# 12. Approval and Sign-Off

This document is a baseline draft. It becomes binding upon signature by all required approvers. Sections marked as 'Open Decision' must be resolved and the document updated before development of the corresponding module begins.

| **Role** | **Name** | **Signature** | **Date** |
| --- | --- | --- | --- |
| Product Owner / Medical Director | Dr. Ngwa Mirabel | _______________________ | ___________ |
| Clinical Representative (Nursing Supervisor) | Mrs. Mbah Grace | _______________________ | ___________ |
| Technical Lead |  | _______________________ | ___________ |
| Scrum Master |  | _______________________ | ___________ |
| Testing Representative |  | _______________________ | ___________ |

By signing above, the approver confirms that they have reviewed this Functional Requirements Specification and that it accurately represents the agreed requirements to the best of their knowledge, subject to the open decisions identified in Section 10.

## Outstanding Product Owner Decision Summary

**NOTE:** *The following table is a quick reference for decisions that must be resolved before implementation. Full details are in Section 10.C.*

| **Decision ID** | **Decision Required** | **Priority** |
| --- | --- | --- |
| OD-01 | Patient ID format and check-digit algorithm. | Critical |
| OD-02 | Authentication token type and lifetime. | Critical |
| OD-03 | Confirmed list of offline-supported operations. | Critical |
| OD-04 | Conflict resolution policy per record type. | Critical |
| OD-05 | SMS provider selection. | High |
| OD-06 | Mobile Money API credentials and contract. | High |
| OD-07 | Insurance billing formula and workflow. | High |
| OD-08 | Finalized consultation amendment policy. | High |
| OD-09 | Partial dispensing policy. | High |
| OD-10 | Laboratory result validation authority. | High |

Santé Plus Polyclinic · Bamenda · CONFIDENTIAL          Page
