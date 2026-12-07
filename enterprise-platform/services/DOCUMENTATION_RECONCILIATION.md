# ClinicCare Service Documentation Reconciliation

## Scope

This reconciliation compares the 11 consolidated Word specifications in `services_module/` with the canonical service documentation structure defined in `enterprise-platform/services/doc.md`.

## Sources Read

- `ClinicCare_Appointment_Queue_Module_Consolidated_v1.1.docx`
- `ClinicCare_Billing_Payment_Module_Consolidated_v1.0.docx`
- `ClinicCare_Clinical_EMR_Module_Consolidated_v1.0.docx`
- `ClinicCare_Identity_Access_Audit_Module_Consolidated_v1.0.docx`
- `ClinicCare_Laboratory_Management_Module_Consolidated_v1.0.docx`
- `ClinicCare_Maternity_ANC_Module_Consolidated_v1.0.docx`
- `ClinicCare_Notifications_Communication_Module_Consolidated_v1.0.docx`
- `ClinicCare_Offline_Operations_Synchronisation_Module_Consolidated_v1.0.docx`
- `ClinicCare_Patient_Management_Module_Consolidated_v1.2.docx`
- `ClinicCare_Pharmacy_Inventory_Module_Consolidated_v1.0.docx`
- `ClinicCare_Reporting_Analytics_Module_Consolidated_v1.0.docx`

Source status: several modules are explicitly marked draft for Product Owner, clinical, engineering or technical review. The documents are treated as requirements sources, not approval to silently resolve conflicts.

## Service Mapping

| Word module | Owning service | Documentation folder | Status |
|---|---|---|---|
| Appointment & Queue | appointment-service | `services/appointment-service/docs` | 24/24 files |
| Billing & Payment | billing-service | `services/billing-service/docs` | 24/24 files |
| Clinical / EMR | clinical-service | `services/clinical-service/docs` | 24/24 files |
| Identity / Access / Audit | identity-service | `services/identity-service/docs` | 24/24 files |
| Laboratory Management | laboratory-service | `services/laboratory-service/docs` | 24/24 files |
| Maternity / ANC | maternity-service | `services/maternity-service/docs` | 24/24 files |
| Notifications / Communication | notification-service | `services/notification-service/docs` | 24/24 files |
| Offline Operations / Synchronisation | sync-service | `services/sync-service/docs` | 24/24 files after this reconciliation |
| Patient Management | PatientService | `services/PatientService/docs` | 24/24 files |
| Pharmacy / Inventory | pharmacy-service | `services/pharmacy-service/docs` | 24/24 files |
| Reporting / Analytics | reporting-service | `services/reporting-service/docs` | 24/24 files |

## Files Added or Updated

- Added `services/sync-service/docs/04-security-quality/audit-and-observability.md`.
- Added this reconciliation report.
- No application code or runtime configuration was changed by this documentation reconciliation.

## Cross-Service Contradictions and Open Decisions

### Identifier collisions

- FRS and SRS reuse `FR-SYN-01` through `FR-SYN-05` for different Synchronisation meanings. Source-qualified IDs (`FRS::FR-SYN-*` and `SRS::FR-SYN-*`) must remain in traceability.
- FRS OD-03/OD-04 and SRS OD-03/OD-04 have different meanings. Do not treat an ID alone as the same decision across documents.

### Synchronisation and offline scope

- FRS local-server/no-cloud assumptions conflict with SRS cloud scope still being open.
- Offline cash payment recording is unresolved: FRS OD-19, partial SRS support, and SRS-INT-32 server-only payment transaction requirements do not agree.
- Offline medicine dispensing and local stock deduction are not approved until clinical/pharmacy reconciliation and stock policy are confirmed.
- Offline queue number issuance conflicts with read-only cached queue information in the SRS.
- Exact conflict roles, resolution precedence, retry limits, retention, cursor/replay policy and batch limits require approval.

### Maternity / ANC

- EDD/LMP calculation, gestational-age fields and ANC visit requirements need clinical confirmation.
- Risk classification and referral escalation policies are unresolved.
- FRS reminder timing conflicts with missed-visit reminder timing; exact trigger, retry and cancellation policy are unresolved.
- Partograph and delivery-outcome scope is SRS-expanded and requires clinical approval.
- Automatic ANC billing and its event/integration ownership require approval.
- Offline conflict handling for pregnancy, ANC, labour and delivery records requires clinical sign-off.

### Notifications

- SMS provider, sender identity, credentials, callbacks and sandbox arrangement remain blocked under OD-05.
- SMS content conflicts: source fragments mention patient/doctor names while SRS privacy guidance limits SMS to logistics/date/time/clinic content.
- ANC reminder timing conflicts; no single approved pre-visit/missed-visit rule is established.
- Laboratory recipient matrix and appointment/queue notification scope need role/patient-scope confirmation.
- Email, locale fallback, template management, retention, retry policy and notification opt-out exceptions remain open.

### Cross-Service Clinical Ownership

- Appointment lookup and encounter linkage may require approved service contracts before clinical and maternity workflows can perform server-side verification.
- Patient, Clinical and Maternity records must remain owned by their source services; sync must not become a hidden master store.
- Prescriptions, laboratory requests/results, stock movements and billing events require versioned event contracts and idempotent consumers.

## User Clarifications Received

- Offline deployment: local clinic server with approved cloud backup.
- Offline workflows: patient/appointment capture, cash payment recording, medicine dispensing and queue-number issuance are in scope.
- Maternity: pregnancy/ANC core scope, labour partograph, delivery outcomes and automatic ANC billing are in scope.
- Notifications: appointment logistics with patient/doctor names and clinic context, ANC SMS, and email delivery are in scope.
- Event infrastructure: HTTP internal event endpoints are approved as the current fallback.

These clarification decisions do not approve exact clinical ranges, payment reconciliation, stock rules, queue policy, reminder timing, notification provider details or cloud operations. Those items remain open below.

## Existing Implementation and Documentation Status

All existing service `docs/` folders follow the canonical structure. Existing open-decision files preserve proposed and unresolved items rather than declaring unapproved behavior implemented.

## Clarifications Requested Before Implementation Approval

The following operational decisions need clearer owner/Product Owner/clinical approval. The scope decisions listed below are already recorded and should not be reopened:

1. Define backup, failover and retention details for the approved local-server deployment with cloud backup.
2. Resolve how the approved offline cash scope can be implemented consistently with SRS-INT-32; approve reconciliation, settlement, reversal and audit controls before local payment persistence.
3. Approve one conflict-precedence and conflict-review policy for every offline domain operation.
4. Approve queue-number allocation and offline queue reset/order behavior.
5. Approve Maternity LMP/EDD, ANC visit, risk and partograph/delivery clinical rules.
6. Approve Notification SMS provider and exact permitted fields for patient-facing SMS.
7. Approve ANC reminder timing and Appointment/Maternity ownership.
8. Approve laboratory notification recipients and patient/doctor scope.
9. Approve notification retention, retry/dead-letter values and opt-out exceptions.
10. Select the event broker under OD-08. The HTTP/internal event fallback is an approved implementation direction; broker selection and operational delivery guarantees remain open.

## Verification

The canonical structure was checked mechanically against `enterprise-platform/services/doc.md`; only the Synchronisation audit/observability file was missing and has been added.
