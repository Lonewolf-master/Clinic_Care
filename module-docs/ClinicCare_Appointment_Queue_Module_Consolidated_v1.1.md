# ClinicCare Appointment & Queue Management

## Module M2 - Consolidated Requirements Specification

**Santé Plus Polyclinic** · Bamenda, Cameroon · December 2026

> **Version 1.1 — Unified review draft**  
> Pending Product Owner and stakeholder approval.  
> **Confidentiality:** Project use only.

## Contents

- [Document control](#document-control)
- [Purpose and review status](#purpose-and-review-status)
- [1. Scope and module overview](#1-scope-and-module-overview)
- [2. Actors, roles and preconditions](#2-actors-roles-and-preconditions)
- [3. Workflows and use cases](#3-workflows-and-use-cases)
- [4. Unified functional requirements and acceptance criteria](#4-unified-functional-requirements-and-acceptance-criteria)
- [5. Integrated source traceability](#5-integrated-source-traceability)
- [6. Business rules and constraints](#6-business-rules-and-constraints)
- [7. User stories](#7-user-stories)
- [8. Product backlog](#8-product-backlog-for-review)
- [9. Logical data schema](#9-logical-data-schema)
- [10. Interfaces and events](#10-interfaces-and-events)
- [11. Validation, error handling and offline behaviour](#11-validation-error-handling-and-offline-behaviour)
- [12. Verification and test coverage](#12-verification-and-test-coverage)
- [13. Open decisions for stakeholder review](#13-open-decisions-for-stakeholder-review)
- [14. Source references](#14-source-references)

## Document Control

| Attribute          | Value                                                                            |
| ------------------ | -------------------------------------------------------------------------------- |
| Document Title     | ClinicCare - Appointment & Queue Management Module Consolidated Specification    |
| Document Reference | CC-M2-CONS-v1.1                                                                  |
| Version / Status   | 1.1 - Unified review draft; pending Product Owner and stakeholder approval      |
| Client             | Santé Plus Polyclinic, Bamenda, Cameroon                                         |
| Source Documents   | ClinicCare FRS v1.0 (CC-FRS-v1.0); ClinicCare SRS v1.0 (CC-SRS-v1.0)             |
| Module / Owner     | M2 - Appointment & Queue Management; Appointment Service                         |
| Planned Sprint     | Sprint 3 (per SRS)                                                               |
| Prepared For       | Product Owner, Medical Director, clinical stakeholders, engineering and QA teams |
| Date               | December 2026                                                                    |

### Revision History

| Version | Date          | Description                                                                                                                                                                                             |
| ------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.0     | December 2026 | Initial review draft; source behaviours were shown in separate lists.                                                                                                                                   |
| 1.1     | December 2026 | Revised into one integrated Module M2 requirement baseline. Overlapping FRS and SRS behaviours are combined into unified requirements with source traceability; distinct behaviours remain represented. |

## Purpose and Review Status

This document is the unified Appointment & Queue Management (M2) specification formed by combining the applicable requirements from ClinicCare FRS v1.0 and ClinicCare SRS v1.0. Related behaviours from both sources are expressed once as integrated requirements, with both source identifiers retained in a traceability column. Distinct behaviours that exist in only one source remain part of the same unified baseline. This review draft is prepared before a separate implementation task plan and Trello import are created.

### Developer Reading Guide

Use the sections below as the implementation reference:

1. **Start with the baseline:** Section 4 contains the consolidated `CMP-APT` requirements and acceptance criteria. These are the working requirement IDs; `FRS` and `SRS` IDs are source references.
2. **Check dependencies and boundaries:** Sections 1-2 describe ownership, actors and permissions. Section 6 records business rules and technical constraints.
3. **Plan implementation:** Section 8 is a proposed backlog, not an approved sprint plan. Section 9 is a logical schema proposal, not a physical database design.
4. **Build and verify:** Sections 10-12 describe proposed interfaces, events, validation behaviour and test coverage.
5. **Resolve open policy choices:** Section 13 lists decisions that must not be silently treated as settled requirements. In particular, check decisions affecting queue numbering, offline queue writes, notification scope and privacy.

This is a unified baseline, not separate FRS and SRS requirement lists. Each `CMP-APT` requirement combines applicable behaviour from both sources and cites contributing source IDs. Because the FRS and SRS reuse some `FR-APT` numbers for different behaviours, qualify each source reference as `FRS` or `SRS`.

## 1. Scope and Module Overview

### 1.1 Purpose

Module M2 manages scheduled appointments and the flow of patients through the clinic waiting queue. It supports appointment booking, rescheduling and cancellation; doctor calendars and daily schedules; check-in and queue number generation for scheduled and walk-in patients; queue visibility and status progression; no-show handling; and notification triggers connected to the Notification Service.

### 1.2 In-Scope Capabilities

- Book an appointment for a registered patient, assigning appointment date, time slot, appointment type and doctor; reason is optional in both source data definitions.
- Validate date/time against past-date rules, configured working hours, closures and double-booking rules.
- Reschedule or cancel existing appointments while retaining history and cancellation reason.
- Display appointment schedules and calendar views for each doctor, including day, week and month views.
- Check in scheduled patients and create queue entries for both scheduled visits and walk-in patients.
- Issue sequential daily queue numbers, display the waiting queue, call the next patient and update queue status.
- Record no-shows and cancelled queue entries without deleting historical records.
- Initiate appointment reminders and queue/cancellation SMS through the Notification Service when configured.

### 1.3 Out of Scope / Owned by Other Modules

| Capability                                           | Boundary / Owner                                                                                                                                                  |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patient registration and identity data               | Patient Management / Patient Service owns patient identity. M2 consumes patientId and patient lookup; new patients must be registered before booking or queueing. |
| User authentication and role management              | Identity Service authenticates users and owns roles. M2 enforces permissions on its operations.                                                                   |
| SMS provider integration and delivery infrastructure | Notification Service owns gateway integration, provider credentials, dispatch and delivery status. M2 publishes relevant events/requests.                         |
| Clinical consultation documentation                  | Clinical/EMR Service creates the encounter when consultation starts; M2 provides queue state and relevant hand-off events.                                        |
| Reporting and statistics                             | Reporting Service consumes appointment/queue information. M2 owns source appointment and queue data.                                                              |

### 1.4 Context and Architecture

The system is described as a local, microservices-based application accessed through an API Gateway by Android tablets and desktop/web clients. Appointment Service owns appointment/queue domain data. Cross-service access is through APIs or domain events; one service must not directly read another service's database (SRS-INT-23). Synchronous REST is used where the user needs an immediate response; asynchronous events are used for notification and downstream workflows.

Source basis: FRS §5.2 (pages 19-24); SRS §4.2 (page 13), §3.2 (pages 9-10), §5.2 (pages 19-20), and §6 (pages 23-24).

## 2. Actors, Roles and Preconditions

| Actor / Role                   | M2 Responsibilities                                                                                                                                                                                                    | Permission Basis / Notes                                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Nurse                          | Primary operator: searches and selects a patient, books/reschedules/cancels appointments, checks in scheduled patients, registers walk-ins into queue, updates queue status, cancels queue entries and marks no-shows. | FRS primary actor; SRS allows Nurse to book/manage appointments and manage queues.                                                 |
| Doctor                         | Views own appointment calendar and waiting queue; calls next patient; updates consultation/queue status for own queue.                                                                                                 | FRS: views own queue and updates consultation status. SRS: queue action "Call Next Patient"; appointment calendar for each doctor. |
| Admin                          | Books/manages appointments, manages schedule configuration (working hours, slot duration, holidays/closures), and can mark no-shows.                                                                                   | SRS FR-APT-01, 05, 07.                                                                                                             |
| Cashier                        | Appointment view only according to the SRS role matrix. No booking, cancellation or queue-management permission is defined for Cashier.                                                                                | SRS §3.2. Scope of view fields should be confirmed; do not infer access to clinical queue details.                                 |
| Patient Service                | Provides patient lookup and valid patient identifier.                                                                                                                                                                  | M2 depends on Patient Service; does not own patient identity.                                                                      |
| Notification Service           | Receives appointment booked/cancelled/changed and queue-called notification events; sends SMS and records delivery outcome.                                                                                            | FRS event definitions and SRS service interaction matrix; SMS provider remains an external dependency.                             |
| Clinical Service               | Consumes queue consultation-start event to create/associate an encounter.                                                                                                                                              | FRS event queue.consultation_started; SRS requires clinical encounter to start from an active queue entry.                         |
| Identity Service / API Gateway | Authenticates user, supplies identity/role claims and enforces API-level authorisation.                                                                                                                                | SRS NFR-SEC-01, NFR-SEC-02 and SRS-SEC-03.                                                                                         |

### 2.1 Role Permission Matrix

| M2 Action                                  | Nurse                          | Doctor                | Admin                                                             | Cashier              |
| ------------------------------------------ | ------------------------------ | --------------------- | ----------------------------------------------------------------- | -------------------- |
| View appointment schedule / calendar       | Yes                            | Yes (doctor calendar) | Yes                                                               | Yes (view only)      |
| Book appointment                           | Yes                            | No stated permission  | Yes                                                               | No                   |
| Reschedule appointment                     | Yes                            | No stated permission  | Yes                                                               | No                   |
| Cancel appointment                         | Yes                            | No stated permission  | Yes                                                               | No                   |
| Configure working hours / slots / closures | No                             | No                    | Yes                                                               | No                   |
| Check in / issue queue number              | Yes                            | No stated permission  | No explicit SRS permission; FRS permits queue generation by Nurse | No                   |
| View active queue                          | Yes                            | Yes (own queue)       | Not explicitly specified                                          | No stated permission |
| Call next / update queue status            | Yes (per FRS and SRS workflow) | Yes (own queue; FRS)  | Not explicitly specified                                          | No                   |
| Cancel queue entry                         | Yes                            | No                    | No                                                                | No                   |
| Mark no-show                               | Yes                            | No                    | Yes                                                               | No                   |

**Permission item requiring confirmation:** The SRS role matrix gives Cashier appointment view access, while the FRS module actors only describe Nurse, Doctor and Admin appointment/queue workflows. It is not specified whether Cashier can see patient names, doctor schedules, reasons, or queue details. This is listed as an open decision.

### 2.2 Preconditions

| Operation                     | Preconditions from source requirements                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Schedule appointment          | User authenticated with Nurse or Admin role; patient is already registered and retrievable in Patient Service. |
| Reschedule appointment        | Appointment exists; authenticated Nurse or Admin. Cancellability/change window is not specified.               |
| Cancel appointment            | Appointment exists and is in a cancellable status; authenticated Nurse or Admin.                               |
| Check in / issue queue number | Patient exists or has been registered; Nurse role required in FRS for queue number generation.                 |
| Update queue status           | Queue entry exists; Nurse or Doctor for the relevant doctor's own queue.                                       |
| Mark no-show                  | Scheduled appointment exists and its appointment time has passed; Nurse or Admin.                              |

## 3. Workflows and Use Cases

### 3.1 UC-APT-01 - Schedule Patient Appointment

**Primary actor:** Nurse  
**Supporting services:** Patient Service, Appointment Service and Notification Service  
**Trigger:** The Nurse selects **Schedule Appointment** and searches for the patient.

**Successful flow**

1. Search for and select a registered patient.
2. Select a future date and time.
3. Enter the visit reason, if known.
4. Validate the date and check for booking conflicts.
5. Create the appointment and display confirmation.
6. Schedule an SMS reminder for 24 hours before the appointment.

**Alternative flows**

- A past date is rejected with a clear message.
- A same-patient, same-date appointment triggers a warning. The confirm-or-reschedule policy remains open for review.

**Exception flows**

- If the patient is not found, register the patient before booking.
- If SMS delivery fails, keep the appointment and log the delivery failure.

**Postconditions:** The appointment exists, is ready for check-in on the appointment day, and has an SMS reminder queued.

### 3.2 UC-APT-02 - Register Walk-in and Issue Queue Number

**Primary actor:** Nurse  
**Supporting services:** Patient Service and Appointment Service  
**Trigger:** A patient arrives at reception without a prior appointment.  
**Preconditions:** The Nurse is authenticated, and the patient record exists or is created.

**Successful flow**

1. Search for the patient by name, phone number or ID.
2. Select the patient record.
3. Select **Issue Queue Number**.
4. Generate the next sequential number for the day.
5. Create a queue entry with `WAITING` status.
6. Display the queue number and estimated wait, if it can be calculated.

**Alternative flow:** If the patient is new, complete registration in Patient Management first.

**Offline behaviour:** The FRS describes generating queue numbers locally and synchronising after reconnection. The SRS specifies read-only cached queue data while offline. This policy is unresolved; see [Section 11.1](#111-offline-policy-conflict) and decision OD-M2-08 in [Section 13](#13-open-decisions-for-stakeholder-review).

**Postconditions:** The queue entry exists with `WAITING` status, its number is displayed, and the daily queue is updated.

### 3.3 Combined End-to-End Flows

### Scheduled appointment to consultation

1. The Nurse selects a registered patient and books an appointment.
2. The system validates the patient, date and doctor schedule, then confirms the booking and schedules the reminder event.
3. When the patient arrives, the Nurse checks them in and the system creates a queue entry.
4. The patient appears in the doctor's queue. The Doctor calls the next patient.
5. The queue advances to `IN_CONSULTATION`; the Clinical Service receives `queue.consultation_started` and creates the encounter.

### Walk-in to consultation

1. A patient arrives without an appointment.
2. The Nurse searches for or registers the patient, then issues a queue number.
3. The system distinguishes the walk-in queue entry from appointment-based entries.
4. The entry appears in the doctor's queue; the Doctor calls the patient and starts the consultation.

### Appointment cancellation

1. The Nurse or Admin opens an existing appointment and enters the required cancellation reason.
2. The appointment status changes to `CANCELLED`, and the record remains in history.
3. A cancellation notification is requested when the patient has an eligible phone number.

### No-show

After the scheduled appointment time passes, the Nurse or Admin manually marks the appointment `NO_SHOW`. The event is retained for reporting. A grace period and automatic detection policy are not specified.

## 4. Unified Functional Requirements and Acceptance Criteria

This is the single functional requirement baseline for Module M2. Behaviours that overlap across the FRS and SRS are combined into one requirement; behaviours unique to either source are included in the same register. The Source References column preserves traceability without duplicating requirements into separate source lists. CMP-APT identifiers are the working identifiers for this consolidated specification.

**Identifier note:** The FRS and SRS independently use FR-APT-01 to FR-APT-07, but some same-numbered requirements describe different behaviours. Therefore, source references are always qualified as "FRS FR-APT-xx" or "SRS FR-APT-xx"; the CMP-APT ID is the single identifier to use for review and subsequent implementation planning.

| Unified ID  | Integrated Requirement                                                                                                                                                                                                                                                                                                                                                  | Actor / Priority                                                                             | Acceptance Criteria                                                                                                                                                                                                                                                                                                                                                                                                                                 | Source References                                                          |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| CMP-APT-001 | The system SHALL allow an authenticated Nurse or Admin to book an appointment for an existing patient. The booking shall identify the patient, appointment date, time slot, appointment type and assigned doctor. The visit reason may be recorded as an optional field.                                                                                                | Nurse, Admin<br><br>Must Have + SHALL                                                        | Given an active registered patient and an authorised Nurse/Admin, when valid booking details are submitted, the appointment is saved with patient, date, time, type and doctor; an optional reason is retained when entered; confirmation is displayed.                                                                                                                                                                                             | FRS FR-APT-01; SRS FR-APT-01                                               |
| CMP-APT-002 | The system SHALL validate appointment date, schedule eligibility and booking conflicts. Past dates and times outside configured working hours or closure periods shall be rejected. A confirmed appointment conflict for the same doctor shall be rejected. A same-patient/same-date duplicate shall be detected and surfaced for the approved warning/override policy. | System<br><br>Must Have + SHALL                                                              | Past dates are blocked. Slots outside Admin-configured working hours or closure dates cannot be booked. Conflicts with an existing confirmed appointment for the same doctor are rejected. Same-patient/same-date matches trigger the duplicate warning; whether this is a hard block or an overrideable warning remains subject to OD-M2-01.                                                                                                       | FRS FR-APT-02; SRS FR-APT-01, FR-APT-07; SRS §8.3                          |
| CMP-APT-003 | The system SHALL allow an authorised Nurse or Admin to reschedule an existing appointment to a new date/time. The prior appointment date/time shall remain traceable in appointment history. A modified-appointment notification request shall be generated according to the approved notification policy.                                                              | Nurse, Admin<br><br>Should Have + related SHALL                                              | After a valid reschedule, the active appointment displays the new date/time; the previous values, actor and change timestamp remain available in history; a modified-appointment notification is requested when the notification policy is enabled.                                                                                                                                                                                                 | FRS FR-APT-03; SRS FR-NOT-01                                               |
| CMP-APT-004 | The system SHALL allow an authorised Nurse or Admin to cancel an appointment only after a cancellation reason is supplied. The appointment status shall become CANCELLED, the record shall be retained, and a cancellation notification shall be requested when a patient phone number is registered.                                                                   | Nurse, Admin<br><br>Should Have + SHALL                                                      | Cancellation without a reason is rejected. A valid cancellation stores the reason, changes status to CANCELLED, retains the appointment for audit/reporting and requests SMS when eligible. SMS failure is logged and does not undo the cancellation. Exact reason-code versus free-text format is subject to OD-M2-07.                                                                                                                             | FRS FR-APT-04, BR-APT-05; SRS FR-APT-04, FR-NOT-01; SRS §8.3               |
| CMP-APT-005 | The system SHALL provide appointment schedule views. The daily schedule shall list appointments ordered by appointment time; each doctor shall have a visual calendar with day, week and month views and the defined appointment statuses.                                                                                                                              | Nurse, Doctor, Admin<br><br>Must Have + SHALL                                                | Authorised users can access the daily schedule; the schedule is ordered by time and updates when appointments are added. A doctor calendar can switch between day/week/month and displays SCHEDULED, CHECKED_IN, IN_PROGRESS, COMPLETED, CANCELLED and NO_SHOW.                                                                                                                                                                                     | FRS FR-APT-05; FRS §5.2.10; SRS FR-APT-02                                  |
| CMP-APT-006 | When a scheduled patient is checked in, the system SHALL create a queue entry for the assigned doctor and allocate the next valid daily queue number. Queue numbers shall be sequential and reset each calendar day; numbering scope must follow the policy approved under OD-M2-03.                                                                                    | Nurse / System<br><br>Must Have + SHALL                                                      | Check-in creates one queue entry linked to the appointment and patient; a positive daily sequential number is assigned and displayed. Concurrent check-ins do not receive duplicate numbers within the approved queue scope.                                                                                                                                                                                                                        | FRS FR-APT-06; FRS §5.2.8; SRS FR-APT-03; INT-APT-03                       |
| CMP-APT-007 | The system SHALL allow a Nurse to add a registered walk-in patient to the queue without a prior appointment. The entry shall be clearly distinguished from an appointment-based queue entry.                                                                                                                                                                            | Nurse<br><br>Must Have + SHALL                                                               | A patient with no appointment can be added to the queue; the record is marked as walk-in and can be distinguished from a scheduled patient in queue views and history.                                                                                                                                                                                                                                                                              | FRS FR-APT-06, UC-APT-02; SRS FR-APT-06; SRS §8.3 isWalkIn                 |
| CMP-APT-008 | The system SHALL display the current doctor-specific waiting queue to authorised Nurse and Doctor users and update it without manual page reload. The queue shall show queue number/position, patient name in a privacy-truncated form on shared displays, arrival time, current status and estimated waiting time.                                                     | Nurse, Doctor<br><br>Must Have + SHALL                                                       | A checked-in patient appears in the correct doctor queue. The queue includes number/position, truncated patient name, arrival time, status and wait estimate; updates appear without manual refresh. A numeric real-time refresh target remains open under OD-M2-16.                                                                                                                                                                                | FRS FR-APT-07; FRS §5.2.10; SRS FR-APT-03                                  |
| CMP-APT-009 | The system SHALL support queue progression through WAITING -> CALLED -> IN_CONSULTATION -> COMPLETED. The Doctor interface shall provide a Call Next Patient action. Invalid and backward transitions shall be rejected.                                                                                                                                                | Nurse, Doctor<br><br>Must Have + SHALL                                                       | The Doctor can call the next eligible patient. Only valid forward transitions are accepted; attempts to move a queue entry backwards or skip an unapproved state are blocked with the current state and valid next states shown. The source role wording differs on whether Nurse, Doctor or both may update every transition; see OD-M2-18.                                                                                                        | FRS FR-APT-08; SRS FR-APT-03                                               |
| CMP-APT-010 | The system SHALL allow an authorised Nurse to cancel a queue entry. A cancelled entry shall be removed from the active queue view but retained in the daily queue history.                                                                                                                                                                                              | Nurse<br><br>Should Have                                                                     | After cancellation, the entry is no longer in the active waiting queue and remains available in the relevant daily history with cancellation status and audit trace.                                                                                                                                                                                                                                                                                | FRS FR-APT-09                                                              |
| CMP-APT-011 | The system SHALL allow an authorised Nurse or Admin to manually mark an appointment as NO_SHOW after its scheduled time has passed.                                                                                                                                                                                                                                     | Nurse, Admin<br><br>SHALL                                                                    | Before the scheduled appointment time, the NO_SHOW action is unavailable. After the time passes, an authorised Nurse/Admin can mark NO_SHOW; the resulting status and actor/action are retained. Grace period is subject to OD-M2-12.                                                                                                                                                                                                               | SRS FR-APT-05; SRS §8.3 status                                             |
| CMP-APT-012 | The Appointment Service shall initiate notification events for appointment booking, modification and cancellation. A 24-hour appointment reminder shall be scheduled as specified in the FRS. A queue-called SMS may be requested when a queue status becomes CALLED, subject to approval. Notification delivery is owned by Notification Service.                      | System, Notification Service<br><br>SRS SHALL; reminder Should Have; queue-called Could Have | For each approved trigger, one notification request is emitted for a patient with an eligible registered phone number. The 24-hour reminder is scheduled at the approved time; queue-called notification is requested only if enabled. Missing phone or delivery failure is logged and must not block appointment/queue operations. SMS content contains only approved appointment logistics and no clinical information. See OD-M2-09 to OD-M2-11. | FRS FR-APT-10, FR-APT-11; SRS FR-NOT-01, FR-APT-04; SRS-SEC-13; FRS §5.2.9 |
| CMP-APT-013 | The system SHALL provide Admin-only appointment scheduling configuration, including working hours, time-slot durations and holiday/closure dates. Booking validation shall use the active configuration.                                                                                                                                                                | Admin<br><br>SHALL                                                                           | Admin can create/update the defined scheduling configuration. Non-Admin users cannot modify it. Appointment booking respects the active working hours, slot duration and closure dates. Recurrence, partial closures and doctor-specific calendars remain subject to OD-M2-15.                                                                                                                                                                      | SRS FR-APT-07                                                              |

### 4.1 Consolidated Appointment and Queue Status Model

| Domain      | Unified Status Values                                                                        | Operational Meaning / Source Mapping                                                                                                                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Appointment | SCHEDULED, CHECKED_IN, IN_PROGRESS, COMPLETED, CANCELLED, NO_SHOW                            | CHECKED_IN corresponds to the FRS "Arrived" status. SCHEDULED/COMPLETED/CANCELLED/NO_SHOW are common concepts across the sources. Exact trigger mapping between appointment and queue states requires confirmation under OD-M2-06. |
| Queue       | WAITING -> CALLED -> IN_CONSULTATION -> COMPLETED; CANCELLED is a terminal cancellation path | The ordered forward progression is specified by FRS BR-APT-03 / FR-APT-08. Cancellation removes the entry from the active queue but not from history. Appointment status must remain separate from queue status.                   |

**Separation rule:** An appointment represents a scheduled visit; a queue entry represents a patient's position and progress through service. Check-in links the two for scheduled visits. A walk-in may enter the queue without a scheduled appointment, subject to the approved logical data model.

## 5. Integrated Source Traceability

The following mapping shows where the FRS and SRS requirements have been combined into the single CMP-APT register. It is a many-to-one traceability map: the sources remain identifiable, but the implementation baseline is expressed once in Section 4.

| Unified Requirement | FRS Source References        | SRS Source References            | Integrated Treatment                                                                                                                        |
| ------------------- | ---------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| CMP-APT-001         | FR-APT-01                    | FR-APT-01                        | Unified appointment booking form, roles and booking fields.                                                                                 |
| CMP-APT-002         | FR-APT-02                    | FR-APT-01; FR-APT-07; §8.3       | Combines past-date and same-patient/date duplicate warning with same-doctor confirmed conflict rejection and schedule eligibility.          |
| CMP-APT-003         | FR-APT-03                    | FR-NOT-01                        | Rescheduling and retention of previous time values; includes modified-appointment notification request.                                     |
| CMP-APT-004         | FR-APT-04; BR-APT-05         | FR-APT-04; FR-NOT-01; §8.3       | Cancellation reason, CANCELLED status, notification and retention of appointment history.                                                   |
| CMP-APT-005         | FR-APT-05; §5.2.10           | FR-APT-02                        | Combines daily ordered schedule with doctor calendar day/week/month views and status rendering.                                             |
| CMP-APT-006         | FR-APT-06; §5.2.8            | FR-APT-03; INT-APT-03            | Combines check-in, queue entry creation and daily sequential numbering.                                                                     |
| CMP-APT-007         | FR-APT-06; UC-APT-02         | FR-APT-06; §8.3 isWalkIn         | Walk-in queue registration without a prior appointment and source distinction.                                                              |
| CMP-APT-008         | FR-APT-07; §5.2.10           | FR-APT-03                        | Combines waiting queue view, automatic refresh, position, privacy-truncated name and wait estimate.                                         |
| CMP-APT-009         | FR-APT-08                    | FR-APT-03                        | Combines queue progression, forward-only state changes and Call Next Patient action.                                                        |
| CMP-APT-010         | FR-APT-09                    | —                                | Queue-entry cancellation and retention in daily history; behaviour exists only as an explicit functional item in the FRS.                   |
| CMP-APT-011         | §5.2.8 status values         | FR-APT-05                        | Manual no-show action by Nurse/Admin after appointment time passes.                                                                         |
| CMP-APT-012         | FR-APT-10; FR-APT-11; §5.2.9 | FR-NOT-01; FR-APT-04; SRS-SEC-13 | Combines booking/modification/cancellation notices, 24-hour reminders and optional queue-called SMS under notification/privacy constraints. |
| CMP-APT-013         | —                            | FR-APT-07                        | Admin-only schedule configuration.                                                                                                          |

**Why source qualifiers matter:** The FRS and SRS both use FR-APT-01 etc., but they do not always define the same feature under the same number. In this specification, CMP-APT-001 to CMP-APT-013 are the only functional requirement IDs used for Module M2 review and future task planning. FRS/SRS IDs are traceability references, not duplicate requirements.

## 6. Business Rules and Constraints

### 6.1 Integrated Business Rules

| Rule ID   | Business Rule                                                                                            | Source Status | Consolidated Treatment                                                                                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-APT-01 | Queue numbers reset to 1 at the start of each calendar day.                                              | Confirmed     | Retain. The sequence scope (clinic-wide, department or doctor) is not specified.                                                                                                               |
| BR-APT-02 | A patient may appear on the queue only once per day per department.                                      | Proposed      | Keep as proposed only. Department dimension and exceptions require stakeholder confirmation.                                                                                                   |
| BR-APT-03 | Queue status must progress Waiting -> Called -> In Consultation -> Completed; no backward transitions.   | Confirmed     | Retain as a queue-state business rule. Cancellation is a separate path to CANCELLED.                                                                                                           |
| BR-APT-04 | SMS reminders are only sent to patients with a valid phone number; missing phone number is not an error. | Confirmed     | Retain as a Notification Service eligibility rule. After the Patient Module decision, newly registered patients have a mandatory phone; existing patient records may still lack a valid phone. |
| BR-APT-05 | Cancelled appointments are retained for audit/reporting and not physically deleted.                      | Confirmed     | Retain. Use status/history, not physical deletion.                                                                                                                                             |

### 6.2 Module Constraints

| Constraint Area               | Constraint / Source                                                                                                                                      | Impact on M2                                                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Patient dependency            | Patient must exist in Patient Service before scheduling; walk-in must also resolve to a patient (FRS preconditions and UC-APT-02).                       | Do not create appointment/queue with an unknown patient identifier. New patient registration occurs in M1.                           |
| Identity and roles            | All API requests require authenticated user; API endpoints enforce role authorisation (NFR-SEC-01/02; SRS-SEC-03).                                       | Booking, configuration and queue operations must enforce action-level permissions server-side.                                       |
| Operating environment         | On-premises clinic server and clinic LAN; Android tablets and desktop/web clients; no cloud dependency for core operations (SRS overall environment).    | M2 must function on LAN and handle disconnected tablet behaviour according to approved offline policy.                               |
| Offline queue access          | SRS §7.1: Queue management is read-only cache; real-time queue requires connectivity.                                                                    | Offline modifications and local queue numbering are not in the SRS offline scope.                                                    |
| Offline queue-write behaviour | FRS UC-APT-02 describes local queue-number generation and later synchronisation. SRS §7.1 permits read-only cached queue access while offline.           | Conflicting source policies; requires Product Owner decision before build.                                                           |
| Bilingual operation           | English/French UI and error messages (FRS 5.2.10; SRS-INT-02, SRS-LOC-01/02).                                                                            | All M2 calendar, appointment, queue, validation and status labels/messages must be localised.                                        |
| Date/time formats             | Display date/time in locale format DD/MM/YYYY; API transport uses ISO 8601 (SRS-INT-09; SRS-LOC-02).                                                     | Store/transport machine-readable date/time; render local display in UI. Timezone semantics need confirmation.                        |
| Security and privacy          | HTTPS TLS 1.2+; no PII/PHI in error messages; SMS limited to appointment logistics; audit records for relevant actions (SRS-SEC-05, 12, 13; NFR-SEC-03). | Avoid sending clinical details in SMS; minimise patient identifiers in events and shared queue screens.                              |
| Performance and scale         | Standard API response within 2 seconds under <=20 concurrent users (NFR-PERF-01); at least 50 concurrent LAN users (SRS-SCL-01).                         | Schedule and queue lookups should satisfy standard query performance target; SRS does not define a numeric real-time refresh target. |
| Reliability                   | Server recovery within 5 minutes after unexpected restart; committed transactions durable (SRS-REL-02/03).                                               | Appointment and queue writes must be persisted reliably.                                                                             |
| Project constraints           | SRS: 18,000,000 XAF budget, four developers, six-month / eight-sprint delivery window.                                                                   | M2 scope and implementation effort must be prioritised within the broader ClinicCare delivery constraints.                           |

### 6.3 Notification Dependencies and Content Constraints

| Trigger                                   | Source Rule                                                                                                                                                                    | Notes / Issue                                                                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Appointment booked / modified / cancelled | SRS FR-NOT-01: SMS when appointment booked, modified or cancelled.                                                                                                             | Owned by Notification Service; provider is OD-05. Patient must have phone; missing number means notification skipped and logged.                                    |
| 24-hour appointment reminder              | FRS FR-APT-10 / UC-APT-01.                                                                                                                                                     | Not explicitly listed as an SRS FR-APT item; confirm that this remains in scope alongside SRS FR-NOT-01.                                                            |
| Queue number called                       | FRS FR-APT-11 and event queue.called.                                                                                                                                          | Not explicitly listed as an SRS appointment requirement; confirm whether called-queue SMS remains in scope.                                                         |
| Cancellation reason                       | SRS FR-APT-04 says mandatory reason code; FRS FR-APT-04 says cancellation reason; Appointment entity stores cancellationReason string(500).                                    | Reason code catalogue vs free text not defined.                                                                                                                     |
| SMS content                               | SRS FR-NOT-01 says name, appointment date/time, doctor name, clinic name; SRS-SEC-13 says SMS content limited to logistics (date, time, clinic name), no clinical information. | Potential privacy/content inconsistency: patient name and doctor name appear in notification specification but not in security limit list. Confirm approved fields. |

## 7. User Stories

The following user stories translate the combined requirements into user-centred outcomes. They are a proposed consolidation for review; they do not replace source requirement IDs.

| Story ID  | User Story                                                                                                                                                          | Requirement Trace | Priority | Acceptance Summary                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| US-APT-01 | As a Nurse, I want to book an appointment for an existing patient with a date, time slot, appointment type and assigned doctor, so that the visit is scheduled.     | CMP-APT-001       | Must     | Booking is saved with patient, date/time, type, doctor and optional reason; confirmation appears; conflicting confirmed doctor slot is rejected. |
| US-APT-02 | As a Nurse/Admin, I want date and appointment conflict validation, so that invalid or duplicate bookings are prevented or surfaced.                                 | CMP-APT-002       | Must     | Past dates are rejected; same patient/date warning is shown; same-doctor confirmed conflict is rejected.                                         |
| US-APT-03 | As a Nurse/Admin, I want to reschedule an appointment while preserving the previous date/time, so that schedule changes remain traceable.                           | CMP-APT-003       | Should   | New date/time is displayed; prior schedule is preserved in history.                                                                              |
| US-APT-04 | As a Nurse/Admin, I want to cancel an appointment with a reason, so that the patient and clinic records reflect the cancellation.                                   | CMP-APT-004       | Must     | Reason is required; status becomes CANCELLED; notification requested where eligible; cancellation remains retained.                              |
| US-APT-05 | As a Doctor/Nurse, I want to view appointment calendars by day, week and month, so that I can plan and manage patient flow.                                         | CMP-APT-005       | Must     | Doctor calendar supports day/week/month and displays recognised status values; daily view sorts by time.                                         |
| US-APT-06 | As a Nurse, I want to check in a scheduled patient and issue a queue number, so that the patient joins the waiting line.                                            | CMP-APT-006       | Must     | Check-in creates queue entry; next valid daily number is allocated; appointment is associated with the queue entry.                              |
| US-APT-07 | As a Nurse, I want to add a walk-in patient to the queue without an appointment, so that unscheduled patients can be served.                                        | CMP-APT-007       | Must     | Walk-in can be added without prior appointment and is distinguishable from scheduled appointment entry.                                          |
| US-APT-08 | As a Nurse/Doctor, I want to see a live doctor-specific queue with position, privacy-safe patient display and wait estimate, so that I can manage waiting patients. | CMP-APT-008       | Must     | Queue shows number/position, truncated name, arrival time/status and wait estimate; refreshes without manual reload.                             |
| US-APT-09 | As a Nurse/Doctor, I want to call the next patient and advance queue status, so that consultation flow is controlled.                                               | CMP-APT-009       | Must     | Only allowed forward status transitions succeed; invalid or backward transitions are blocked.                                                    |
| US-APT-10 | As a Nurse, I want to cancel a queue entry while retaining it in daily history, so that the active queue is accurate without losing audit history.                  | CMP-APT-010       | Should   | Cancelled entry disappears from active view but is retained in daily history.                                                                    |
| US-APT-11 | As a Nurse/Admin, I want to mark a patient as no-show after the scheduled time, so that attendance records are accurate.                                            | CMP-APT-011       | Must     | Manual NO_SHOW action is available to Nurse/Admin after scheduled time passes.                                                                   |
| US-APT-12 | As a patient with a valid phone number, I want appointment reminders and relevant notifications, so that I know when to attend.                                     | CMP-APT-012       | Should   | 24-hour reminder, cancellation and called-queue SMS triggers are confirmed; delivery state logged; no clinical data in SMS.                      |
| US-APT-13 | As an Admin, I want to configure clinic/doctor working hours, slot lengths, appointment types and closures, so that booking follows clinic scheduling policy.       | CMP-APT-013       | Must     | Admin-only configuration changes drive booking validation and calendar slots.                                                                    |

## 8. Product Backlog (For Review)

This is a proposed product backlog for review, not a Trello export. Priority labels are recommendations derived from source "Must Have / Should Have / Could Have" ratings and SRS SHALL statements. Sprint sequencing is indicative and must be confirmed against the project plan and dependencies.

| Backlog ID | Title / Deliverable                                 | Work Description                                                                                                             | Traceability                                                        | Priority                 | Dependencies                                           | Definition of Done / Acceptance                                    |
| ---------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------ |
| PB-APT-001 | Appointment booking form and create flow            | As Nurse/Admin, create appointment with patient, doctor, date/time, appointment type and optional reason.                    | CMP-APT-001                                                         | P1 - Must                | Patient Service; Identity; API Gateway                 | Booking stored and confirmation shown.                             |
| PB-APT-002 | Booking validation and conflict rules               | Block past dates; apply working hours/slot and doctor conflict check; surface same-patient/date warning.                     | CMP-APT-002, 013                                                    | P1 - Must                | PB-APT-001; confirmed conflict policy                  | No invalid/conflicting booking accepted.                           |
| PB-APT-003 | Appointment calendar and daily schedule             | Provide doctor day/week/month calendar and daily time-ordered schedule.                                                      | CMP-APT-005                                                         | P1 - Must                | PB-APT-001; appointment status model                   | Schedule views render correctly and update.                        |
| PB-APT-004 | Reschedule and appointment history                  | Reschedule existing appointment and retain prior schedule values.                                                            | CMP-APT-003                                                         | P2 - Should              | PB-APT-001; history/audit decision                     | Old and new appointment time traceable.                            |
| PB-APT-005 | Appointment cancellation                            | Cancel appointment with reason, persist status and request notification.                                                     | CMP-APT-004                                                         | P1 - Must                | Notification Service; reason code decision             | Cancellation retained; required reason present.                    |
| PB-APT-006 | Appointment check-in and queue entry                | Check in appointment and create doctor-specific queue entry.                                                                 | CMP-APT-006                                                         | P1 - Must                | PB-APT-001; Patient Service; queue model               | Check-in inserts queue entry exactly once.                         |
| PB-APT-007 | Walk-in queue registration                          | Add a registered patient to queue without prior appointment, flagged as walk-in.                                             | CMP-APT-007                                                         | P1 - Must                | Patient Service; queue sequence policy                 | Walk-in source clearly distinguished.                              |
| PB-APT-008 | Queue numbering and daily reset                     | Generate sequential queue numbers and implement daily reset with configured sequence scope.                                  | CMP-APT-006; BR-APT-01/02                                           | P1 - Must                | Queue scope decision; concurrency-safe numbering       | Unique sequential number assigned within approved scope.           |
| PB-APT-009 | Doctor waiting queue display                        | Display patient position, privacy-truncated name, arrival time/status and wait estimate.                                     | CMP-APT-008                                                         | P1 - Must                | Queue entity; patient lookup; real-time refresh policy | Queue refreshes without manual reload.                             |
| PB-APT-010 | Queue state transition service                      | Implement Waiting -> Called -> In Consultation -> Completed and cancellation path.                                           | CMP-APT-009, 010                                                    | P1 - Must                | Clinical Service event contract; role matrix           | Invalid/backward state moves rejected.                             |
| PB-APT-011 | No-show action                                      | Allow Nurse/Admin to mark NO_SHOW after appointment time has passed.                                                         | CMP-APT-011                                                         | P1 - Must                | Appointment state model                                | Manual no-show action available only after time passes.            |
| PB-APT-012 | Schedule configuration                              | Admin screens and service for working hours, slot duration, appointment type, holiday/closure dates.                         | CMP-APT-013                                                         | P1 - Must                | Admin access; configuration model                      | Configuration persists and is applied by booking rules.            |
| PB-APT-013 | Appointment reminder and cancellation notifications | Publish scheduled/modified/cancelled notifications and schedule 24-hour reminder per approved policy.                        | CMP-APT-004, 012                                                    | P2 - Should              | Notification Service; OD-05; content policy            | Event triggers and outcomes logged.                                |
| PB-APT-014 | Queue-called SMS notification                       | Publish queue.called and send SMS if approved and number exists.                                                             | CMP-APT-012                                                         | P3 - Could               | Notification Service; SMS scope decision               | Call event creates one notification request.                       |
| PB-APT-015 | API contracts and domain events                     | Complete REST contracts, status transitions and versioned events for booking/check-in/queue/cancel/reschedule.               | SRS INT-APT-01..04; FRS §5.2.9; SRS-INT-21..29                      | P1 - Must                | API Gateway; downstream services; SDD                  | Contract tests pass; event consumer idempotent.                    |
| PB-APT-016 | Security, audit and bilingual UI                    | Apply RBAC, audit event logging, English/French labels and accessible tablet controls.                                       | SRS-INT-01..10; NFR-SEC-01..03; SRS-SEC-03/05/12/13; SRS-LOC-01..02 | P1 - Must                | Identity Service; localisation; security review        | Role tests pass; no sensitive data exposed; all screens localised. |
| PB-APT-017 | Offline queue behaviour                             | Implement only the offline appointment/queue capabilities approved by the PO; SRS currently limits queue to read-only cache. | FRS UC-APT-02; SRS §7.1; SRS-INT-30..42                             | P1 - Blocked by decision | Sync Service; device storage; offline policy decision  | Offline behaviour conforms to signed-off policy.                   |
| PB-APT-018 | Verification and UAT                                | Unit, API, integration, performance, security and clinical UAT for appointment and queue flows.                              | TC-APT-001..007; SRS-VER-01..07; FRS §5.2.14                        | P1 - Must                | All M2 backlog items                                   | All approved acceptance tests pass.                                |

Backlog sizing, named assignees, target dates and sprint commitments are intentionally not filled in. They belong in the separate task-planning/export step after this specification is reviewed.

## 9. Logical Data Schema

The SRS contains an Appointment Entity data dictionary (§8.3, pages 28-29), while the FRS defines appointment and queue fields (§5.2.8, pages 22-23). The unified logical model below integrates those fields and separates appointment scheduling from queue participation. The physical table design, database engine, foreign-key implementation across microservices and indexing remain Software Design Description (SDD) decisions.

### 9.1 Appointment Entity - Integrated Data Dictionary

| Field              | Type        | Required    | Default                       | Validation / Constraint                                                                                                       | Source                                         |
| ------------------ | ----------- | ----------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| appointmentId      | UUID(36)    | Yes         | System-generated UUID v4      | Unique; primary identifier                                                                                                    | FRS appointment_id + SRS appointmentId         |
| patientId          | UUID(36)    | Yes         | Patient Service internal UUID | Use internal patient UUID as cross-service reference; human-readable clinicId is for display only. No direct database access. | FRS patient_id + SRS patientId + M1 convention |
| doctorId           | UUID(36)    | Yes         | User input / assigned doctor  | Must reference User with Doctor role                                                                                          | SRS                                            |
| appointmentDate    | Date        | Yes         | —                             | Must not be in the past                                                                                                       | FRS appointment_date + SRS appointmentDate     |
| timeSlot           | Time        | Yes         | —                             | HH:MM; within configured working hours                                                                                        | FRS appointment_time + SRS timeSlot            |
| appointmentType    | String(100) | Yes         | —                             | From configured appointment type catalogue                                                                                    | SRS                                            |
| reason             | String(500) | No          | NULL                          | Free text; optional; sensitive field in SRS                                                                                   | FRS reason + SRS reason                        |
| status             | Enum        | Yes         | SCHEDULED                     | SCHEDULED, CHECKED_IN, IN_PROGRESS, COMPLETED, CANCELLED, NO_SHOW; CHECKED_IN maps to FRS ARRIVED                             | FRS status + SRS status                        |
| isWalkIn           | Boolean     | Yes         | false                         | Distinguishes walk-in from scheduled appointment                                                                              | SRS                                            |
| cancellationReason | String(500) | Conditional | NULL                          | Required if status = CANCELLED                                                                                                | SRS                                            |
| bookedBy           | UUID(36)    | Yes         | —                             | Reference to User who created/booked the appointment                                                                          | FRS created_by + SRS bookedBy                  |
| createdAt          | DateTime    | Yes         | Now                           | ISO 8601                                                                                                                      | SRS                                            |

**Patient reference convention (confirmed in Module 1 review):** Appointment.patientId stores the Patient Management internal UUID for service-to-service references. The human-readable ClinicCare clinicId is displayed in the UI/card/queue where appropriate; it is not the relational reference key.

### 9.2 QueueEntry Entity - Consolidated Logical Extension

**Schema status:** The SRS does not define a separate Queue entity in its data dictionary. The FRS specifies queue-specific fields. A separate QueueEntry entity is therefore shown as a proposed logical extension to avoid overloading Appointment status with queue lifecycle values. Confirm with the technical architect before physical implementation.

| Field                 | Type        | Required    | Default              | Validation / Source Note                                                                                     |
| --------------------- | ----------- | ----------- | -------------------- | ------------------------------------------------------------------------------------------------------------ |
| queueEntryId          | UUID        | Yes         | System-generated     | Proposed primary key; the source FRS does not name this field.                                               |
| appointmentId         | UUID        | No          | NULL                 | References Appointment when queue entry comes from a scheduled booking; NULL for pure walk-in if approved.   |
| patientId             | UUID        | Yes         | —                    | Reference to Patient Service; use internal patient UUID as cross-service key.                                |
| doctorId              | UUID        | Conditional | —                    | Needed for SRS queue-per-doctor; assigned doctor/queue owner. Whether walk-in has doctor at check-in is TBD. |
| departmentId          | UUID/String | TBD         | —                    | Needed only if BR-APT-02 per-department uniqueness is approved; department catalogue is not specified.       |
| queueDate             | Date        | Yes         | Current clinic date  | Partition/sequence date for daily queue numbering; timezone/cutover is TBD.                                  |
| queueNumber           | Integer     | Yes         | Generated            | Positive integer; unique per day within approved numbering scope. Source FRS field queue_number.             |
| sourceType            | Enum        | Yes         | SCHEDULED or WALK_IN | Proposed explicit mapping; SRS Appointment.isWalkIn is already specified.                                    |
| queueStatus           | Enum        | Yes         | WAITING              | WAITING, CALLED, IN_CONSULTATION, COMPLETED, CANCELLED. Source FRS field queue_status.                       |
| arrivedAt             | DateTime    | No          | On check-in          | System-generated on check-in. Source FRS arrived_at.                                                         |
| calledAt              | DateTime    | No          | NULL                 | Proposed timestamp to support queue-called event and wait calculations; not specified as an FRS field.       |
| consultationStartedAt | DateTime    | No          | NULL                 | Proposed timestamp for transition audit/metrics; not specified as an FRS field.                              |
| completedAt           | DateTime    | No          | NULL                 | System-generated on completion. Source FRS completed_at.                                                     |
| createdBy             | UUID        | Yes         | Authenticated user   | Foreign-key/logical reference to Identity Service. Source FRS created_by.                                    |
| createdAt             | DateTime    | Yes         | Now                  | Proposed system timestamp for traceability.                                                                  |
| updatedAt             | DateTime    | Yes         | Now                  | Proposed concurrency/audit timestamp.                                                                        |

### 9.3 Appointment Change History - Proposed

| Field                            | Type        | Purpose / Constraint                                                          |
| -------------------------------- | ----------- | ----------------------------------------------------------------------------- |
| historyId                        | UUID        | System-generated primary key.                                                 |
| appointmentId                    | UUID        | Reference to the appointment.                                                 |
| changeType                       | Enum/String | BOOKED, RESCHEDULED, CANCELLED, CHECKED_IN, NO_SHOW or other approved action. |
| oldAppointmentDate / oldTimeSlot | Date / Time | Previous schedule values; required for reschedule history.                    |
| newAppointmentDate / newTimeSlot | Date / Time | New schedule values for reschedule.                                           |
| reason                           | String(500) | Change/cancellation reason, where applicable.                                 |
| changedBy                        | UUID        | Authenticated user who performed the action.                                  |
| changedAt                        | DateTime    | Timestamp; ISO 8601.                                                          |

Reason for proposed history entity: FRS FR-APT-03 explicitly requires the original date/time to remain in history. The SRS does not define an appointment history entity or fields for prior values. Audit logging exists as a cross-system requirement, but a business-readable reschedule history record is not specified.

### 9.4 Schedule Configuration Entities - Proposed Logical Model

| Entity                | Candidate Fields                                                                         | Source Basis / Open Items                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| AppointmentType       | appointmentTypeId, name_en, name_fr, isActive                                            | SRS requires appointmentType from a configured catalogue; catalogue structure is not specified.        |
| DoctorSchedule        | doctorId, dayOfWeek, startTime, endTime, slotDurationMinutes, effectiveFrom, effectiveTo | SRS FR-APT-07 requires working hours and slot durations; assignment scope and recurring rules are TBD. |
| ClinicClosure         | closureId, date, closureName/reason, isActive, createdBy                                 | SRS FR-APT-07 requires holiday/closure dates; recurrence and partial-day closures are TBD.             |
| Department (optional) | departmentId, name, active                                                               | Only needed if queue policy is per department (FRS BR-APT-02 proposed). Not defined elsewhere in M2.   |

### 9.5 Relationships and Proposed Constraints

- Patient 1 -> many Appointments; patientId is a cross-service reference to Patient Service.
- Doctor/User 1 -> many Appointments; doctorId references a User account with Doctor role.
- Appointment 0..1 -> 1 QueueEntry for an appointment that is checked in. Walk-in QueueEntry may have no Appointment relationship; confirm representation.
- Appointment 1 -> many AppointmentHistory entries; supports reschedule/cancellation traceability.
- AppointmentType / DoctorSchedule / ClinicClosure provide schedule validation and slot configuration.
- Candidate unique key: (appointmentDate, doctorId, timeSlot) or equivalent overlap validation for confirmed appointments; exact overlap policy must be specified.
- Candidate unique key: (queueDate, queueScope, queueNumber); queueScope is open (clinic, department or doctor).
- Candidate rule: one patient per queue per day per department only if BR-APT-02 is approved.

### 9.6 Simplified Relationship View

```
PATIENT SERVICE (Patient) 1 ---- * APPOINTMENT  * ---- 1 USER (Doctor)
APPOINTMENT 1 ---- 0..1 QUEUE_ENTRY  ---- 1 USER (createdBy)
APPOINTMENT 1 ---- * APPOINTMENT_HISTORY
APPOINTMENT_TYPE / DOCTOR_SCHEDULE / CLINIC_CLOSURE -> Appointment validation
```

## 10. Interfaces and Events

### 10.1 Consolidated Appointment and Queue Interfaces

| Interface ID | Method / Proposed Path | Purpose | Consumers / Notes |
| --- | --- | --- | --- |
| `INT-APT-01` | `POST /api/appointments` | Create/book appointment. | API Gateway / frontend; appointment creation. |
| `INT-APT-02` | `GET /api/appointments?date={d}&doctorId={id}` | Get appointment schedule for date and doctor. | Frontend / calendar; query parameters proposed in SRS. |
| `INT-APT-03` | `PUT /api/appointments/{id}/checkin` | Check in patient. | Frontend; queue creation trigger implied by SRS FR-APT-03. |
| `INT-APT-04` | `GET /api/queue?doctorId={id}` | Get doctor queue. | Frontend Nurse/Doctor views. |
| FRS proposed route | `POST /appointments` | Create appointment. | FRS-suggested path; not versioned in the source contract. |
| FRS proposed route | `GET /appointments/schedule?date=` | Daily schedule. | Frontend and Reporting Service. |
| FRS proposed route | `POST /queue` | Issue queue number / create queue entry. | Frontend. |
| FRS proposed route | `GET /queue?date=` | Get current daily queue. | Frontend Nurse/Doctor views. |
| FRS proposed route | `PATCH /queue/{id}/status` | Update queue status. | Clinical Service consumes downstream event. |

**API contract gap:** The SRS defines booking, schedule retrieval, check-in and queue retrieval interfaces. The FRS also proposes queue creation and queue-status update endpoints. Neither source fully specifies M2 reschedule, cancellation, no-show, queue cancellation, doctor configuration, appointment calendar range queries or history endpoints. Final paths and methods belong in the OpenAPI/SDD.

### 10.2 Domain Events

| Domain Event (FRS event definition) | Trigger / Payload Summary | Consumer / Pattern |
| --- | --- | --- |
| `appointment.scheduled` | Appointment successfully booked; patient ID and appointment date/time. | Notification Service; async event. |
| `appointment.cancelled` | Appointment cancelled. | Notification Service; async event. |
| `queue.called` | Patient queue entry transitions to Called; patient ID and queue number. | Notification Service (SMS); async event. |
| `queue.consultation_started` | Queue entry transitions to In Consultation. | Clinical Service; async event to begin encounter. |

### 10.3 Cross-Service Communication Constraints

| Requirement | Constraint |
| --- | --- |
| `SRS-INT-21` | Use synchronous REST over HTTPS when an interaction requires an immediate response. |
| `SRS-INT-22` | Use asynchronous event messaging for downstream notifications when the caller need not wait. |
| `SRS-INT-23` | Services must not access another service's datastore directly; use published APIs or events. |
| `SRS-INT-24` | Propagate a Correlation-ID with each inter-service call. |
| `SRS-INT-25` to `SRS-INT-29` | Events use unique, versioned type IDs; minimise PHI in payloads; support at-least-once delivery; require idempotent consumers; and send failed events to a dead-letter store with an Admin alert. |
| `SRS-INT-11` | Use the standard API success/error response envelope; `SRS-ERR-01` defines safe errors and structured fields. |
| `SRS-INT-12` | Mutual TLS for internal service calls is proposed, pending architect confirmation. |

## 11. Validation, Error Handling and Offline Behaviour

| Scenario                                   | Expected System Behaviour                                                                            | Source                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Appointment date in past                   | Block submission; show "Date must be in the future".                                                 | FRS §5.2.11; SRS FR-APT-01                         |
| Patient not found                          | Prompt user to register the patient first; do not create appointment with missing patient reference. | FRS §5.2.11; UC-APT-01/02                          |
| Same-patient / same-date duplicate         | Show warning before proceeding; exact rule for multiple departments/doctors must be approved.        | FRS FR-APT-02 / UC-APT-01                          |
| Same-doctor confirmed appointment conflict | Reject the booking.                                                                                  | SRS FR-APT-01                                      |
| Outside configured working hours / closure | Reject or prevent slot selection. Precise message/override policy not specified.                     | SRS FR-APT-07 + §8.3 validation                    |
| Invalid queue transition                   | Block; show current status and valid next states.                                                    | FRS §5.2.11                                        |
| SMS delivery failure                       | Log failure and show warning as appropriate; must not undo appointment creation/cancellation.        | FRS FR-APT-04/10; UC-APT-01                        |
| Cancellation without reason                | Reject cancellation until reason is supplied. Reason code versus free text remains open.             | SRS FR-APT-04; FRS FR-APT-04                       |
| Database write failure                     | Return safe generic error; log details server-side; never leak SQL/system internals.                 | General SRS-ERR-01 and FRS system handling pattern |
| Unauthorised action                        | Return 403; keep endpoint protected at API Gateway and service layer.                                | NFR-SEC-02; SRS-SEC-03                             |

### 11.1 Offline Policy Conflict

| Source                     | Offline Queue Behaviour                                                                                                                                                          | Status                                          |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| FRS UC-APT-02              | If system offline, generate queue number locally and synchronise when connectivity returns.                                                                                      | FRS offline exception flow.                     |
| SRS §7.1                   | Queue management supports read-only cache; real-time queue requires connectivity.                                                                                                | SRS baseline; no offline queue writes.          |
| SRS FR-SYN-01 / INT-30..42 | Offline capture and encrypted local data/sync protocols exist for designated flows; queue data uses read-only cache and conflict management rules apply to records that do sync. | Queue write support is not explicitly included. |

**Decision required before build:** Choose whether offline mode permits issuing local queue numbers and creating queue entries, or only viewing cached queue data. These behaviours cannot both be the sole system policy. If offline queue creation is approved, numbering collisions, provisional identifiers, idempotency and conflict rules must be defined.

## 12. Verification and Test Coverage

| Test Reference           | Source Requirement / Test                                                                                                                                        | Method / Expected Coverage                                                                                                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC-APT-001               | SRS FR-APT-01 - Double-booking prevented.                                                                                                                        | Test schedule with existing confirmed appointment for the doctor; conflicting booking rejected.                                                                                                                       |
| TC-APT-002               | SRS FR-APT-02 - Appointment calendar.                                                                                                                            | Verify day/week/month views and appointment status rendering (trace matrix assignment).                                                                                                                               |
| TC-APT-003               | SRS FR-APT-03 - Real-time queue updates.                                                                                                                         | Multiple tablets connected; patient checks in; queue updates appear on client.                                                                                                                                        |
| TC-APT-004               | SRS FR-APT-04 - Cancellation with reason.                                                                                                                        | Attempt cancellation without reason; verify rejection; verify reason and notification behaviour (trace matrix assignment).                                                                                            |
| TC-APT-005               | SRS FR-APT-05 - No-show recording.                                                                                                                               | Verify Nurse/Admin can set no-show only after appointment time passes (trace matrix assignment).                                                                                                                      |
| TC-APT-006               | SRS FR-APT-06 - Walk-in queue.                                                                                                                                   | Create walk-in queue entry with no appointment and verify isWalkIn/source distinction (trace matrix assignment).                                                                                                      |
| TC-APT-007               | SRS FR-APT-07 - Schedule configuration.                                                                                                                          | Verify Admin configuration of working hours, slots, closure dates (trace matrix assignment).                                                                                                                          |
| FRS test suite           | FRS §5.2.14: queue numbering/daily reset; valid/invalid status transition; POST appointments; GET daily schedule; POST queue; PATCH status; queue.called -> SMS. | Unit, API, integration; assign additional test IDs for consolidated behaviours without an explicit SRS test stub: reschedule history, queue transitions/cancellation, 24-hour reminder and queue-called notification. |
| SRS-VER-02/03            | API contract tests and all inter-service communication paths.                                                                                                    | Contract tests for every endpoint; integration tests for Patient, Identity, Notification and Clinical service paths.                                                                                                  |
| SRS-VER-04               | Offline and synchronisation tests.                                                                                                                               | Simulate tablet disconnection, read-only queue cache, any approved offline write flow, reconnection and conflict scenarios.                                                                                           |
| SRS-VER-05               | Security testing.                                                                                                                                                | Authentication bypass, RBAC, injection and sensitive-data exposure testing.                                                                                                                                           |
| SRS-VER-06 + NFR-PERF-01 | Performance under simulated concurrent load.                                                                                                                     | Validate standard API queries <=2 seconds at <=20 concurrent users; confirm real-time queue refresh target separately.                                                                                                |
| SRS-VER-07               | User Acceptance Testing in Sprint 8.                                                                                                                             | Trained clinic users execute appointment, check-in, walk-in, queue, cancellation and no-show scenarios with real or anonymised patient data.                                                                          |

### 12.1 Minimum M2 Acceptance Test Scenarios

- Create a future appointment for a registered patient and verify it appears in the correct doctor/date schedule.
- Reject a past-date booking and a confirmed overlapping booking for the same doctor.
- Show a warning for a same-patient/same-date duplicate and verify the approved resolution policy.
- Reschedule an appointment and verify both old and new time values remain traceable.
- Cancel appointment with reason; reject blank reason; verify status, history and notification attempt.
- Check in a scheduled patient; verify exactly one queue entry and valid queue number.
- Create a walk-in entry without an appointment and verify walk-in flag/source.
- Issue concurrent queue entries and verify no duplicate queue numbers within approved scope.
- Verify Waiting -> Called -> In Consultation -> Completed and reject backward/invalid state changes.
- Cancel a queue entry; verify it disappears from active queue but remains in history.
- Mark no-show after appointment time; verify permission and status history.
- Verify the 24-hour reminder, cancellation SMS and queue-called SMS only after their triggers and content are approved.
- Verify read-only queue cache when offline, and confirm no write operation is enabled unless offline queue creation is explicitly approved by the Product Owner.

## 13. Open Decisions for Stakeholder Review

These items are unresolved in the source documents or arise from differences between the two source baselines. They are presented as review questions, not assumed product behaviour.

| Decision ID | Topic                                | Source Difference / Gap                                                                                                                          | Question for Approval                                                                                                                                           | Owner                                       | Priority |
| ----------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------- |
| OD-M2-01    | Appointment duplicate policy         | FRS warns when same patient has an appointment on the same date; SRS rejects a confirmed appointment conflict for the same doctor.               | Should a patient be allowed multiple appointments on the same date across different doctors/departments? Should same-patient/date be a warning or a hard block? | Product Owner / Medical Director            | High     |
| OD-M2-02    | Doctor overlap definition            | SRS says reject conflict with an existing confirmed appointment for the same doctor; overlap/time-slot rule is not defined.                      | Does conflict mean exact same slot, any time overlap, or buffer time between appointments?                                                                      | Medical Director / Appointment Service lead | High     |
| OD-M2-03    | Queue number scope                   | FRS says unique sequential per day and reset daily; SRS queue is per doctor; BR-APT-02 proposes once per day per department.                     | Should queue number sequence be clinic-wide, per department, per doctor, or per department+doctor?                                                              | Product Owner / Nursing Supervisor          | High     |
| OD-M2-04    | One queue entry per patient/day      | FRS BR-APT-02 proposes one queue appearance per patient per day per department.                                                                  | Approve or reject this rule? If approved, can the same patient enter different department queues on the same day?                                               | Product Owner / Nursing Supervisor          | High     |
| OD-M2-05    | Walk-in data model                   | SRS Appointment Entity includes isWalkIn; SRS FR-APT-06 says walk-in creates queue entry; FRS treats walk-in as queue number flow.               | Should a walk-in create an Appointment record with isWalkIn=true, a QueueEntry only, or both?                                                                   | Architect / Product Owner                   | High     |
| OD-M2-06    | Appointment and queue status mapping | SRS appointment statuses and FRS queue statuses are separate but mapping between them is not defined.                                            | Confirm when appointment status becomes CHECKED_IN, IN_PROGRESS, COMPLETED, CANCELLED, NO_SHOW relative to queue lifecycle.                                     | Medical Director / Architect                | High     |
| OD-M2-07    | Cancellation reason format           | SRS requires a reason code; appointment schema stores cancellationReason string(500); FRS requires a reason only.                                | Use a controlled reason-code catalogue, free text, or code plus optional explanation?                                                                           | Product Owner / Nursing Supervisor          | Medium   |
| OD-M2-08    | Offline queue writes                 | FRS UC-APT-02 describes offline queue-number generation and sync; SRS says queue cache is read-only and real-time queue needs connectivity.      | Should offline operation permit new queue entries and provisional queue numbers, or remain read-only?                                                           | Product Owner / Architect                   | Critical |
| OD-M2-09    | SMS trigger scope                    | FRS requires a 24-hour reminder and queue-called SMS; SRS FR-NOT-01 covers booked/modified/cancelled SMS; SRS FR-APT-04 covers cancellation SMS. | Confirm all triggers required in v1: booking confirmation, modification, cancellation, 24-hour reminder, and queue-called notification.                         | Product Owner                               | High     |
| OD-M2-10    | SMS content privacy                  | SRS FR-NOT-01 proposes patient name, date/time, doctor and clinic; SRS-SEC-13 limits SMS to date/time/clinic logistics.                          | Approve the exact SMS fields and whether patient/doctor names are permitted. No clinical details should be included.                                            | Medical Director / Privacy reviewer         | High     |
| OD-M2-11    | SMS provider and delivery policy     | FRS open decision requires SMS provider and queue SMS trigger policy; SRS-CON-08 depends on OD-05 provider selection.                            | Which SMS provider will be used, and what retry/failure policy applies?                                                                                         | Product Owner / IT Admin                    | High     |
| OD-M2-12    | No-show grace period                 | SRS says manual no-show after appointment time passes; no grace period is defined.                                                               | Can a patient be marked no-show immediately after scheduled time, or after a configurable grace period?                                                         | Medical Director / Nursing Supervisor       | Medium   |
| OD-M2-13    | Wait-time estimate                   | SRS requires estimated wait time, but no formula or historical input is specified.                                                               | Should estimate be based on queue position, average consultation duration per doctor, service type, or a manual estimate?                                       | Nursing Supervisor / Product Owner          | Medium   |
| OD-M2-14    | Calendar and queue privacy           | SRS says patient name truncated on shared queue screens; exact truncation/visibility and Cashier appointment view scope are unspecified.         | Which roles can view full names, reasons, appointment details and queue details? What truncation/masking rule applies?                                          | Product Owner / Privacy reviewer            | High     |
| OD-M2-15    | Appointment schedule policy          | SRS FR-APT-07 requires working hours, slot durations and holidays/closures; recurrence, partial days and time zone are unspecified.              | Should schedule configuration support weekday recurrence, lunch breaks, doctor-specific hours, partial-day closures and local time zone?                        | Admin / Medical Director                    | Medium   |
| OD-M2-16    | Real-time refresh SLA                | FRS says auto-refresh without manual reload; SRS says real-time queue, with no numeric latency target.                                           | What maximum refresh/event propagation latency is acceptable on the clinic LAN?                                                                                 | Product Owner / Technical Lead              | Medium   |
| OD-M2-17    | Appointment history and audit        | FRS FR-APT-03 requires old appointment date retained; SRS does not define history fields.                                                        | Should a dedicated AppointmentHistory table be implemented alongside the central append-only audit log?                                                         | Architect / Product Owner                   | Medium   |
| OD-M2-18    | Permission details                   | SRS matrix grants Cashier appointment view; no scope of fields is defined. FRS focuses M2 roles on Nurse, Doctor and Admin.                      | Should Cashier view only date/time/status, or also patient identity and doctor schedule? Confirm if Admin can manage queue state.                               | Product Owner / Finance / Medical Director  | High     |

## 14. Source References

| Source              | Relevant Sections / Pages                               | Use in this Consolidated Module                                                                                                                                     |
| ------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ClinicCare FRS v1.0 | §5.2 Appointment & Queue Management, pages 19-24 of 84. | FRS FR-APT-01..11; use cases UC-APT-01/02; BR-APT-01..05; appointment/queue field requirements; API/event proposals; UI/validation/acceptance/dependencies/testing. |
| ClinicCare SRS v1.0 | §4.2 Module M2, page 13 of 55.                          | SRS FR-APT-01..07; Appointment Service ownership; Sprint 3.                                                                                                         |
| ClinicCare SRS v1.0 | §3.2 and role matrix, pages 9-10.                       | Role permissions for appointments view/manage and Doctor/Nurse workflows.                                                                                           |
| ClinicCare SRS v1.0 | §5.1-5.2, pages 19-20.                                  | Bilingual UI, validation, date format, API Gateway interfaces INT-APT-01..04 and general API envelope/version rules.                                                |
| ClinicCare SRS v1.0 | §6, pages 23-24.                                        | Service interaction matrix and event-driven communication requirements.                                                                                             |
| ClinicCare SRS v1.0 | §7, pages 25-26.                                        | Queue management offline read-only cache, encrypted SQLite, sync and conflict rules.                                                                                |
| ClinicCare SRS v1.0 | §8.3, pages 28-29.                                      | Appointment entity logical data dictionary.                                                                                                                         |
| ClinicCare SRS v1.0 | §9, pages 35-36; §10, pages 37-38.                      | Performance, availability, scalability, localisation, security, privacy and audit constraints.                                                                      |
| ClinicCare SRS v1.0 | §13-14, pages 42-44.                                    | Project assumptions/dependencies/constraints and business rule context.                                                                                             |
| ClinicCare SRS v1.0 | §15-16, pages 45-48.                                    | Verification requirements, TC-APT-001..007 and traceability matrix.                                                                                                 |

### Review Notes

- This is a review draft, not a formally approved implementation baseline.
- The CMP-APT identifiers are the unified Module M2 requirement identifiers. Original source IDs remain visible as traceability references and are not duplicated as separate requirement rows.
- The SRS marks some broader security/interface requirements as PROPOSED; those statuses have not been upgraded by this consolidation.
- The proposed QueueEntry, AppointmentHistory and schedule-configuration logical entities require architecture review before physical schema design.
- No Trello CSV or Excel task tracker is produced in this round. After the module specification is reviewed and decisions are answered, the task plan can be prepared using the approved backlog.