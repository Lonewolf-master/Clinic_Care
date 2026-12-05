# Constraints — Clinical/EMR Service (M3)

> Source: SRS §5 (Constraints & Assumptions), §6 (NFR), §7 (Interface Requirements), SRS-CON-xx, SRS-INT-xx, SRS-VER-xx

---

## Deployment Constraints

| ID | Constraint |
|---|---|
| SRS-CON-01 | The system SHALL be deployed on-premises only; no cloud or SaaS deployment is in scope. |
| SRS-CON-02 | A dedicated server machine will be procured and made available. |
| SRS-CON-03 | Android tablets will run Android 10 or higher. |
| SRS-CON-05 | Clinical staff will be available for user acceptance testing. |

---

## Performance Constraints (NFR)

| ID | Requirement |
|---|---|
| NFR-PERF-01 | All API responses SHALL complete within 2 seconds under a load of 20 concurrent users. |

---

## Interface Requirements (applicable to M3)

| ID | Requirement |
|---|---|
| SRS-INT-01 | The Android tablet application SHALL present clinical workflows in a form-based, touch-friendly UI. |
| SRS-INT-05 | All clinical data entry forms SHALL warn the user before submission. |
| SRS-INT-06 | The UI SHALL be operable with touch input on 10″+ Android tablets. |
| SRS-INT-09 | Dates SHALL be displayed in DD/MM/YYYY format. |
| SRS-INT-10 | The system SHALL time out an idle session. |
| SRS-INT-11 | All API responses SHALL include a standard envelope (`{success, data, error, meta}`). |
| SRS-INT-12 | All service-to-service calls internal to the system SHALL use JWT bearer tokens. |
| SRS-INT-13 | API versioning SHALL be maintained via a URL prefix (e.g., `/api/v1/`). |
| SRS-INT-21 | Synchronous REST over HTTPS SHALL be used for client-to-service calls. |
| SRS-INT-22 | Asynchronous event-driven messaging SHALL be used for service-to-service notifications (prescription created, lab request created). |
| SRS-INT-23 | Services SHALL NOT access the data stores of other services directly; interaction is via API or events only. |
| SRS-INT-24 | Each inter-service call SHALL include a correlation ID for distributed tracing. |
| SRS-INT-25 | Each domain event SHALL have a unique event type identifier and a versioned schema (e.g., `prescription.created.v1`). |
| SRS-INT-26 | Event payloads SHALL contain only the data the consuming service requires. |
| SRS-INT-27 | The event bus SHALL provide at-least-once delivery. |
| SRS-INT-28 | Every event consumer SHALL be idempotent (safe to process the same event more than once). |
| SRS-INT-29 | Events that fail processing after a configurable retry count SHALL be moved to a dead-letter queue. |

---

## Offline Constraints (applicable to M3)

| ID | Requirement |
|---|---|
| SRS-INT-30 | The Android application SHALL maintain a local database for offline operation. |
| SRS-INT-31 | The local database SHALL cache a configurable number of recent patient/encounter records. |
| SRS-INT-32 | The following data SHALL NOT be stored offline: (see security-privacy.md for full list). |
| SRS-INT-33 | The local database encryption key SHALL be derived from the user's login credential and stored in Android Keystore. |
| SRS-INT-34 | The sync client SHALL maintain an outbound queue of offline operations. |
| SRS-INT-35 | Each offline operation record SHALL include: operation type, payload, timestamp, local ID, retry count. |
| SRS-INT-36 | On reconnection, the sync client SHALL POST the queued operations to the server sync endpoint. |
| SRS-INT-37 | The server SHALL process each operation in timestamp order and apply conflict resolution. |

**Offline-capable operations in M3:**
- SOAP note entry
- Vital signs recording
- Prescription creation
- Lab test request creation

**Conflict resolution (clinical fields):** Non-clinical fields auto-merge; clinical fields (SOAP, diagnoses) require manual resolution by the authoring Doctor.

---

## Verification Requirements

| ID | Requirement |
|---|---|
| SRS-VER-01 | Unit test line coverage SHALL be ≥ 80% for the Clinical/EMR Service. |

---

## Security Constraints (summary — see security-privacy.md for details)

- All PHI fields (SOAP notes) SHALL be encrypted at rest using AES-256.
- Local Android database SHALL use SQLCipher encryption.
- RBAC enforced: Doctor (write), Nurse (read-only), Admin (unlock only).
- Transport: HTTPS only; internal service calls over mTLS or JWT-authenticated REST.
