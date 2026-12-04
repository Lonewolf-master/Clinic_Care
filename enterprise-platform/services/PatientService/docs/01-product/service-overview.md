# Service overview

## Purpose

PatientService is the system of record for patient demographic and contact details, ClinicCare patient identifiers, patient-portal credentials, profile photos, and patient-related audit history. It provides staff registry functions and a patient self-service portal.

It does not own appointments, encounters, laboratory results, prescriptions, or payments. Those records remain in their respective services; PatientService requests a patient-scoped history through a provider port instead of persisting those records.

## Actors

| Actor | Capabilities |
|---|---|
| ADMIN | Full staff registry access, patient updates, deactivation, photo management, history, and offline sync |
| NURSE | Full staff registry access, patient updates, photo management, history, and offline sync |
| DOCTOR | Search and view limited/full registry projections, view history, download photos, and search by UUID |
| CASHIER | Search and view limited registry projections; payment history only |
| LABORATORY, PHARMACY | Search and view limited registry projections |
| Patient | Register for and authenticate to the portal, view/update permitted own profile fields, manage own photo |
| Public visitor | Submit portal registration, login, and OTP-related requests |

Authorization is enforced by the role policy in `src/config/role-policy.js`; capabilities may differ between HTML pages and JSON APIs.

## Capabilities

- Staff registration, search, detail, update, soft deactivation, barcode data, photo upload/download, and history lookup.
- Offline registration batch synchronization with per-operation results and idempotency keys.
- Patient portal registration, password login, phone verification, password reset, refresh-token rotation, logout, and self-service profile/photo management.
- English and French UI/API error translations.

## Boundaries and limitations

- Physical patient deletion is refused.
- The barcode endpoint returns CODE_128 data; it does not render or print a card.
- There is no offline tablet UI or browser-side queue in this service.
- History, SMS delivery, and production event-broker delivery are not connected to external providers.
- See [constraints](./constraints.md) and [open decisions](../06-decisions/open-decisions.md).
