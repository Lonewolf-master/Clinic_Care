**CLINICCARE  |  PATIENT MANAGEMENT MODULE  |  CONSOLIDATED SPECIFICATION**

**CLINICCARE**

Patient Management Module

Consolidated Functional Requirements, Acceptance Criteria, Constraints, User Stories, Product Backlog and Logical Schema

**Santé Plus Polyclinic  ·  Bamenda, Cameroon**

| **Document reference** | CC-PAT-SPEC-v1.2 |
| --- | --- |
| **Version** | 1.2 - Consolidated baseline with Product Owner decisions applied |
| **Date** | 4 December 2026 |
| **Source documents** | ClinicCare FRS v1.0 (legacy) and ClinicCare SRS v1.0 (baseline) |
| **Module owner** | Patient Service |
| **Planned sprint** | Sprint 2 (per SRS v1.0) |
| **Status** | DRAFT - Three Product Owner decisions applied; remaining open decisions and formal stakeholder approval pending |
| **Classification** | Confidential - Project Use Only |

*Prepared from the two ClinicCare source specifications. Source requirement IDs are retained as references; consolidated IDs are introduced only to remove ID collisions.*

# Document Control

| **Attribute** | **Value** |
| --- | --- |
| Document title | ClinicCare – Patient Management Module Consolidated Specification |
| Supersedes / consolidates | Patient Management portions of CC-FRS-v1.0 and CC-SRS-v1.0 |
| Prepared for | Product Owner / Medical Director, Santé Plus Polyclinic |
| Reviewers | Product Owner, Medical Director, Nursing Supervisor, Technical Lead, QA Lead, Database Designer |
| Approval status | Pending formal sign-off. Product Owner decisions dated 4 December 2026 are incorporated; other open decisions remain listed in Section 11. |

## Revision History

| **Version** | **Date** | **Change** |
| --- | --- | --- |
| 1.0 | December 2026 | Source specifications: CC-FRS-v1.0 and CC-SRS-v1.0. |
| 1.1 | 4 December 2026 | Merged every legacy Patient Management FRS requirement (12) and every SRS M1 requirement (8); added source traceability, conflict register, user stories, proposed backlog and consolidated logical schema. |
| 1.2 | 4 December 2026 | Applied PO decisions: primary phone mandatory; internal UUID + human-readable ClinicCare ID; next of kin and emergency contact maintained as separate contact records. Updated criteria, backlog, schema and decision register. |

## How to read this document

“Legacy FRS” refers to Section 5.1 of ClinicCare_FRS_v1.0.docx. “SRS baseline” refers to Section 4.1 and related sections of ClinicCare_SRS_v1.0.docx. The SRS uses some of the same FR-PAT identifiers for different requirement meanings. To prevent ambiguity, this document assigns CMP-PAT-001 through CMP-PAT-020 as consolidated identifiers while retaining the exact source IDs in the requirement register.

SHALL = mandatory requirement in the SRS. Must Have / Should Have = priority labels shown by the legacy FRS. [PROPOSED] = technical proposal not approved. OD = open decision. TBD = value not yet decided.

> Important baseline issue: the SRS states that original FRS requirements are preserved, but its Patient Management FR-PAT numbering does not preserve the legacy meanings. Example: legacy FR-PAT-05 is patient search; SRS FR-PAT-05 is the printable patient card/barcode. The SRS traceability table maps these same IDs as though they were equivalent and does not account for legacy FR-PAT-09 through FR-PAT-12. This specification retains all 20 source statements under CMP-PAT identifiers. Product Owner decisions on phone requiredness, dual identifiers and distinct contact categories are applied in v1.2; remaining discrepancies are tracked in Section 11.

# 1. Purpose, Scope and Module Boundary

## 1.1 Purpose

This specification defines the consolidated requirements for ClinicCare Patient Management only. It establishes a single reviewable source for patient registration, identification, demographic/contact information, patient photographs, search, duplicate handling, patient history, record updates, deactivation, offline registration, service interfaces, access control and the logical patient data model.

## 1.2 In-scope capabilities

- Create a central and authoritative patient registry owned by the Patient Service.

- Generate and maintain a unique permanent patient identity, plus a provisional local identity for offline registration.

- Capture required and optional demographic, contact and next-of-kin/emergency-contact information.

- Capture and display patient photographs; generate printable patient cards or wristbands with a barcode/QR code.

- Search by patient identifier, name, phone number and date of birth; display multi-match results.

- Detect possible duplicates, require a deliberate user decision, and audit the decision.

- Update non-clinical patient details while retaining an audit history of previous values.

- Show patient registration details and a longitudinal summary of linked encounters, laboratory results, prescriptions and payments subject to role permissions.

- Prevent physical deletion of referenced records and support controlled record deactivation.

- Support offline registration, provisional identifiers and synchronization when LAN connectivity returns.

## 1.3 Out of scope / owned by other modules

The Patient Service owns patient identity and demographic data. It does not own the clinical encounter, laboratory result, prescription, appointment, invoice or payment record. These records are owned by their respective services and are linked to the patient through the stable patient identifier. Patient Management may retrieve and present permitted history information, but it must not become the system of record for those domain records.

## 1.4 Actors and stakeholders

| **Actor / role** | **Patient Management responsibilities** | **Access boundary** |
| --- | --- | --- |
| Nurse (primary) | Register patients; search and retrieve records; update non-clinical demographics; resolve duplicate warnings; perform offline registration. | Create/update patient demographics; read permitted patient history (read-only). |
| Admin | Register or maintain patient records; administer record deactivation; oversee records and audit history. | Create/update; deactivate with mandatory reason. Clinical-history visibility remains subject to approved role policy. |
| Doctor | Find a patient and review patient summary/history in support of care. | Read-only patient demographics; clinical view limited by applicable access policy. |
| Cashier | Find patients for billing workflows and view billing-related history. | Limited patient lookup and billing-only history; no patient registration/edit. |
| Laboratory / Pharmacy | Identify patients linked to orders, results and prescriptions. | Limited/read-only identity view only, as allowed by role matrix. |
| Patient Service | Own patient identity data, generate identifiers, serve search/detail APIs and publish patient events. | Authoritative owner of patient records. |
| Identity / API Gateway / Sync Service | Authenticate/authorize users, route requests, audit access and synchronize offline operations. | Supporting services; do not own patient demographic records. |

# 2. Functional Overview and Operating Rules

A nurse or administrator opens the registration form, enters patient information and submits it. The Patient Service validates the request, performs duplicate checks, assigns both an internal UUID (patientId) and a human-readable ClinicCare ID (clinicId) when online, saves the record and returns confirmation. If a duplicate candidate is found, the user sees matching record(s) and must select an explicit resolution. When offline, the client stores the registration locally with a provisional UUID; synchronization later resolves it to the server-assigned patientId and clinicId. Other modules use patientId as the stable cross-service reference.

## 2.1 Preconditions and postconditions

| **Operation** | **Preconditions** | **Postconditions** |
| --- | --- | --- |
| Register new patient | User is authenticated; user has Nurse or Admin role; all mandatory data including primary phone, next-of-kin name/phone and village/neighbourhood is valid; duplicate candidates have been reviewed. | Patient record exists with unique internal UUID and unique ClinicCare ID, ACTIVE status and all approved mandatory data; registration event is auditable. |
| Update patient record | Patient exists; user is authenticated and has Nurse or Admin role. | Permitted demographic/contact changes are saved; previous values are retained in audit history. |
| Search patient | User is authenticated with a permitted role; at least one search criterion is provided. | Matching records are returned subject to access rules; access is audited. |
| View patient history | Patient exists; user has an appropriate role and permitted scope. | Only the role-permitted history categories are shown; history is paginated and date-sortable. |
| Deactivate patient | Patient exists; user is Admin; mandatory reason is supplied. | Record is marked inactive without physical deletion; remains searchable and visually distinguished. |
| Offline registration | Nurse is authenticated with a valid offline session and local encrypted storage is available. | Local record is saved with provisional UUID and enters synchronization queue. |

# 3. Consolidated Functional Requirements and Acceptance Criteria

The following register retains all 12 legacy FRS Patient Management requirements and all 8 SRS M1 requirements as separate source statements (20 in total). Since their FR-PAT identifiers collide, each row receives a unique CMP-PAT identifier. The three Product Owner decisions recorded on 4 December 2026 are applied in the criteria, schema and backlog below.

| **Consolidated ID** | **Source requirement ID** | **Functional requirement** | **Acceptance criteria** | **Priority / status** |
| --- | --- | --- | --- | --- |
| CMP-PAT-001 | Legacy FRS FR-PAT-01 | The system shall allow authenticated Nurse or Admin users to register new patients by capturing required demographic and contact information. | Given an authenticated Nurse/Admin submits a complete registration form with no unresolved duplicate, a patient record is created and a unique patient ID is displayed. The legacy FRS acceptance target is confirmation within 2 seconds. | Must Have |
| CMP-PAT-002 | Legacy FRS FR-PAT-02 | The system shall generate a unique, non-repeating, permanent patient identification number for every successfully registered patient. | No two patients share an ID. An ID is permanent and is never reused, including after record archival/deactivation. The format must be confirmed and consistent. | Must Have |
| CMP-PAT-003 | Legacy FRS FR-PAT-03 | The system shall capture mandatory demographic information: full name, date of birth, biological sex and registration date. | Registration is rejected when any mandatory field is missing. The missing field is specifically identified. DOB must be in the past; the legacy data dictionary specifies not more than 120 years ago. Registration date is system-generated and not editable. | Must Have |
| CMP-PAT-004 | Legacy FRS FR-PAT-04 | The legacy FRS describes phone number, residential address and emergency-contact details as optional contact information. Under the approved consolidated baseline, primary phone is mandatory; residential address and emergency-contact name/phone remain optional. Emergency-contact fields are distinct from next-of-kin fields. | A primary phone number must be supplied and must pass Cameroon format validation. Residential address and emergency-contact name/phone may be omitted; when supplied, they are stored and validated. The emergency contact is stored separately from the next of kin. This is the Product Owner-approved resolution of the legacy optional-phone wording versus the SRS mandatory-phone rule. | Should Have |
| CMP-PAT-005 | Legacy FRS FR-PAT-05 | The system shall allow authenticated users to search patients by human-readable ClinicCare ID (clinicId), internal patient UUID (patientId, where permitted), full name, phone number or date of birth. | Search supports clinicId and patientId where permitted, plus name, phone and DOB. For 50,000 patient records, results meet the legacy target of within 3 seconds; the SRS has a tighter 2-second target in CMP-PAT-016. | Must Have |
| CMP-PAT-006 | Legacy FRS FR-PAT-06 | The system shall display a list of matching results when a search returns more than one record. | When multiple records match, a result list is shown. Partial-name searches return records whose first or last name contains the search string, up to a configurable maximum. | Must Have |
| CMP-PAT-007 | Legacy FRS FR-PAT-07 | The system shall detect potential duplicate registrations when a new patient name and date of birth match an existing record, and display a warning. | An exact name + DOB match triggers a duplicate warning before registration can proceed. The SRS extends the detection rule to include same phone number in CMP-PAT-018. | Must Have |
| CMP-PAT-008 | Legacy FRS FR-PAT-08 | The system shall allow an authorized user to override a duplicate warning and proceed only after explicitly confirming that the new patient is a distinct individual. | Only an authorized registering user can proceed after a deliberate confirmation action. The override event is recorded in the audit log. | Must Have |
| CMP-PAT-009 | Legacy FRS FR-PAT-09 | The system shall allow authenticated Nurse or Admin users to update non-clinical patient information, including name, contact details and address. | Permitted updates are saved and reflected immediately. Previous values are retained in an audit history. | Must Have |
| CMP-PAT-010 | Legacy FRS FR-PAT-10 | The system shall display the patient registration date, assigned patient ID and visit-history summary on the patient detail screen. | The patient detail screen presents registration date, assigned identifier and visit history associated with that patient ID. FRS labels this requirement Should Have. | Should Have |
| CMP-PAT-011 | Legacy FRS FR-PAT-11 | The system shall prevent deletion of an active patient record that has associated clinical, billing or laboratory records. | Attempting to delete a referenced active record is rejected and the user is informed that associated records exist. Physical deletion is not permitted while those references exist. | Must Have |
| CMP-PAT-012 | Legacy FRS FR-PAT-12 | The system shall support offline patient registration, storing the record locally until synchronization. | When the network is unavailable, a registration is stored locally and receives a provisional ID. On synchronization a permanent server ID is assigned. | Must Have |
| CMP-PAT-013 | SRS baseline FR-PAT-01 | The system shall generate a unique patient identifier for every registered patient. | On Nurse/Admin submission, the service creates the patient with ACTIVE status and a unique identifier. The SRS proposed clinic ID format is CC-YYYY-NNNNNN; a check-digit algorithm is TBD under OD-01. If ID generation fails, the transaction is rolled back and an error is logged. | SHALL / Mandatory; blocked by OD-01 |
| CMP-PAT-014 | SRS baseline FR-PAT-02 | The system shall capture and store core demographics: required full name, DOB, sex, primary phone number, next-of-kin name and phone, and village/neighbourhood. Optional fields: email, national ID number, insurance number and the separate emergency-contact details. | All required values are present before save. Primary phone and next-of-kin phone match the Cameroonian format: 9 digits starting with 6 or 2. DOB is not in the future. Next-of-kin details are required and are captured in fields separate from the optional emergency-contact name/phone fields. Optional values may be absent. | SHALL / Mandatory; DOB maximum-age decision remains open |
| CMP-PAT-015 | SRS baseline FR-PAT-03 | The system shall support patient photograph capture from the Android tablet camera or file upload. | The uploaded/captured image is JPEG and no larger than 2 MB. Photo is displayed on the patient summary card in clinical views. Stored photo reference uses an internal storage URL. | SHALL / Mandatory |
| CMP-PAT-016 | SRS baseline FR-PAT-04 | The system shall provide patient search by name, ClinicCare ID (clinicId), internal patient UUID (patientId, where permitted), phone number and date of birth. | Search returns results within 2 seconds for 50,000 records. Partial name search is supported with a minimum of 3 characters. Result rows show the ClinicCare ID, full name, DOB and photo thumbnail; patientId remains available for authorized internal references. | SHALL / Mandatory |
| CMP-PAT-017 | SRS baseline FR-PAT-05 | The system shall generate a printable patient card or wristband barcode for use at the clinic. | Card content includes human-readable ClinicCare ID (clinicId), patient name, DOB and barcode. Barcode format is Code 128 or QR code, dependent on final clinicId format under OD-01. | SHALL / Mandatory; blocked by OD-01 / printer decision |
| CMP-PAT-018 | SRS baseline FR-PAT-06 | The system shall detect and flag potential duplicate registrations before saving. | A duplicate warning is triggered for same name + DOB OR same phone number. Existing candidate records are presented and the registering user must choose merge, link or proceed as new. The deduplication decision is recorded in the audit log. Merge/link semantics require specification. | SHALL / Mandatory |
| CMP-PAT-019 | SRS baseline FR-PAT-07 | The system shall maintain a complete patient history including all encounters, lab results, prescriptions and payments. | Doctor can access all permitted history. Nurse has read-only history access. Cashier sees billing history only. History is paginated and sortable by date. Other roles remain limited by the approved access matrix. | SHALL / Mandatory; access scope to approve |
| CMP-PAT-020 | SRS baseline FR-PAT-08 | The system shall support patient record deactivation (soft delete) without data loss. | Deactivated records remain searchable but are visually distinguished. Only Admin may deactivate. A deactivation reason is mandatory. This complements legacy restriction on physical deletion in CMP-PAT-011. | SHALL / Mandatory |

# 4. Business Rules, Constraints and Dependencies

## 4.1 Consolidated business rules

| **Rule ID** | **Rule** | **Source / status** |
| --- | --- | --- |
| BR-PAT-01 | Every patient has a unique patient ID; no ID may be assigned twice. | Legacy FRS; confirmed. |
| BR-PAT-02 | Patient IDs are permanent and must never be reused, including after archival/deactivation. | Legacy FRS; confirmed. |
| BR-PAT-03 | Exact name + DOB match triggers a duplicate warning; override requires explicit confirmation. | Legacy FRS; confirmed. |
| BR-PAT-04 | Do not physically delete patient records while clinical, billing or laboratory records reference the patient ID. | Legacy FRS; confirmed. |
| BR-PAT-05 | Patient ID prefix, length and check digit must be agreed with the Product Owner. | Legacy FRS / OD-01; open. |
| BR-PAT-06 | Offline-created patients receive a provisional ID and final identity on first successful synchronization. | Legacy FRS; proposed by FRS; expanded by SRS offline/sync requirements. |
| SRS-BRL-01 | Same name + DOB OR same phone triggers a duplicate warning; user explicitly chooses merge, link or new record; decision audited. | SRS baseline; mandatory. |
| SRS-BRL-02 | An encounter may not be created without a valid, active patient record. | SRS baseline cross-module rule; Patient Service must expose active status. |
| SRS-PAT-RULE-09 | Deactivation is soft delete; record remains searchable, Admin-only and requires a reason. | Derived from SRS FR-PAT-08; mandatory. |
| SRS-PAT-RULE-10 | Patient data access is role-controlled; API Gateway and each microservice enforce authorization. | SRS NFR-SEC-02 / SRS-SEC-03 / SRS-SEC-04. |
| PO-DEC-01 | Primary patient phone number is mandatory for every patient registration in the consolidated v1.2 baseline. | Product Owner decision, 4 Dec 2026; supersedes legacy optional-phone rule. |
| PO-DEC-02 | Every patient has both an internal UUID (patientId) and a human-readable ClinicCare identifier (clinicId). They are separate unique identifiers with different purposes. | Product Owner decision, 4 Dec 2026; exact clinicId format/check digit remains OD-01. |
| PO-DEC-03 | Next-of-kin and emergency contact are separate contact categories and shall be stored in separate fields. | Product Owner decision, 4 Dec 2026; next of kin is mandatory under SRS; emergency contact remains optional under legacy FRS. |

## 4.2 Patient-module constraints

| **Constraint area** | **Constraint / requirement** |
| --- | --- |
| Data capture | Primary phone is mandatory (Product Owner decision, 4 Dec 2026). Next-of-kin name/phone are mandatory under SRS. Emergency-contact name/phone are separate optional fields retained from legacy FRS. Residential address and optional alternate phone may be omitted. |
| Date of birth | Legacy field validation says DOB not more than 120 years ago; SRS Patient Entity says not more than 150 years ago. Both agree DOB must not be future. |
| Patient identifier | Two identifiers are required: internal UUID patientId and human-readable clinicId (Product Owner approved). The clinicId candidate format CC-YYYY-NNNNNN plus check digit remains subject to OD-01; uniqueness, sequence and check-digit rules must be finalized before implementation. |
| Record lifecycle | SRS status enum is ACTIVE / INACTIVE / DECEASED; legacy data model has is_active Boolean. SRS deactivation must retain data. Referenced patient records cannot be physically deleted. |
| Performance | Patient search ≤2 seconds on 50,000 records (SRS NFR-PERF-02); standard clinical API response ≤2 seconds at ≤20 concurrent users (NFR-PERF-01). Legacy search target is ≤3 seconds. |
| Scale | SRS-SCL-02 specifies support for at least 500,000 patient records before architectural changes are required. SRS-SCL-01 specifies at least 50 concurrent users. |
| Offline mode | Registration works offline. Local Android storage is encrypted SQLite; provisional IDs and idempotent sync operations are required. Patient search offline is limited to locally cached records and may be stale. |
| Network / deployment | Core operation is hosted on-premises over clinic LAN; no cloud dependency for core clinical operations. Internet is intermittent. Android tablet is a primary interface. |
| Client environment | Android ≥10 is a stated SRS constraint. Camera/file upload is required for photos; printer model and barcode/wristband equipment remain TBD. |
| Language / locale | All user-facing labels, prompts and errors must support English and French. Date format is DD/MM/YYYY. |
| Security | Valid JWT and role-based permissions are required. Authorization is enforced at API Gateway and service layer. Patient PII/PHI access is restricted by role. |
| Encryption | SRS proposes HTTPS TLS 1.2+ and AES-256 or equivalent encryption at rest for PHI; Android local database encryption via SQLCipher or equivalent. Encryption choices marked PROPOSED require architecture approval. |
| Audit | Patient registration, search access, updates, deduplication decision and deactivation must be auditable. SRS audit log is append-only and retained for at least 7 years. |
| Privacy / legal | SRS references Cameroon Law No. 2010/012 and requires a legal compliance review before go-live. Legal interpretation and retention requirements require qualified review. |
| Delivery | Patient Management is planned for Sprint 2. Overall project constraints recorded by SRS: 4 developers, 6 months / 8 sprints and total project budget 18,000,000 XAF. |

## 4.3 Dependencies

| **Dependency** | **Why Patient Management needs it** | **Status / owner** |
| --- | --- | --- |
| Identity Service / API Gateway | Authenticate user, verify role, enforce request authorization and provide registeredBy identity. | Required; Identity Service owns user accounts. |
| Sync Service | Persist offline registration, provisional UUIDs, synchronize and resolve IDs; prevent duplicate sync submissions. | Required; Sync Service owns synchronization. |
| Patient ID decision OD-01 | Choose patient-facing identifier format, check digit and barcode/QR implications. | CRITICAL; Product Owner. |
| Database engine OD-03 | Logical Patient Entity exists, but physical schema/indexes and engine-specific implementation depend on database selection. | Open; Technical Lead / Architect. |
| Barcode printer / format | Print patient card or wristband; validate printer model, print dimensions and barcode readability. | TBD; Product Owner / IT. |
| Clinical, Appointment, Billing, Lab, Pharmacy services | Consume stable patient ID and supply linked history data under service contracts. | Required cross-service integration. |
| Legal / privacy review | Validate lawful handling of patient identity and health-related information. | Open; Polyclinic Administration / legal counsel. |

# 5. User Stories and Acceptance Criteria

Stories below are derived from the combined FRS/SRS requirements for planning and acceptance. They do not replace the detailed functional requirements in Section 3.

| **Story ID** | **User story** | **Traceability** | **Acceptance criteria** | **Priority** |
| --- | --- | --- | --- | --- |
| US-PAT-01 | As a Nurse, I want to register a new patient so that the clinic has one authoritative digital record. | CMP-PAT-001, 003, 004, 013, 014 | A valid Nurse/Admin submission includes a primary phone, required next-of-kin details and village/neighbourhood; emergency contact is a separate optional contact. Missing mandatory values are identified; both IDs are assigned online. | Must |
| US-PAT-02 | As a Nurse or Admin, I want a unique permanent patient identifier so that patient records can be linked safely across modules. | CMP-PAT-002, 013, 017 | Each patient has a unique internal UUID and a unique human-readable ClinicCare ID; neither is reused. Both are available in the patient profile; the clinicId display format/check digit follows OD-01. | Must |
| US-PAT-03 | As an authorized staff member, I want to search by ID, name, phone or DOB so that I can retrieve the correct patient quickly. | CMP-PAT-005, 006, 016 | Search by clinicId, patientId where permitted, name, phone or DOB; partial name substring search is supported; 50,000-record search returns within 2 seconds; results show ClinicCare ID, name, DOB and photo thumbnail. | Must |
| US-PAT-04 | As a Nurse, I want to see possible duplicate records before saving so that duplicate patient identities are avoided. | CMP-PAT-007, 018 | Same name + DOB or same phone produces a warning; candidate records are displayed; user must select merge, link or new; the decision is audited. | Must |
| US-PAT-05 | As a Nurse, I want to confirm that a flagged patient is a distinct person so that a legitimate new record can be created. | CMP-PAT-008, 018 | Proceed-as-new requires deliberate confirmation by an authorized user and creates an audit entry. | Must |
| US-PAT-06 | As a Nurse or Admin, I want to update demographic and contact details so that patient information remains current. | CMP-PAT-009 | Only authorized users can update; changes are saved immediately; before/after values are retained in audit history. | Must |
| US-PAT-07 | As a clinical user, I want to view a patient summary and history so that prior visits and care information can be considered. | CMP-PAT-010, 019 | Summary shows registration date, patient ID and visit history; history includes encounters, lab results, prescriptions and payments according to permissions; pagination and date sorting work. | Must / Should for legacy summary |
| US-PAT-08 | As a Nurse, I want to capture a patient photo so that staff can visually identify the correct record. | CMP-PAT-015 | Camera or file upload accepts JPEG up to 2 MB and displays the stored image on the patient summary card in clinical views. | Must |
| US-PAT-09 | As a registration clerk, I want to print a patient card or wristband so that the patient can be identified by a barcode/QR code. | CMP-PAT-017 | Card displays the human-readable ClinicCare ID (clinicId), name, DOB and scannable Code 128 or QR code after OD-01 and printer details are approved. | Must |
| US-PAT-10 | As an Admin, I want to deactivate an obsolete patient record without deleting its history so that it is not treated as active. | CMP-PAT-011, 020 | Admin-only action requires a reason; inactive record stays searchable and visibly inactive; referenced records are not physically deleted. | Must |
| US-PAT-11 | As a Nurse working during a network outage, I want to register a patient offline so that clinic operations can continue. | CMP-PAT-012, FR-SYN-01 to 05 | Record is stored in encrypted local storage with provisional UUID; it synchronizes after reconnect; retries are idempotent and conflicts are logged. | Must |
| US-PAT-12 | As a Cashier, I want limited patient lookup and billing history so that I can identify a patient without seeing unrelated clinical data. | CMP-PAT-005, 019; SRS-SEC-04 | Cashier can retrieve only the minimum patient identity data needed for billing and billing-only history; unrelated clinical data is not exposed, subject to the final access-policy decision. | Must |

# 6. Product Backlog (Proposed Consolidated Backlog)

This is a proposed sprint-ready decomposition derived from the requirements. The SRS places Patient Management in Sprint 2. No story-point estimates, team capacity allocations or sprint commitment are provided by either source; these remain for the Scrum Master and Product Owner.

| **PBI ID** | **Backlog item** | **Story** | **Requirements** | **Definition of done (summary)** | **Priority** | **Target** | **Dependencies / decisions** |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PBI-PAT-01 | Patient registration form and data validation | US-PAT-01 | CMP-PAT-001, 003, 004, 014 | Nurse/Admin can enter all mandatory fields including primary phone and next-of-kin details; emergency-contact fields are separate and optional; field-level errors are shown; save and confirmation work. | Must | Sprint 2 | Identity Service; approved mandatory-field rules |
| PBI-PAT-02 | Internal and clinic patient ID generation | US-PAT-02 | CMP-PAT-002, 013 | Generate and persist unique UUID and ClinicCare ID; never reuse either; transaction rolls back on generation failure; both values returned by API. | Must | Sprint 2 | OD-01 remains open for clinicId format, check digit and sequence; database sequence / concurrency design |
| PBI-PAT-03 | Patient search and multi-match result list | US-PAT-03 | CMP-PAT-005, 006, 016 | Search by clinicId, authorized patientId, name, phone and DOB; partial name >=3 chars; 2-second target on 50K; display ClinicCare ID and key result fields. | Must | Sprint 2 | Search index design; local cache rules |
| PBI-PAT-04 | Duplicate detection and resolution workflow | US-PAT-04, 05 | CMP-PAT-007, 008, 018 | Check same name+DOB or phone; show candidates; support confirmed merge/link/new path; audit decision. | Must | Sprint 2 | PO to define merge/link behaviour and matching normalization |
| PBI-PAT-05 | Patient profile and demographic updates | US-PAT-06 | CMP-PAT-009 | Show registration date, both identifiers and linked records with Doctor/Nurse/Cashier access rules. | Must | Sprint 2 | Audit logging; field ownership and history retention |
| PBI-PAT-06 | Patient summary and longitudinal history view | US-PAT-07, 12 | CMP-PAT-010, 019 | Show registration details and linked records with Doctor/Nurse/Cashier access rules. | Must (summary legacy Should) | Sprint 2 + integrations | Clinical, Lab, Pharmacy, Billing, Appointment APIs; permissions |
| PBI-PAT-07 | Patient photo capture and storage | US-PAT-08 | CMP-PAT-015 | Camera/file import; validate JPEG and <=2 MB; store protected internal URL; display thumbnail. | Must | Sprint 2 | Android permission, storage strategy, privacy controls |
| PBI-PAT-08 | Printable patient card / barcode | US-PAT-09 | CMP-PAT-017 | Generate a card with human-readable clinicId, name, DOB and scannable Code 128 or QR code. | Must | Sprint 2 / follow-on if equipment unavailable | OD-01; printer model, page/card template |
| PBI-PAT-09 | Patient record deactivation and deletion protection | US-PAT-10 | CMP-PAT-011, 020 | Block physical deletion of referenced records; Admin deactivation with reason; inactive remains searchable. | Must | Sprint 2 | Status model; audit history |
| PBI-PAT-10 | Offline registration and synchronization | US-PAT-11 | CMP-PAT-012; FR-SYN-01..05; SRS-INT-30..42 | Encrypted local capture, provisional ID, queue, idempotent sync, ID resolution and conflict handling. | Must | Sprint 2 dependency / Sync sprint | Sync Service, LAN reliability, offline authentication/storage |
| PBI-PAT-11 | Role-based access, privacy and audit integration | US-PAT-06, 07, 12 | SRS-SEC-03..07; NFR-SEC-02; FR-IDN-02..03 | Enforce role permissions; audit read/write/deactivation/duplicate decisions; secure patient data. | Must | Sprint 2 | Identity Service; policy sign-off; legal review |
| PBI-PAT-12 | Patient Service API and event contracts | US-PAT-01..12 | SRS INT-PAT-01..04; patient.registered / patient.updated | Implement create, read, search and update APIs; publish versioned events; standard response/error envelope. | Must | Sprint 2 | API Gateway; service event implementation; OpenAPI approval |

# 7. Consolidated Logical Data Schema

The SRS explicitly defines a logical data dictionary only. Physical database engine, table/index implementation and storage decisions are deferred to the SDD and OD-03. The consolidated schema retains the SRS data dictionary and adds the fields required by SRS functional text, legacy FRS and the three Product Owner decisions: separate patientId and clinicId; mandatory primary phone; distinct next-of-kin and emergency-contact fields.

## 7.1 Patient entity – field dictionary

| **Field** | **Type / length** | **Mandatory** | **Validation / meaning** | **Sensitivity** | **Source / note** |
| --- | --- | --- | --- | --- | --- |
| patientId | UUID(36) | Yes | Generated UUID v4; internal stable identity and primary cross-service reference; unique. | Sensitive | SRS data dictionary |
| clinicId | String(20) | Yes | Generated, human-readable ClinicCare patient identifier; unique and permanent; proposed CC-YYYY-NNNNNN plus check digit. Exact format/check digit remains under OD-01. | No | SRS data dictionary / OD-01 |
| firstName | String(100) | Yes | Non-empty; letters, spaces and hyphens. | Sensitive | SRS data dictionary + legacy first_name |
| lastName | String(100) | Yes | Non-empty. | Sensitive | SRS data dictionary + legacy last_name |
| dateOfBirth | Date | Yes | Must not be in the future. Maximum age remains unresolved: legacy 120 years; SRS entity 150 years. | Sensitive | Both; decision required |
| sex | Enum | Yes | MALE, FEMALE, OTHER; legacy wording Male/Female/Other. | Sensitive | Both |
| phoneNumber | String(15) | Yes - Product Owner approved | Required primary patient phone. Cameroon format: 6XXXXXXXX or 2XXXXXXXX (9 digits); registration must fail if absent or invalid. This approved policy supersedes legacy optional-phone wording. | Sensitive | SRS dictionary and FR-PAT-02; conflict with legacy |
| alternatePhone | String(15) | No | Optional alternative contact number; same Cameroon format if provided. | Sensitive | SRS data dictionary |
| address | String(500) | No | Free text. | Sensitive | SRS data dictionary + legacy FRS |
| emergencyContactName | String(200) | No | Optional emergency contact name. This is a separate field/category from nextOfKinName; not a substitute for required next-of-kin data. | Sensitive | Legacy FRS data requirements; extension |
| emergencyContactPhone | String(20) | No | Optional emergency contact phone; validate Cameroon phone format when provided. Kept separate from nextOfKinPhone. | Sensitive | Legacy FRS data requirements; extension |
| nextOfKinName | String(200) | Yes | Required next-of-kin name. Captured separately from emergency-contact name; both may refer to the same individual only if the staff member explicitly records both categories. | Sensitive | SRS data dictionary |
| nextOfKinPhone | String(15) | Yes | Required next-of-kin phone; Cameroon format: 6XXXXXXXX or 2XXXXXXXX (9 digits). Kept separate from emergencyContactPhone. | Sensitive | SRS data dictionary |
| villageNeighbourhood | String(TBD) | Yes in SRS FR | Village/neighbourhood; SRS FR-PAT-02 requires this, but SRS Patient Entity table omits it. | Sensitive | SRS FR-PAT-02; schema extension |
| email | String(TBD) | No | Valid email format if supplied; max length TBD. | Sensitive | SRS FR-PAT-02; schema extension |
| nationalIdNumber | String(TBD) | No | Optional national ID; uniqueness and validation policy TBD. | Sensitive | SRS FR-PAT-02; schema extension |
| insuranceNumber | String(TBD) | No | Optional insurance number if applicable; format/uniqueness TBD. | Sensitive | SRS FR-PAT-02; schema extension |
| photoUrl | String(500) | No | Internal storage URL. Source image must be JPEG and <=2 MB. | Sensitive | SRS data dictionary + FR-PAT-03 |
| bloodGroup | Enum | No | A+, A-, B+, B-, AB+, AB-, O+, O-, UNKNOWN. | Sensitive | SRS data dictionary |
| status | Enum | Yes | Default ACTIVE; ACTIVE, INACTIVE, DECEASED. | No | SRS data dictionary |
| isActive | Boolean / derived | Legacy field | Legacy representation; recommended as derived (status == ACTIVE), not a second independent lifecycle field. | No | Legacy data requirements + SRS status |
| registeredBy | UUID(36) | Yes | Logical reference to Identity Service User.userId. | No | SRS data dictionary; legacy registered_by |
| registeredAt | DateTime UTC | Yes | Default current UTC time; immutable system-generated registration timestamp. | No | SRS data dictionary; legacy registration_date |
| updatedAt | DateTime UTC | Yes | Default current UTC time; updated on permitted changes. | No | SRS data dictionary |
| deactivationReason | Text | Conditional | Mandatory when status changes to INACTIVE. Additional field required by SRS FR-PAT-08 but absent from data dictionary. | Sensitive / audit data | SRS FR-PAT-08; schema extension |
| provisionalPatientId | UUID(36) | Conditional | Locally generated UUID for an offline registration. Unique within the device/sync context; mapped to server patientId after successful synchronization. The offline operation must be idempotent. | Sensitive | SRS offline/sync requirements; Sync Service |
| clinicIdAssignedAt | DateTime UTC | Conditional | System timestamp when the permanent human-readable ClinicCare ID is assigned, especially for offline-created patients. Field is a proposed logical extension for audit/traceability. | No | Proposed logical extension; Patient Service |

## 7.2 Logical relationships (cross-service references)

| **Related entity / service** | **Reference to patient** | **Relationship / purpose** | **Ownership boundary** |
| --- | --- | --- | --- |
| Appointment (Appointment Service) | patientId | One patient may be linked to many appointments; used for scheduling and visit flow. | Appointment Service owns appointment records. |
| Encounter (Clinical Service) | patientId | One patient may have many encounters; used for clinical history and active-patient validation. | Clinical Service owns encounters and SOAP/diagnosis data. |
| Lab Request / Result (Laboratory Service) | patientId and encounterId where applicable | Patient history shows linked test requests and validated results. | Laboratory Service owns test requests and results. |
| Prescription (Clinical / Pharmacy workflow) | patientId and encounterId | Patient history shows prescriptions linked to an encounter. | Clinical/Pharmacy services own prescription/dispense records. |
| Invoice / Payment (Billing Service) | patientId and encounterId where applicable | Cashier sees permitted billing history; complete history may show payment records to authorized roles. | Billing Service owns invoices and payments. |
| User (Identity Service) | registeredBy | Identifies the user who registered the patient. | Identity Service owns user identity and roles. |

## 7.3 Logical relationship sketch

PATIENT (patientId PK, clinicId UNIQUE) 1 ── * APPOINTMENT (patientId reference)
PATIENT 1 ── * ENCOUNTER (patientId reference) 1 ── * LAB_REQUEST / PRESCRIPTION
PATIENT 1 ── * INVOICE / PAYMENT (Billing Service reference)
PATIENT.registeredBy ── USER.userId (Identity Service reference)

These are logical cross-service references. Because each microservice owns its database, the final design must define API/event contracts rather than assuming physical database foreign keys across service databases.

## 7.4 Identifier and status handling

| **Concept** | **Consolidated treatment** | **Approval needed** |
| --- | --- | --- |
| Internal identifier | patientId UUID v4 is the internal stable identity and canonical cross-service key. This is approved by the Product Owner. | Approved 4 Dec 2026. Physical implementation and API response fields must use patientId for internal references. |
| Clinic-facing identifier | clinicId is a separate human-readable ClinicCare identifier shown to staff/patients and printed on the patient card. It is not a replacement for patientId. | Dual-identifier model approved 4 Dec 2026. OD-01 remains open only for clinicId format, check-digit algorithm, sequence rules and barcode compatibility. |
| Offline identifier | A provisional UUID is created on device while offline, then mapped to server patientId; the server clinicId is assigned as part of successful registration/synchronization and must be shown once available. | Define the sync response map and atomic cross-reference replacement; decide whether a temporary label is displayed before clinicId assignment. |
| Lifecycle status | Use status ACTIVE / INACTIVE / DECEASED. Treat legacy isActive as a derived compatibility value. | Confirm whether DECEASED is separate from deactivation and who may set it. |
| History | History items are fetched from owning services and aggregated for display; not duplicated in Patient table. | Approve scope, pagination and failure behaviour when a downstream service is unavailable. |

# 8. Interfaces and User Interface Requirements

## 8.1 Patient Service API (SRS proposal)

| **Interface ID** | **Operation** | **Method / path (proposed)** | **Purpose / response** |
| --- | --- | --- | --- |
| INT-PAT-01 | Register patient | POST /api/patients | Create patient; return patientId (internal UUID), clinicId (human-readable identifier) and created record. |
| INT-PAT-02 | Get patient by ID | GET /api/patients/{id} | Return patient detail by internal patientId UUID for a permitted requester. |
| INT-PAT-03 | Search patients | GET /api/patients?q={search} | Search by clinicId, patientId (where permitted), name, phone or DOB and return matching permitted records. |
| INT-PAT-04 | Update patient | PUT /api/patients/{id} | Update permitted demographic/contact attributes; previous values are auditable. |

Earlier FRS endpoint examples use POST /patients, GET /patients?q=, GET /patients/{id} and PUT /patients/{id}. SRS paths under /api are proposed; API version prefix /api/v1 is also proposed by SRS. Final endpoint naming and versioning are engineering decisions.

## 8.2 Patient Service events

| **Event** | **Trigger** | **Consumers / purpose** |
| --- | --- | --- |
| patient.registered | A new patient record is successfully created. | Appointment Service and Notification Service; downstream services can react to new patient availability. |
| patient.updated | Patient demographic data is modified. | Reporting Service; downstream consumers refresh the relevant patient summary. |

## 8.3 UI requirements

- Patient Registration Screen: required and optional fields; inline validation; duplicate warning dialog; submit and cancel actions; accessible from main navigation.

- Patient Search Screen: one search field accepting the human-readable ClinicCare ID (clinicId), name, phone or DOB; patientId UUID may be accepted for authorized internal lookup. Results show ClinicCare ID, name, DOB and phone; SRS search results additionally show a photo thumbnail; selecting a row opens patient detail.

- Patient Detail Screen: displays both identifiers (patientId UUID and clinicId), all patient fields, visit-history summary, navigation buttons to consultation/appointment/billing, and edit button (Nurse/Admin only).

- Duplicate warning dialog: show existing matches and require deliberate action before continuing. Present the merge, link and proceed-as-new choices where those workflows are implemented.

- Patient card/wristband: show the human-readable ClinicCare ID (clinicId), patient name, DOB and barcode; print only after selected barcode format and printer are approved.

- All labels, field names, buttons and error messages are available in English and French. Android interface is touch-operable on a 10-inch tablet; minimum tap target 44 × 44 dp (SRS UI requirement).

- Visible synchronization status on Android: SYNCED, SYNCING, OFFLINE or CONFLICT_PENDING. Warn before leaving unsaved data-entry screens.

## 8.4 Standard validation and errors

| **Scenario** | **Required system response** | **Source** |
| --- | --- | --- |
| Required primary phone missing or invalid | Highlight phone field, show field-specific error in the active language, and prevent registration. Emergency contact may be absent; next-of-kin is required. | Legacy FRS; SRS-INT-03 |
| DOB in future | Reject registration and display “Date of birth must be in the past” or its approved French equivalent. | Legacy FRS validation |
| Duplicate candidate | Show candidate details and require an explicit action; record the decision. | Both sources; SRS-BRL-01 |
| Patient ID not found | Display “No patient found” and suggest refining the search. | Legacy FRS |
| Network unavailable | Show OFFLINE state; store local registration and assign provisional UUID. | Legacy FRS / SRS offline requirements |
| Patient ID generation failure | Roll back the registration transaction and log the failure. | SRS FR-PAT-01 |
| Database write failure | Show a generic safe error and log technical details server-side; do not expose internal details. | Legacy FRS / SRS-ERR-01 |
| Unauthorized action | Return HTTP 403; do not execute the action. | SRS NFR-SEC-02 |

# 9. Core Use Cases

## 9.1 UC-PAT-01 – Register New Patient

| **Element** | **Specification** |
| --- | --- |
| Primary actor | Nurse; Admin may also register. |
| Preconditions | Authenticated Nurse/Admin; mandatory fields including primary phone, next-of-kin name/phone and village/neighbourhood are valid; duplicate candidates have been reviewed and resolved. |
| Trigger | User opens Patient Registration screen. |
| Main flow | 1. Open form. 2. Enter required data (including primary phone and next-of-kin details) and any optional address, alternate phone or emergency-contact details. 3. Submit. 4. Validate required fields and Cameroon phone formats. 5. Check duplicates. 6. Generate both internal UUID and ClinicCare ID. 7. Save patient. 8. Display both IDs and confirmation. 9. Optionally generate patient card/QR/barcode. |
| Alternative flow – duplicate | Show existing candidates. User selects existing record, merges/links where supported, or confirms that this is a distinct person and proceeds. Record decision in audit log. |
| Alternative flow – offline | Store registration locally with provisional UUID; place operation in sync queue; assign server identity after successful synchronization. |
| Exceptions | Missing mandatory field: block save and highlight the missing field. Invalid primary/next-of-kin phone: show format error. ID generation failure: roll back and log. Service/database unavailable: use offline workflow where available and show a safe message. |
| Postconditions | A patient record exists in Patient Service with unique patientId UUID and unique clinicId; registration event and registering user are auditable. For offline creation, a provisional UUID remains pending resolution until synchronization succeeds. |

## 9.2 UC-PAT-02 – Search for Existing Patient

| **Element** | **Specification** |
| --- | --- |
| Primary actors | Nurse, Doctor, Cashier; other roles only where permitted by the access matrix. |
| Preconditions | Authenticated user with patient-search permission; at least one search criterion entered. |
| Trigger | User types or scans a human-readable ClinicCare ID (clinicId), enters patient UUID (patientId) where permitted, name, phone number or DOB. |
| Main flow | 1. Enter search criterion. 2. Patient Service validates input. 3. Query the registry. 4. Return matching records. 5. User selects the correct record. 6. Display authorized patient detail. |
| Alternative flow – multiple results | Show a matching result list; display the ClinicCare ID, patient name, DOB and permitted summary fields; user selects the correct patient. |
| Alternative flow – no results | Display “No patients found”; allow refinement or authorized new registration. |
| Exception – offline | Search locally cached records; clearly indicate that cache may be stale. |
| Postconditions | Correct patient record is displayed; access event is audited. |

# 10. Verification and Test Coverage

The SRS assigns proposed Patient Management tests TC-PAT-001 through TC-PAT-008. The consolidated test register retains both source test coverage and adds explicit cases for the Product Owner-approved rules: mandatory primary phone, dual identifiers and separate contact categories.

| **Proposed test ID** | **Requirement(s)** | **Verification / scenario** | **Expected result** |
| --- | --- | --- | --- |
| TC-PAT-L-001 | CMP-PAT-001 | Register a complete patient online as Nurse and Admin, including required primary phone and next-of-kin details. | Record created; internal UUID and human-readable ClinicCare ID displayed within 2 seconds; registration audited. |
| TC-PAT-L-002 | CMP-PAT-002 / CMP-PAT-013 | Generate many internal UUIDs and clinicIds; verify uniqueness/non-reuse; simulate clinicId allocation failure and offline-to-online ID mapping. | No collisions or reuse; both identifiers retained; failure rolls back and logs; offline provisional UUID resolves to patientId and clinicId without duplicate creation. |
| TC-PAT-L-003 | CMP-PAT-003 / CMP-PAT-014 | Submit registration with missing primary phone, missing next-of-kin, optional emergency contact omitted, future DOB and invalid Cameroon phone. | Missing primary phone/next-of-kin or invalid mandatory phone values are rejected; omitted emergency-contact details do not block registration. |
| TC-PAT-L-004 | CMP-PAT-004 / CMP-PAT-009 | Save optional contacts; update non-clinical data. | Optional address, alternate phone and emergency-contact fields may be absent; when supplied, values are stored and validated; update history is retained. |
| TC-PAT-L-005 | CMP-PAT-006 / CMP-PAT-016 | Search by clinicId, patientId where permitted, name, phone and DOB; perform partial substring search. | Correct matches returned; result shows ClinicCare ID and required fields; 2-second target with 50K records. |
| TC-PAT-L-006 | CMP-PAT-007 / CMP-PAT-018 | Create duplicate candidate by exact name+DOB and by same phone. | Warning shown before save with candidate records; no silent duplicate creation. |
| TC-PAT-L-007 | CMP-PAT-008 / CMP-PAT-018 | Override warning with explicit confirmation; cancel or select existing patient. | Only explicit authorized override proceeds; each decision audited. |
| TC-PAT-L-008 | CMP-PAT-010 / CMP-PAT-019 | Open patient detail and each role history view. | Registration date, ID and authorized history displayed; pagination/date sorting work; Cashier billing-only. |
| TC-PAT-L-009 | CMP-PAT-011 / CMP-PAT-020 | Attempt physical deletion with linked clinical, billing or lab data; attempt unauthorized deactivation; deactivate with/without reason. | Hard delete rejected; only Admin can deactivate; reason required; record remains searchable and distinguished. |
| TC-PAT-L-010 | CMP-PAT-012 | Register offline, restore LAN, synchronize and retry same operation. | Provisional UUID mapped; permanent ID assigned; no duplicate created. |
| TC-PAT-L-011 | CMP-PAT-015 | Capture photo and upload invalid type / >2MB file. | JPEG <=2MB accepted and displayed; invalid type/size rejected. |
| TC-PAT-L-012 | CMP-PAT-017 | Generate and scan card/wristband using approved barcode printer. | Card displays required data; barcode/QR is readable and resolves correct patient. |
| TC-PAT-S-001 | CMP-PAT-013 | SRS verification case for patient ID generation. | Unique permanent identifier generated. |
| TC-PAT-S-002 | CMP-PAT-014 | SRS demographics validation. | Required demographics persisted and validated. |
| TC-PAT-S-003 | CMP-PAT-015 | SRS photograph verification. | Photo uploaded/captured and available on patient summary. |
| TC-PAT-S-004 | CMP-PAT-016 | SRS patient search with 50,000 patients. | Results returned within 2 seconds. |
| TC-PAT-S-005 | CMP-PAT-017 | SRS patient card/barcode. | Printable card or wristband is generated. |
| TC-PAT-S-006 | CMP-PAT-018 | SRS duplicate detection. | Same name+DOB or phone produces warning. |
| TC-PAT-S-007 | CMP-PAT-019 | SRS patient history. | History displays encounters, lab results, prescriptions, payments according to access role. |
| TC-PAT-S-008 | CMP-PAT-020 | SRS soft deactivation. | Record deactivated without data loss; mandatory reason; searchable inactive state. |

## 10.1 Test activities inherited from the FRS/SRS

- Unit tests: patient ID generation, uniqueness, check-digit validation, duplicate matching and field validation.

- API tests: create with valid data, missing fields, search, get by ID with valid/invalid identifier, update authorization.

- Integration tests: patient.registered event consumed by Appointment Service; patient.updated event consumed by Reporting Service; patient ID referenced by Clinical and Billing services.

- Security tests: unauthenticated request returns 401; Cashier cannot create/update; unauthorized actions return 403; sensitive data is not exposed in error responses/logs.

- Offline tests: local registration, encrypted local storage, sync on reconnect, ID mapping, retry idempotency and conflict handling.

- Performance tests: patient search on 50,000 records within 2 seconds; API response target under normal load.

# 11. Consolidation Decisions and Open Questions

This register records the material differences found between the source specifications and their disposition. Decisions explicitly confirmed by the Product Owner on 4 December 2026 are marked RESOLVED; other items remain open and must not be inferred or silently finalized.

| **Decision ID** | **Topic** | **Source discrepancy / gap** | **Required resolution** | **Decision owner** | **Status / priority** |
| --- | --- | --- | --- | --- | --- |
| DEC-PAT-01 | Requirement ID collision / inaccurate traceability | The two source documents reuse FR-PAT IDs for different meanings; the SRS traceability table incorrectly equates some IDs and omits legacy FR-PAT-09..12. | Resolved for this consolidated specification: retain all 20 source statements under CMP-PAT-001..020 and keep legacy/SRS source IDs as separate references. Formal source-baseline correction remains a Product Owner / BA governance action. | Product Owner + BA | Open - baseline correction |
| DEC-PAT-02 | Phone number requiredness - RESOLVED | Legacy FR-PAT-04 calls phone optional; SRS FR-PAT-02 and the SRS Patient Entity make primary phone mandatory. | APPROVED 4 Dec 2026: primary phone number is mandatory for all new patient registrations and must pass Cameroon format validation. Optional alternate phone and address remain optional; emergency-contact details remain optional. | Product Owner / Medical Director | Resolved 4 Dec 2026 |
| DEC-PAT-03 | DOB maximum age | Legacy field validation says maximum 120 years; SRS Patient Entity says maximum 150 years. Both prohibit future DOB. | Still open: approve one maximum-age rule. v1.2 preserves the conflict and prohibits future DOB; no maximum age is silently selected. | Medical Director | High |
| DEC-PAT-04 | Dual patient identifiers - architecture RESOLVED; clinicId format OPEN | Legacy uses one patient_id string. SRS defines patientId UUID plus clinicId human-readable ID, with clinicId format/check digit not finalized. | APPROVED 4 Dec 2026: use both identifiers. patientId is the internal canonical cross-service UUID; clinicId is the human-readable clinic identifier. OD-01 remains open for exact prefix, year/sequence, check digit, uniqueness scope and barcode decisions. | Product Owner + Technical Lead | Partially resolved - OD-01 critical |
| DEC-PAT-05 | Next of kin and emergency contact - RESOLVED | Legacy FRS includes optional emergency contact; SRS requires next-of-kin name and phone. | APPROVED 4 Dec 2026: capture next-of-kin and emergency contact as separate categories in separate fields. Next of kin remains mandatory under SRS; emergency contact remains optional under legacy FRS. | Medical Director / Nursing Supervisor | Resolved 4 Dec 2026 |
| DEC-PAT-06 | Duplicate matching and resolution | Legacy detects name+DOB; SRS detects name+DOB OR same phone and offers merge/link/new. Details of merge/link are not specified. | Adopt broader candidate detection but define matching normalization, confirmation, merge permissions, record survivor, audit and downstream ID references. | Product Owner + Data Architect | High |
| DEC-PAT-07 | Record lifecycle fields | Legacy schema uses is_active Boolean; SRS uses ACTIVE/INACTIVE/DECEASED enum and mandates deactivation reason. | Prefer one status enum; expose is_active as a derived compatibility property. Confirm how DECEASED is set and whether it is reversible. | Product Owner + Technical Lead | High |
| DEC-PAT-08 | Patient history aggregation | Legacy requests visit-history summary; SRS expands to encounters, lab results, prescriptions and payments. | Confirm initial v1 history categories and behaviour when downstream service is unavailable; keep source records in owning services. | Product Owner + Module Owners | High |
| DEC-PAT-09 | Clinical access scope / emergency override | SRS-SEC-04 [PROPOSED] restricts doctors to patients on their queue or encounters they own; SRS notes emergency override is unspecified. | Approve whether cross-patient restriction applies and define audited emergency/break-glass access if needed. | Medical Director / Product Owner | High |
| DEC-PAT-10 | Patient Entity omissions | SRS FR-PAT-02 requires village/neighbourhood, email, national ID and insurance number (optional), but SRS Patient Entity omits these fields. SRS FR-PAT-08 requires deactivation reason, also absent from entity. | Add approved extension fields to logical schema and API contract. | Database Designer + Product Owner | High |
| DEC-PAT-11 | Photo and card implementation | SRS defines JPEG <=2MB and photoUrl but storage location, retention, image access and printer model are unspecified. | Approve protected storage, image authorization, retention/deletion policy, card layout and barcode printer. | IT Admin / Product Owner | Medium |
| DEC-PAT-12 | Offline identifier resolution | Legacy says provisional ID and final patient ID on sync; SRS defines provisional UUIDs and atomic cross-reference updates through Sync Service. | Specify mapping table/result handling, retry/idempotency, duplicate resolution during sync and what patient ID is displayed before sync. | Technical Lead / Sync Architect | High |
| DEC-PAT-13 | Database / physical implementation | SRS Section 8 defines logical data dictionary only; database engine is open as OD-03. | Do not claim the field dictionary is a physical schema. Select engine, indexes, constraints and migrations in the SDD. | Technical Lead / Architect | High / OD-03 |
| DEC-PAT-14 | Privacy compliance and encryption approval | SRS cites Cameroon Law No. 2010/012; PHI encryption and cross-service HTTPS are marked proposed pending review. | Obtain legal review and approve concrete technical controls before go-live. | Administration + Legal Counsel + Technical Lead | High |
| DEC-PAT-15 | Limited lookup by non-clinical roles | SRS Section 3.2 role matrix grants limited patient view to Laboratory, Pharmacy and Cashier; SRS-SEC-04 says patient records are accessible only to Doctor, Nurse or Admin. SRS FR-PAT-07 separately allows Cashier billing-only history. | Define whether non-clinical roles receive minimum identity-only access and billing-only access, or whether the stricter SRS-SEC-04 rule prevails. Specify protected fields and enforce it consistently at API and UI layers. | Product Owner + Medical Director + Security/Technical Lead | Critical |

# 12. Product Owner Decisions Applied and Consolidated Rules

> **The following interpretation applies the Product Owner decisions confirmed on 4 December 2026. Remaining proposals are explicitly subject to the open decisions in Section 11 and do not constitute approval of unrelated design choices.**

- APPROVED: Keep both internal patientId (UUID v4) and human-readable clinicId. patientId is the canonical cross-service key; clinicId is displayed on the patient profile/card. Exact clinicId syntax and check digit remain open under OD-01.

- APPROVED: Primary patient phone number is mandatory for every new registration and must pass the Cameroonian 9-digit format (starting with 6 or 2). Optional alternate phone, residential address and emergency-contact details may be omitted.

- Use the SRS duplicate candidate rule (same normalized name + DOB OR same phone) because it includes the legacy exact name + DOB condition. Keep the decision/audit behaviour from both sources.

- Use the stricter SRS search target of 2 seconds for 50,000 records; it also satisfies the legacy 3-second target. Apply the SRS minimum 3-character partial-name search while retaining legacy substring matching across first and last name.

- Keep status as ACTIVE / INACTIVE / DECEASED as the lifecycle field; derive legacy is_active as true only when status is ACTIVE. Require deactivationReason whenever status becomes INACTIVE.

- APPROVED: Keep next-of-kin and emergency contact as separate categories and separate schema fields. Next of kin name/phone are mandatory under the SRS; emergency contact name/phone remain optional under the legacy FRS.

- Do not physically delete patient records. Soft-deactivate where approved and retain relationships and audit trail.

- Treat patient history as a cross-service view with role filtering. Do not duplicate clinical, laboratory, prescription or billing source records into Patient Service.

- For offline registration, generate a local provisional UUID, queue an idempotent operation and map all local references atomically once server identity resolution succeeds.

# 13. Source References

| **Reference** | **Relevant sections/pages used** |
| --- | --- |
| ClinicCare_FRS_v1.0.docx | Section 5.1, Module 1 Patient Management: overview, objectives, actors, preconditions, FR-PAT-01..12, use cases UC-PAT-01 and UC-PAT-02, business rules BR-PAT-01..06, data requirements, API/events, UI requirements, validation/error handling, acceptance criteria, dependencies and testing requirements. Printed pages 12–18. |
| ClinicCare_SRS_v1.0.docx | Section 4.1, M1 Patient Registration and Management: FR-PAT-01..08 and Patient Service ownership/Sprint 2. Printed pages 12–13. |
| ClinicCare_SRS_v1.0.docx | Section 3.2 Role Definitions and Permission Matrix. Printed pages 9–10. |
| ClinicCare_SRS_v1.0.docx | Section 5.1 UI requirements and Section 5.2 internal API interfaces INT-PAT-01..04. Printed pages 19–20. |
| ClinicCare_SRS_v1.0.docx | Section 7 Offline Operations and Synchronisation: local encrypted storage, provisional UUIDs, sync protocol and conflict resolution. Printed pages 25–26. |
| ClinicCare_SRS_v1.0.docx | Section 8.1 Patient Entity logical data dictionary. Printed page 27. |
| ClinicCare_SRS_v1.0.docx | Section 9 Performance and scalability; Sections 10.2–10.3 Authorization and encryption; Section 11 error handling; Section 13 assumptions/dependencies/constraints; Section 14 business rules; Section 15 verification; Section 16 traceability; Section 17 open decisions; Deliverable B change register. Printed pages 35–37, 39–46, 47–48 and 51–55. |

Santé Plus Polyclinic · Bamenda, Cameroon  |  CONFIDENTIAL  |  CC-PAT-SPEC-v1.2  |  Page
