# Data model

## Patient

| Field group | Fields | Rules |
|---|---|---|
| Identity | `patientId`, `clinicId`, `firstName`, `lastName`, `name_normalized` | UUID and ClinicCare ID are generated; clinic ID is unique. |
| Demographic | `dateOfBirth`, `sex`, `bloodGroup`, `preferredLanguage` | DOB and sex required; blood group defaults UNKNOWN; language defaults `en`. |
| Contact | `phoneNumber`, `alternatePhone`, `address`, `email` | Primary phone required; phone values normalized; other fields optional. |
| Family/emergency | `nextOfKinName`, `nextOfKinPhone`, `emergencyContactName`, `emergencyContactPhone` | Next of kin required; emergency contact is a separate optional group. |
| Identity/coverage | `nationalIdNumber`, `insuranceNumber` | Optional external identifiers. |
| Lifecycle | `status`, `deactivationReason` | ACTIVE, INACTIVE, or DECEASED; non-active records require a reason. |
| Provenance | `registrationChannel`, `registeredBy`, `registeredAt`, `updatedAt`, `clinicIdAssignedAt`, `provisionalPatientId` | Channel is clinic desk, portal, or offline tablet; portal registration may have no staff actor. |
| Photo | `photoUrl` | URL/path reference; photo bytes belong to the photo-storage adapter. |

## Related entities

- `patient_audit_history`: append-only before/after changes for staff update, self-update, and deactivation.
- `access_audit_log`: append-only access/action outcome, actor, role, source IP, resource, and correlation ID.
- `clinic_id_counters`: per-year monotonically increasing sequence.
- `outbox_events`: event payload and PENDING/PUBLISHED/DEAD/UNROUTED delivery state.
- `offline_registrations`: idempotency/provisional-ID mapping and saved operation result.
- `patient_portal_accounts`: one account per patient and unique ClinicCare ID/phone, password hash, verification/lock state.
- `patient_refresh_tokens`: hashed refresh tokens with expiry/revocation state.
- `patient_otp_codes`: HMAC-protected OTP challenges with purpose, expiry, attempts, and consumption state.

## Relationships

```text
patient_svc.patients 1 --- 0..1 patient_auth_svc.patient_portal_accounts
patient_svc.patients 1 --- many patient_svc.patient_audit_history
patient_auth_svc.patient_portal_accounts 1 --- many refresh tokens
patient_auth_svc.patient_portal_accounts 1 --- many OTP challenges
```

Portal account rows use `patient_id` but are in a separate schema and do not declare a cross-schema foreign key to `patient_svc.patients`. Downstream clinical services reference patient IDs without owning this aggregate.
