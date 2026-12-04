# Module 8: Notifications & Alerts

**System:** ClinicCare — Patient Management System

**Client:** Santé Plus Polyclinic, Bamenda, Cameroon

**Responsible Microservice:** Notification & Alert Service (`notification-service`)

**Target Delivery:** Sprint 7

**Baseline Sources:** ClinicCare FRS v1.0 (§5.8) & ClinicCare SRS v1.0 (§4.8, §5.2, §6.2, §7.1, §8.6, §14, §15, §16, §17)

## 1. Module Overview & Objectives

### 1.1 Module Overview

The Notifications & Alerts module serves as the centralized real-time communication and clinical/operational alerting backbone of ClinicCare at Santé Plus Polyclinic. Implemented as an event-driven microservice (`notification-service`), it consumes domain events across Patient, Appointment, Clinical/EMR, Laboratory, Pharmacy, and Billing services to deliver timely in-app alerts to clinic staff (such as validated lab results and critical pharmacy low-stock/expiry warnings) as well as automated bilingual (`EN` / `FR`) SMS reminders and alerts to patients (appointment reminders, prescription readiness, and lab result availability) via local Cameroon SMS gateways when internet connectivity is available.

### 1.2 Objectives

* **Sub-30-Second Clinical In-App Alerting:** Deliver real-time WebSocket / Server-Sent Events (SSE) notifications to clinicians within $\le 30$ seconds of critical clinical events (e.g., validated laboratory results).
* **Proactive Inventory & Operational Escalation:** Surface low-stock and near-expiry alerts from Pharmacy Service (`inventory.alert.triggered`) to designated Pharmacy and Admin personnel with acknowledgment tracking.
* **Automated Bilingual Patient SMS Reminders:** Dispatch scheduled appointment reminders (e.g., 24 hours prior) and operational SMS alerts in the patient's preferred language (`EN` or `FR`) while strictly omitting sensitive clinical diagnoses/PHI.
* **Resilient Store-and-Forward Delivery & Retry:** Persist all outbound notifications in a durable queue with exponential backoff retries when external SMS gateway connectivity is temporarily unavailable on the Bamenda WAN link.
* **Complete Notification Preferences & Audit Trail:** Allow staff and patients to manage opt-in preferences and maintain an immutable delivery status log (`QUEUED`, `SENT`, `DELIVERED`, `FAILED`, `READ`).

## 2. Actors, Consumers & Preconditions

### 2.1 Actors & Service Producers

* **Primary Internal Actors:** **Doctor, Nurse, Pharmacist, Lab Technician, Receptionist, Admin** — Receive role-targeted real-time in-app notifications, view notification inbox/bell badge, mark notifications read/acknowledged, and configure personal alert preferences.
* **External Recipient:** **Patient** — Receives bilingual (`EN` / `FR`) SMS notifications (appointment confirmations/reminders, lab report ready notices) on their registered Cameroon mobile number (`+237 6XX XXX XXX`) if opted in.
* **Upstream Event Producers:**
  * **Appointment & Queue Service (`appointment-service`):** Publishes `appointment.scheduled` and triggers scheduled 24-hour reminder jobs.
  * **Laboratory Service (`laboratory-service`):** Publishes `lab.results.validated` events triggering real-time Doctor in-app notifications ($\le 30\text{s}$) and optional patient SMS ready notices.
  * **Pharmacy Service (`pharmacy-service`):** Publishes `inventory.alert.triggered` events for low-stock and near-expiry warnings.
  * **System / Sync Monitor (`sync-service`):** Emits system health / sync conflict alerts to `Admin` users when offline nodes encounter conflict states.

### 2.2 Preconditions

| Operation | Required Precondition | Authorized Role(s) |
| :--- | :--- | :--- |
| **Dispatch In-App Staff Notification** | Valid upstream domain event received; target `userId` or role group exists in Identity Service. | System (`Notification Service`) |
| **Dispatch Outbound Patient SMS** | Patient has valid `+237` mobile number, `smsOptIn = true`, and active WAN internet access to SMS gateway. | System (`Notification Service`) |
| **View & Acknowledge In-App Alerts** | User is authenticated with a valid JWT. | All Authenticated Staff Roles |
| **Manage SMS Templates & Gateway Config** | User is authenticated with `Admin` role. | `Admin` |

## 3. Functional Requirements (Consolidated FRS & SRS)

> **Preservation & Traceability Note:** Both original FRS identifiers (`FR-NOT-01` through `FR-NOT-09`) and formalized SRS identifiers (`FR-NOT-01` through `FR-NOT-06`, `SRS-SEC-06`) are preserved below to maintain 100% requirements traceability.

### 3.1 FRS Baseline Requirements (`FR-NOT-01` to `FR-NOT-09`)

| Req. ID | Requirement Description | Actor | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| **FR-NOT-01** (FRS) | Provide a persistent in-app notification center (bell icon with unread count badge) across all desktop and tablet screens. | All Staff | Must Have | Unread counter updates in real time without manual page refresh. |
| **FR-NOT-02** (FRS) | Deliver real-time in-app notifications to the requesting Doctor within 30 seconds when laboratory results are validated. | System, Doctor | Must Have | Doctor receives clickable alert linking directly to the patient's validated lab report within $\le 30\text{s}$. |
| **FR-NOT-03** (FRS) | Deliver real-time in-app alerts to Pharmacist and Admin roles when pharmacy stock falls below reorder level or approaches expiry. | System, Pharmacist, Admin | Must Have | Alert surfaces on Pharmacy/Admin notification inbox upon `inventory.alert.triggered` event. |
| **FR-NOT-04** (FRS) | Send automated SMS appointment reminders to opted-in patients 24 hours prior to scheduled appointments in their preferred language (`EN` or `FR`). | System, Patient | Should Have | SMS queued and dispatched via configured SMS gateway; message respects patient `preferredLanguage`. |
| **FR-NOT-05** (FRS) | Send optional SMS confirmation upon appointment booking or cancellation when patient `smsOptIn` is enabled. | System, Patient | Could Have | SMS dispatched within 2 minutes of appointment creation/cancellation when WAN is online. |
| **FR-NOT-06** (FRS) | Strictly exclude Protected Health Information (PHI), diagnoses, HIV/sensitive test names, and medication names from all SMS payloads. | System | Must Have | SMS templates contain only clinic name, date/time, department, and generic action prompt. |
| **FR-NOT-07** (FRS) | Queue outbound SMS messages locally and retry automatically with exponential backoff when internet connectivity is temporarily unavailable. | System | Must Have | Zero SMS messages lost during transient WAN outages; delivered upon internet restoration. |
| **FR-NOT-08** (FRS) | Allow staff users to mark individual or all in-app notifications as read/acknowledged. | All Staff | Must Have | Read timestamp recorded; unread badge decrements immediately. |
| **FR-NOT-09** (FRS) | Allow Admin users to configure bilingual (`EN` / `FR`) SMS message templates, reminder lead times, and SMS gateway credentials. | Admin | Should Have | Template changes take effect immediately without service redeployment. |

### 3.2 SRS Formalized & Expanded Specifications (`FR-NOT-01` to `FR-NOT-06`)

| SRS ID | Capability | Owning Service | Detailed SRS Specification & Constraints |
| :--- | :--- | :--- | :--- |
| **FR-NOT-01** (SRS) | Event-Driven Notification Routing | Notification Svc | Subscribes idempotently to domain events (`lab.results.validated.v1`, `inventory.alert.triggered.v1`, `appointment.scheduled.v1`, `sync.conflict.detected.v1`) and routes payloads to in-app WebSocket/SSE channels or SMS queues. |
| **FR-NOT-02** (SRS) | Sub-30s Clinical Lab Validation Alert | Notification Svc | Pushes high-priority in-app notification to the ordering `doctorId` within $\le 30$ seconds of `lab.results.validated.v1`, including deep-link navigation to the encounter lab tab. |
| **FR-NOT-03** (SRS) | Inventory & System Operational Alerts | Notification Svc | Routes low-stock, near-expiry, and offline sync conflict alerts to target roles (`Pharmacist`, `Admin`) with priority tags (`INFO`, `WARNING`, `CRITICAL`). |
| **FR-NOT-04** (SRS) | Bilingual SMS Gateway Integration | Notification Svc | Integrates with local Cameroon SMS aggregator API (supporting MTN/Orange/Camtel numbers `+237`) using parameterized `EN`/`FR` templates and patient opt-in verification. |
| **FR-NOT-05** (SRS) | Durable Outbox & Retry Engine | Notification Svc | Persists every notification in a durable `NotificationMessage` table with retry state (`PENDING`, `SENT`, `DELIVERED`, `FAILED_PERMANENT`) and configurable retry schedule (max 5 attempts over 6 hours). |
| **FR-NOT-06** (SRS) | PHI-Free External Messaging Policy | Notification Svc | Enforces template variable allow-listing (`{clinicName}`, `{appointmentDate}`, `{appointmentTime}`, `{department}`) so clinical diagnoses, test types, and drugs can never leak over unencrypted SMS. |

## 4. Primary Use Case: `UC-NOT-01` — Real-Time Lab Validation & Patient SMS Dispatch

| Attribute | Specification Detail |
| :--- | :--- |
| **Use Case ID & Name** | `UC-NOT-01`: Real-Time Clinical Alert & Bilingual SMS Dispatch |
| **Primary Actor** | Notification Service (System) |
| **Secondary Actors** | Doctor, Patient, Laboratory Service, Appointment Service, External SMS Gateway |
| **Description** | The Notification Service receives a domain event (e.g., `lab.results.validated.v1`), pushes an immediate in-app alert to the requesting physician within 30 seconds, and queues a PHI-free bilingual SMS reminder/notice if applicable. |
| **Preconditions** | Upstream domain event published to message broker; recipient user/patient metadata resolved. |
| **Trigger** | Publication of `lab.results.validated.v1` or scheduled daily 24-hour appointment reminder cron job. |
| **Main Success Flow** | 1. Notification Service consumes `lab.results.validated.v1` with idempotency key `eventId`.<br>2. Service creates a `NotificationRecord` (`channel = IN_APP`, `priority = HIGH`) targeting `requestedBy` (`doctorId`).<br>3. Service pushes event over active WebSocket/SSE connection to the Doctor's tablet/desktop within $\le 30\text{s}$.<br>4. Doctor's UI updates unread badge and displays toast alert; clicking opens the validated lab report and marks notification `READ`.<br>5. For scheduled appointment reminders, service queries appointments 24h ahead where `smsOptIn = true`, renders `EN` or `FR` template without PHI, and dispatches via Cameroon SMS gateway. |
| **Alternative Flows** | **Alt-A (Doctor Offline / Logged Out):** In-app notification persists in database as `UNREAD` and displays immediately upon Doctor's next login.<br>**Alt-B (Patient Opted Out of SMS):** `smsOptIn = false`; system skips SMS dispatch and logs `SKIPPED_OPT_OUT`. |
| **Exception Flows** | **Exc-1 (WAN Internet Down / SMS Gateway Timeout):** SMS record remains in `QUEUED` state; background worker retries automatically with exponential backoff once internet connectivity is restored.<br>**Exc-2 (Invalid Phone Number Format):** Gateway rejects number; status marked `FAILED_PERMANENT` and surfaced in Admin SMS log. |
| **Postconditions** | Doctor notified in real time ($\le 30\text{s}$). All notification attempts and delivery states are persisted for audit. |

## 5. Notification Business Rules

| Rule ID | Rule Name | Rule Definition | Status |
| :--- | :--- | :--- | :--- |
| **BR-NOT-01** | Sub-30s Clinical Latency | In-app notifications for validated laboratory results must be delivered to connected physician clients within $\le 30$ seconds of validation. | Confirmed |
| **BR-NOT-02 / SRS-SEC-06** | Zero-PHI SMS Rule | Outbound SMS messages SHALL NEVER contain diagnoses, ICD-10 descriptions, specific laboratory test names, or prescribed drug names. | Confirmed |
| **BR-NOT-03** | Explicit Patient Opt-In | Automated patient SMS notifications require `smsOptIn = true` on the Patient record and must respect the patient's `preferredLanguage` (`EN` or `FR`). | Confirmed |
| **BR-NOT-04** | Idempotent Event Consumption | Duplicate domain events sharing the same `eventId` must not generate duplicate alerts or duplicate SMS charges. | Confirmed |
| **BR-NOT-05** | SMS Provider Selection | Selection of local Cameroon SMS gateway provider (e.g., Orange SMS API, MTN / Camtel aggregator, or Twilio) and sender ID registration (`SANTEPLUS`). | Open Decision (OD-12) |

## 6. Logical Data Dictionary (Notification Service Owned Entities)

| Field Name | Entity | Type | Mand. | Sens. | Validation & Business Constraints |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `notificationId` | `Notification` | UUID | Yes | No | System-generated UUID v4; primary key. |
| `sourceEventId` | `Notification` | UUID | Yes | No | Unique upstream domain event ID for idempotency enforcement. |
| `channel` | `Notification` | Enum | Yes | No | Allowed: `IN_APP`, `SMS`. |
| `recipientType` | `Notification` | Enum | Yes | No | Allowed: `STAFF_USER`, `STAFF_ROLE`, `PATIENT`. |
| `recipientId` | `Notification` | UUID/Str | Yes | No | Target `userId`, `roleName`, or `patientId`. |
| `recipientPhone` | `Notification` | String | No | Yes | E.164 Cameroon format (`+2376XXXXXXXX`); required when `channel = SMS`. |
| `language` | `Notification` | Enum | Yes | No | Default: `FR`. Allowed: `EN`, `FR`. |
| `priority` | `Notification` | Enum | Yes | No | Default: `NORMAL`. Allowed: `LOW`, `NORMAL`, `HIGH`, `CRITICAL`. |
| `title / body` | `Notification` | String | Yes | No | Rendered localized message (max 160 chars for single-segment SMS; PHI-free). |
| `deepLinkUrl` | `Notification` | String | No | No | In-app route path (e.g., `/encounters/{id}/labs/{labId}`). |
| `status` | `Notification` | Enum | Yes | No | `QUEUED`, `SENT`, `DELIVERED`, `UNREAD`, `READ`, `FAILED_PERMANENT`, `SKIPPED_OPT_OUT`. |
| `retryCount` | `Notification` | Integer | Yes | No | Default: `0`; max retries: `5`. |
| `createdAt / readAt` | `Notification` | DateTime | Yes/No | No | ISO 8601 UTC timestamps for creation and staff read acknowledgment. |
| `templateCode` | `SmsTemplate` | String | Yes | No | e.g., `APPT_REMINDER_24H`, `APPT_CONFIRMED`, `LAB_READY_GENERIC`. |
| `bodyEn / bodyFr` | `SmsTemplate` | String | Yes | No | Bilingual SMS templates restricted to approved non-PHI placeholders. |

## 7. REST API & Domain Event Contracts

| Method | Endpoint Path `[PROPOSED]` | Caller / Consumer | Purpose & Behavior |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/notifications?unreadOnly=true` | All Staff | Retrieve paginated in-app notifications and unread count for authenticated user. |
| `PATCH` | `/api/v1/notifications/{id}/read` | All Staff | Mark a specific in-app notification as `READ` with UTC timestamp. |
| `POST` | `/api/v1/notifications/read-all` | All Staff | Mark all unread in-app notifications for the current user as `READ`. |
| `GET / PUT` | `/api/v1/notifications/templates` | `Admin` | View and update bilingual (`EN`/`FR`) SMS templates and gateway settings. |
| `GET` | `/api/v1/notifications/sms-logs` | `Admin` | Inspect outbound SMS delivery status, retry counts, and gateway error codes. |

### Asynchronous Domain Events Consumed

| Event Type & Direction | Counterparty Service | Behavioral Contract |
| :--- | :--- | :--- |
| `lab.results.validated.v1` *(Consumed)* | Laboratory Service $\rightarrow$ Notification Service | Dispatches immediate `HIGH` priority in-app notification to ordering Doctor ($\le 30\text{s}$). |
| `inventory.alert.triggered.v1` *(Consumed)* | Pharmacy Service $\rightarrow$ Notification Service | Dispatches `WARNING`/`CRITICAL` in-app alert to `Pharmacist` and `Admin` roles. |
| `appointment.scheduled.v1` *(Consumed)* | Appointment Service $\rightarrow$ Notification Service | Schedules 24-hour prior bilingual SMS reminder if `smsOptIn = true`. |
| `sync.conflict.detected.v1` *(Consumed)* | Sync Service $\rightarrow$ Notification Service | Alerts `Admin` users when an offline tablet encounters a synchronization conflict. |

## 8. User Interface, Error Handling & Verification

### 8.1 User Interface Requirements

* **Global Notification Bell & Drawer:** Persistent top-bar bell icon displaying live unread badge count; clicking opens a slide-over drawer grouped by priority (`Urgent Clinical`, `Inventory & Ops`, `General`) with one-click deep linking and "Mark All Read".
* **Toast Banner for High-Priority Clinical Alerts:** Non-blocking toast popup displayed for 8 seconds when a lab result is validated while the Doctor is active.
* **Admin SMS Template & Log Console:** Bilingual (`EN` / `FR`) template editor with live character counter ($\le 160$ chars) and filterable SMS delivery audit log.

### 8.2 Validation & Error Handling Matrix

| Error / Exception Scenario | HTTP / System Status | System Response & Recovery |
| :--- | :--- | :--- |
| SMS gateway unreachable (WAN offline) | `QUEUED` (Retry) | Persist SMS in durable queue; retry with exponential backoff upon WAN recovery. |
| Template saved with disallowed PHI variable | `422 ERR_VALIDATION` | Reject save; display warning citing Zero-PHI SMS policy (`BR-NOT-02`). |
| Invalid Cameroon phone format on SMS send | `FAILED_PERMANENT` | Log gateway rejection without infinite retry; flag in Admin SMS log. |
| User attempts to mark another user's alert read | `403 ERR_FORBIDDEN` | Reject request at Notification Service authorization check. |

### 8.3 Dependencies & Open Decisions

> **CRITICAL DEPENDENCIES & OPEN DECISIONS FOR MODULE 8**
> * **Upstream Dependencies:** Identity Service (user/role routing), Patient Service (`preferredLanguage`, `smsOptIn`, `+237` phone), Laboratory Service (`lab.results.validated`), Pharmacy Service (`inventory.alert.triggered`), Appointment Service (`appointment.scheduled`).
> * **OD-12 (Medium):** Confirm local Cameroon SMS gateway provider (MTN/Orange/Camtel aggregator vs. international gateway), sender ID registration (`SANTEPLUS`), and monthly SMS quota budget.

### 8.4 Verification & Acceptance Test Coverage

| Test Case ID | Target Requirement(s) | Verification Method & Expected Outcome |
| :--- | :--- | :--- |
| **TC-NOT-001** | `FR-NOT-01`, `FR-NOT-02` | **Integration Test (T):** Validate lab result in Lab Service; verify Doctor receives in-app notification within $\le 30\text{s}$ and deep link navigates to report. |
| **TC-NOT-002** | `FR-NOT-03` | **Integration Test (T):** Trigger low-stock alert in Pharmacy Service; verify `Pharmacist` and `Admin` receive in-app alert. |
| **TC-NOT-003** | `FR-NOT-04`, `FR-NOT-06` | **Test & Inspection (T + I):** Trigger 24h appointment SMS for `FR` and `EN` patients; verify localized text and confirm zero PHI in SMS body. |
| **TC-NOT-004** | `FR-NOT-07` | **Resilience Test (T):** Disconnect WAN internet, trigger SMS reminder, restore WAN; verify queued SMS is automatically delivered without loss. |
| **TC-NOT-005** | `FR-NOT-08`, `FR-NOT-09` | **Test (T):** Update SMS template as Admin; mark notifications read as Doctor; verify unread counter updates immediately. |