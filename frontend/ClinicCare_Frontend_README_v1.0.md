# ClinicCare Frontend Interface Architecture

> For the live Gateway endpoint catalog and frontend integration notes, see
> [API_REFERENCE.md](./API_REFERENCE.md).

**Project:** ClinicCare -- Patient Management System\
**Client:** Santé Plus Polyclinic, Bamenda, Cameroon\
**Document:** Frontend Interface and Backend Service Mapping\
**Version:** 1.0\
**Status:** Implementation snapshot\
**Date:** December 2026

------------------------------------------------------------------------

## 1. Purpose

This README defines the proposed frontend workspaces, screens, backend
service connections, shared components, source-code organization,
authorization rules, offline behavior, and decisions required before
implementation.

The frontend uses one unified permission-driven staff dashboard (see
[ClinicCare_Unified_Dynamic_Portal_Frontend_README_v1.0.md](./ClinicCare_Unified_Dynamic_Portal_Frontend_README_v1.0.md))
where module cards route to task workflows for the signed-in user's effective
permissions. The Admin/Administration workspace remains distinct and
Admin-only. Management and Reception remain subject to the approved Identity
profile/permission catalogue.

Portal actions are matched against the current unified Gateway OpenAPI
contract. Actions absent from that contract (or lacking a backend service,
such as Synchronization) are shown as coming soon. Operations marked Proposed
in the contract carry the "Needs confirmation" label in the generic
schema-driven action workflow and open for system testing while final approval
is confirmed; specialized workflows disclose their own decision/feature gates.
Clinical / EMR, Laboratory, and Maternity / ANC are registered in the Gateway
contract; Clinical and Laboratory operations currently carry Proposed contract
metadata while wired to their built endpoints, and Maternity operations are
available when `MATERNITY_SVC_URL` is set (with several workflows conditional
on open maternity decisions or feature flags). Synchronization has no service
implementation and is not registered. The Nurse patient-registration area
does provide a permission-gated manual JSON form for PatientService's existing
offline-registration batch endpoint; it does not capture offline data or
maintain a local queue. The Admin area provides the approved Admin-only patient
deactivation correction without granting patient-record read access.
Gateway-backed Swagger documentation
and Developer API tools (`/developer/api`) are restricted to Administrators
only. Real Identity sign-in and permission-driven navigation are active.

This is an implementation snapshot, not an approval of unresolved FRS/SRS
workflows, permissions, or service contracts.

The current frontend scope is staff-only. Patient search links to an authorized
patient detail workflow, with photo and barcode actions gated by the signed-in
user's permissions. Staff workspaces expose the implemented appointment,
clinical, laboratory, pharmacy, billing, identity, and reporting workflows;
specialized workflows handle patient media, reports, billing, and maternity,
while other supported actions use the contract-schema-driven workflow.
Patient-authentication and patient-portal APIs do not imply patient-facing
screens in this application. Proposal-only or decision-gated capabilities
remain flagged or unavailable rather than being presented as approved
production workflows.

Appointment calendar and consultation queue reads use dedicated bilingual
staff views rather than the generic API form: appointments can be browsed by
day, week, or month with date, provider, and status filters; the queue is an
ordered snapshot with queue number, shortened display name, status, check-in
time, and estimated wait. Doctors use their token-bound schedule/queue, while
other authorized roles enter the provider ID required by the API. Cashier
calendar responses contain only date, time, appointment type, and status.
Admin calendar access remains excluded; Admin may view any queue and retain
check-in/walk-in actions, but cannot progress or cancel queue entries. The queue
uses authenticated SSE updates with a visible manual-refresh fallback
([OD-M2-16](../enterprise-platform/services/appointment-service/docs/06-decisions/open-decisions.md)).

ClinicCare should use one responsive web application with role-based
workspaces. After authentication, users see only the navigation,
screens, data and actions permitted by their assigned roles and
permissions.

## 2. Architecture principles

1.  **One frontend application:** Use role-based navigation and layouts
    rather than separate applications for every staff role.
2.  **API Gateway entry point:** All frontend API requests go through
    the API Gateway.
3.  **Service-owned data:** Each microservice owns its data and
    database. The frontend never connects directly to service databases.
4.  **Authorization at both layers:** Hide unauthorized UI actions, but
    always enforce permissions again in the backend.
5.  **Responsive interface:** Support desktop computers and Android
    tablets, with tablet-friendly clinical workflows.
6.  **Offline awareness:** Show connectivity and synchronization state.
    Permit offline actions only where the workflow has been approved.
7.  **Bilingual UI:** Support English and French.
8.  **Privacy and auditability:** Display only information permitted for
    the signed-in user and preserve audit logging for sensitive actions.

## 3. User workspaces and screens

### 3.1 Administrator

  -----------------------------------------------------------------------
  Screen                  Main functions          Backend service
  ----------------------- ----------------------- -----------------------
  Login/session           Sign in, sign out,      Identity
                          session expiry          

  Admin dashboard         User/activity summaries Reporting, Identity,
                          and system alerts       Sync

  User management         Create, edit and        Identity
                          deactivate accounts     

  Roles and permissions   Assign approved roles   Identity
                          and permissions         

  Audit logs              Search access/action    Identity
                          history                 

  System configuration    Manage approved         Identity and relevant
                          settings                owning service

  Sync monitoring         View pending, failed    Sync
                          and resolved operations 

  Service health          View health indicators  API Gateway and service
                                                  health endpoints
  -----------------------------------------------------------------------

Administrative access to clinical records must not be assumed; it
requires an explicitly approved permission policy.

In the Admin workspace, account creation and access editing are handled in
**People & access**, independently of the administrator's own **User Settings**.
The account form separates staff details, profile bundles, optional
per-portal permission denials, and the explicit email/SMS activation choice.
When the delivery provider cannot accept an invitation, the one-time
activation link is shown for secure handoff.

### 3.2 Doctor

  -----------------------------------------------------------------------
  Screen                  Main functions          Backend service
  ----------------------- ----------------------- -----------------------
  Doctor dashboard        Today's appointments,   Appointment, Clinical,
                          waiting patients and    Laboratory
                          pending results         

  Patient search          Search by ClinicCare    Patient
                          ID, name or phone       

  Patient profile         View authorized         Patient, Clinical
                          demographics and        
                          history                 

  Appointment list        View schedule and queue Appointment

  Consultation workspace  Open and manage         Clinical
                          clinical encounters     

  Vitals and history      Review vitals and       Clinical
                          previous encounters     

  Diagnosis               Record and update       Clinical
                          diagnoses               

  Prescription            Create and review       Clinical
                          prescriptions           

  Laboratory request      Select tests and submit Clinical, Laboratory
                          requests                

  Laboratory results      Review validated        Laboratory, Clinical
                          results and attachments 

  Clinical reports        View permitted clinical Reporting
                          summaries               
  -----------------------------------------------------------------------

### 3.3 Nurse

  -----------------------------------------------------------------------
  Screen                  Main functions          Backend service
  ----------------------- ----------------------- -----------------------
  Nurse dashboard         Queue, appointments and Appointment
                          pending triage          

  New patient             Register patients and   Patient
  registration            check possible          
                          duplicates              

  Patient record          View/update permitted   Patient
                          demographics            

  Appointment management  Book, reschedule and    Appointment
                          cancel within           
                          permissions             

  Queue management        Check in patients and   Appointment
                          update queue status     

  Triage                  Record initial          Clinical
                          assessment              

  Vital signs             Record/update vitals    Clinical
                          within nursing          
                          permissions             

  ANC dashboard           View enrolled maternity Maternity
                          patients and visits     

  ANC enrollment          Register pregnancy/ANC  Maternity, Patient
                          episode                 

  ANC visit               Record visit            Maternity
                          observations and        
                          follow-up               

  Billing status          View permitted          Billing
                          invoice/payment status  
  -----------------------------------------------------------------------

### 3.4 Laboratory staff

  -----------------------------------------------------------------------
  Screen                  Main functions          Backend service
  ----------------------- ----------------------- -----------------------
  Laboratory dashboard    New, pending,           Laboratory
                          in-progress and         
                          completed requests      

  Request worklist        Filter and open         Laboratory
                          requests                

  Request details         View patient and        Laboratory, Patient
                          requesting-doctor       
                          context                 

  Specimen handling       Record approved         Laboratory
                          collection/receipt      
                          information             

  Test catalogue          View/manage approved    Laboratory
                          catalogue               

  Result entry            Enter test results      Laboratory

  Result validation       Validate/reject results Laboratory
                          according to approved   
                          authority               

  Result report           Generate and print      Laboratory
                          validated results       

  Patient lookup          Confirm patient         Patient
                          identity                
  -----------------------------------------------------------------------

### 3.5 Pharmacy staff

  -----------------------------------------------------------------------
  Screen                  Main functions          Backend service
  ----------------------- ----------------------- -----------------------
  Pharmacy dashboard      Prescription queue,     Pharmacy
                          stock and expiry alerts 

  Prescription queue      View prescriptions      Clinical, Pharmacy
                          awaiting fulfilment     

  Prescription details    Review medicines and    Clinical
                          quantities              

  Dispensing              Record dispensed        Pharmacy
                          quantities and approved 
                          partial fulfilment      

  Medicine catalogue      Search/manage medicine  Pharmacy
                          items                   

  Stock overview          View stock by medicine  Pharmacy
                          and location/unit       

  Batch management        Manage batch, expiry    Pharmacy
                          and available quantity  

  Stock movements         Record approved         Pharmacy
                          receipts, transfers and 
                          adjustments             

  Alerts                  View low-stock and      Pharmacy
                          near-expiry alerts      

  Billing status          View permitted          Billing
                          charge/payment status   
  -----------------------------------------------------------------------

### 3.6 Cashier

  -----------------------------------------------------------------------
  Screen                  Main functions          Backend service
  ----------------------- ----------------------- -----------------------
  Cashier dashboard       Outstanding invoices,   Billing
                          payments and daily      
                          totals                  

  Patient lookup          Find a patient for      Patient
                          billing                 

  Charge review           Review charges from     Billing
                          clinical, laboratory    
                          and pharmacy workflows  

  Invoice creation        Create and issue        Billing
                          invoices                

  Payment recording       Record cash and         Billing
                          supported transactions  

  Mobile money            Display MTN/Orange      Billing
                          Money status when       
                          integrations are        
                          enabled                 

  Insurance               Capture approved        Billing
                          insurance information   
                          and claim status        

  Receipt                 View and print receipts Billing

  Financial reports       View permitted          Reporting
                          financial summaries     
  -----------------------------------------------------------------------

### 3.7 Medical Director / Management

  -----------------------------------------------------------------------
  Screen                  Main functions          Backend service
  ----------------------- ----------------------- -----------------------
  Management dashboard    Operational and         Reporting
                          financial overview      

  Patient statistics      Registration and        Reporting
                          patient activity        

  Appointment statistics  Appointment and queue   Reporting
                          performance             

  Clinical statistics     Aggregated consultation Reporting
                          and diagnosis           
                          statistics              

  Laboratory statistics   Test volume and         Reporting
                          turnaround summaries    

  Pharmacy statistics     Dispensing and stock    Reporting
                          summaries               

  Financial reports       Revenue, payment and    Reporting
                          invoice summaries       

  Maternity statistics    ANC and maternity       Reporting
                          activity                

  District Health reports Monthly statistics and  Reporting
                          approved export format  
  -----------------------------------------------------------------------

A separate Medical Director application role is not clearly defined in
the baseline role matrix. Use an approved management permission profile
unless stakeholders formally define a separate role.

### 3.8 Patient-facing interface

A patient-facing mobile application or portal is out of scope for the
current release. Patients may receive system-generated appointment or
ANC notifications where the workflow and provider are configured.

## 4. Backend service ownership and frontend mapping

  -----------------------------------------------------------------------
  Backend service         Frontend areas using it Owned
                                                  data/responsibility
  ----------------------- ----------------------- -----------------------
  API Gateway             All workspaces          Single API entry point,
                                                  request routing and
                                                  gateway security
                                                  enforcement

  Identity Service        Login, users, roles,    Users, roles,
                          permissions and audit   authentication and
                          screens                 access-control data

  Patient Service         Registration, search,   Authoritative patient
                          profile and             identity and
                          identification          demographics

  Appointment Service     Appointment             Appointments and queue
                          calendar/list, check-in records
                          and queue               

  Clinical Service        Consultation, EMR,      Clinical encounters and
                          vitals, diagnoses,      EMR data
                          prescriptions and lab   
                          requests                

  Laboratory Service      Worklist, specimen      Laboratory requests,
                          handling, catalogue,    results and validation
                          results and validation  data

  Pharmacy Service        Prescription            Pharmacy inventory and
                          fulfilment, dispensing, dispensing
                          catalogue, stock and    
                          batches                 

  Billing Service         Charges, invoices,      Financial transactions
                          payments, insurance     
                          capture and receipts    

  Maternity Service       ANC dashboard,          Maternity and ANC data
                          pregnancy records,      
                          enrollment and visits   

  Reporting Service       Management dashboard,   Read-optimized
                          statistics and exports  reporting data and
                                                  aggregates

  Notification Service    Notification            Notification queue and
                          administration/status   delivery logs
                          screens, if exposed     

  Sync Service            Offline indicator,      Offline transaction
                          pending sync, errors    queue and
                          and conflict resolution synchronization state
                          (not implemented; no
                          service exists in this
                          repository, so no Gateway
                          registration or contract)
  -----------------------------------------------------------------------

### 4.1 Cross-service workflow examples

-   **Patient registration:** Nurse workspace → API Gateway → Patient
    Service.
-   **Appointment booking:** Nurse workspace → API Gateway → Appointment
    Service, referencing the Patient Service identifier.
-   **Consultation:** Doctor workspace → API Gateway → Clinical Service.
-   **Laboratory request:** Doctor workspace → Clinical Service; the
    request reaches Laboratory Service through the approved API/event
    contract.
-   **Prescription fulfilment:** Clinical Service publishes the
    prescription through the agreed contract; Pharmacy Service records
    dispensing.
-   **Payment:** Cashier workspace → Billing Service.
-   **Management reporting:** Management workspace → Reporting Service.
    Reporting consumes approved events/read models and does not modify
    source records.
-   **Offline synchronization:** Approved offline operations are queued
    and synchronized through Sync Service when connectivity returns.

## 5. Frontend-to-backend request flow

``` text
User
  |
  v
ClinicCare Frontend
  |-- Role-based workspace
  |-- Shared components
  |-- Feature modules
  |
  v
API Gateway
  |-- Authentication enforcement
  |-- Request routing
  |-- Gateway policies
  |
  +--> Identity Service
  +--> Patient Service
  +--> Appointment Service
  +--> Clinical Service
  +--> Laboratory Service
  +--> Pharmacy Service
  +--> Billing Service
  +--> Maternity Service
  +--> Reporting Service
  +--> Notification Service
  +--> Sync Service

Each service owns its own database.
Cross-service workflows use documented APIs and events.
The frontend never accesses service databases directly.
```

## 6. Shared frontend components

  -----------------------------------------------------------------------
  Component                           Purpose
  ----------------------------------- -----------------------------------
  Login page                          Secure user authentication

  Main navigation/sidebar             Display permitted modules

  Header bar                          User profile, role, language
                                      selector and logout

  Patient search                      Reusable lookup where permitted

  Patient summary panel               Display patient ID and permitted
                                      demographics

  Notifications panel                 Display relevant workflow alerts

  Status badges                       Appointment, lab, prescription,
                                      invoice and sync statuses

  Confirmation dialogs                Confirm sensitive or irreversible
                                      actions

  Form validation                     Required fields and validation
                                      errors

  Audit indicators                    Indicate actions recorded in the
                                      audit trail

  Offline indicator                   Connectivity and pending
                                      synchronization

  Language selector                   English/French

  Print/export component              Print authorized receipts, lab
                                      reports and other reports
  -----------------------------------------------------------------------

## 7. Recommended frontend source-code structure

The following is a suggested structure, not a requirement to use a
specific frontend framework.

``` text
frontend/
├── src/
│   ├── app/
│   │   ├── router/
│   │   ├── providers/
│   │   └── permissions/
│   ├── layouts/
│   │   ├── AdminLayout/
│   │   ├── DoctorLayout/
│   │   ├── NurseLayout/
│   │   ├── LaboratoryLayout/
│   │   ├── PharmacyLayout/
│   │   ├── CashierLayout/
│   │   └── ManagementLayout/
│   ├── components/
│   │   ├── navigation/
│   │   ├── patient/
│   │   ├── forms/
│   │   ├── tables/
│   │   ├── dialogs/
│   │   ├── notifications/
│   │   ├── status/
│   │   └── offline/
│   ├── modules/
│   │   ├── identity/
│   │   ├── patients/
│   │   ├── appointments/
│   │   ├── clinical/
│   │   ├── laboratory/
│   │   ├── pharmacy/
│   │   ├── billing/
│   │   ├── maternity/
│   │   ├── reporting/
│   │   ├── notifications/
│   │   └── synchronization/
│   ├── services/
│   │   ├── api-client/
│   │   ├── identity-api/
│   │   ├── patient-api/
│   │   ├── appointment-api/
│   │   ├── clinical-api/
│   │   ├── laboratory-api/
│   │   ├── pharmacy-api/
│   │   ├── billing-api/
│   │   ├── maternity-api/
│   │   ├── reporting-api/
│   │   ├── notification-api/
│   │   └── sync-api/
│   ├── hooks/
│   ├── types/
│   ├── utils/
│   └── styles/
└── README.md
```

Each `*-api` directory contains frontend API client functions for its
backend service. All requests must go through the API Gateway; these
clients must not open direct database connections.

## 8. Authorization and navigation rules

1.  Authenticate users through Identity Service using the approved
    authentication flow.
2.  Load assigned roles and permissions after successful authentication.
3.  Build navigation from permissions, not only from a role display
    name.
4.  Protect frontend routes and individual actions.
5.  Enforce every permission again in the backend service.
6.  Do not assume Admin is automatically entitled to read all clinical
    records.
7.  Record sensitive access and changes through the backend audit
    mechanism.
8.  Avoid exposing patient information in browser logs, URLs,
    notifications or error messages.
9.  Apply the approved session expiry and refresh policy.

## 9. Offline and synchronization interface

Provide a persistent but unobtrusive connectivity indicator with these
states:

-   **Online:** Requests are being sent normally.
-   **Offline:** Connectivity to the backend is unavailable.
-   **Pending synchronization:** Eligible offline operations are
    waiting.
-   **Synchronization in progress:** Pending operations are being
    submitted.
-   **Synchronization failed:** One or more operations need attention.
-   **Conflict requires review:** A conflict must be resolved through an
    approved workflow.

Do not assume every module supports offline creation or editing. Offline
capabilities, conflict rules and locally stored data scope must be
approved for each workflow before implementation.

## 10. Decisions required before implementation

  -----------------------------------------------------------------------
  Decision                Recommended direction   Status
  ----------------------- ----------------------- -----------------------
  Receptionist role       Define a dedicated role Requires approval
                          if reception clerks     
                          will use ClinicCare;    
                          limit it to approved    
                          patient and             
                          appointment/queue       
                          actions                 

  Medical Director        Use a management        Requires approval
  permissions             profile with approved   
                          reporting access        

  Admin access to         Restrict by default;    Open decision
  clinical records        grant only explicitly   
                          approved access         

  Patient portal          Exclude from current    Out of scope in
                          release                 baseline

  Desktop/tablet design   Responsive web          Recommended
                          interface optimized for 
                          desktop and Android     
                          tablets                 

  Offline interface       Display sync state;     Requires workflow
                          enable only approved    approval
                          workflows               

  Languages               English and French      In scope

  Mobile money            Enable                  Integration details
                          provider-specific flows open
                          after MTN/Orange        
                          details are confirmed   

  Insurance workflow      Confirm claim capture,  Workflow details open
                          submission and          
                          reconciliation          

  Reporting formats       Confirm management      Format open
                          metrics and District    
                          Health export format    
  -----------------------------------------------------------------------

## 11. Recommended implementation sequence

1.  **Frontend foundation:** project setup, routing, shared layout, API
    client, authentication, permissions and language support.
2.  **Patient Management:** registration, search, profile and duplicate
    warning.
3.  **Appointment & Queue:** appointment views, booking, check-in and
    queue management.
4.  **Clinical / EMR:** consultation, vitals, diagnoses, prescriptions
    and laboratory requests.
5.  **Laboratory:** request worklist, specimen handling, results and
    validation.
6.  **Pharmacy:** prescription queue, dispensing and inventory.
7.  **Billing:** charges, invoices, payments and receipts.
8.  **Maternity / ANC:** pregnancy records, enrollment and ANC visits.
9.  **Reporting and Administration:** dashboards, exports, users,
    permissions and audit screens.
10. **Offline and notifications:** approved offline workflows, sync
    monitoring and notification operations.

This sequence follows the operational dependency from patient identity
and appointments through clinical work and downstream services. It can
be adjusted to the approved delivery plan.

## 12. Implementation checklist for each screen

Before a screen is considered ready, document and verify:

-   Field definitions and data types.
-   Required/optional rules and validation messages.
-   Buttons, actions and expected outcomes.
-   Table columns, filters, sorting and pagination.
-   Route names and navigation rules.
-   API operations, request/response contracts and error states.
-   Permission requirements for viewing and modifying data.
-   Loading, empty, offline and failure states.
-   Acceptance criteria and test cases.

## 13. Source and implementation notes

This document is a frontend architecture and interface inventory derived
from the ClinicCare FRS/SRS baseline and the consolidated module
specifications available during preparation.

It is **not yet a pixel-perfect UI specification**. Each screen must be
elaborated with field-level behavior, API contracts, permission rules,
validation, error states and acceptance criteria before implementation.

Where the source documents leave a role, permission, workflow,
integration or data rule unresolved, do not silently invent a final
business rule. Record it as an open decision and obtain approval before
implementing the affected behavior.
