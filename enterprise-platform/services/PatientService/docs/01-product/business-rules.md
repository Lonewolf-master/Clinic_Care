# Business rules

## Patient identity and registration

- `patientId` is a UUID primary key. `clinicId` is the human-readable ID in `CC-YYYY-NNNNNN-C` form; the final digit is validated using Luhn.
- The annual sequence is allocated atomically in PostgreSQL. The maximum sequence is 999,999 per year.
- Registration date and update timestamps are system-managed.
- Names accept Unicode letters, spaces, and hyphens; whitespace is trimmed and collapsed. Apostrophes are currently rejected.
- Cameroon phone inputs may use `+237`, `00237`, or `237`; stored values are canonical nine-digit numbers.
- Primary phone, next-of-kin name/phone, village/neighbourhood, DOB, sex, first name, and last name are required.
- DOB must be a real date no later than today and no earlier than the configured maximum-age cutoff (default 150 years).
- Registration channel is CLINIC_DESK, PATIENT_PORTAL, or OFFLINE_TABLET. Staff/offline registrations require a registering actor; portal registrations do not.

## Duplicate records and lifecycle

- Duplicate detection is advisory. Name/DOB or phone matching can produce candidate records.
- `USE_EXISTING` selects an actual candidate; `PROCEED_AS_NEW` requires explicit distinct-person confirmation. MERGE and LINK are not implemented.
- Phone numbers are not unique on patient records because relatives may share one. Portal account phones are unique.
- Patient records are never physically deleted through the API.
- Only an ADMIN can set an ACTIVE patient to INACTIVE or DECEASED, and must supply a reason. No reactivation route exists.
- Deactivation emits `patient.updated` with `changedFields: ["status"]`.

## Portal and staff access

- Staff API accepts staff-realm Bearer tokens; patient API accepts patient-realm access tokens. The realms use different secrets and audiences.
- Patient passwords must be 8–72 UTF-8 bytes and include at least one letter and one digit.
- Portal refresh tokens live for seven days by default and are stored as hashes; access tokens default to 15 minutes.
- OTPs default to five-minute expiry, five attempts, and a 60-second resend cooldown. Login locks at five failed attempts.
- Only ADMIN/NURSE can register and update records, upload staff photos, or sync offline registrations. Deactivation is ADMIN-only.
- Role-specific projections limit fields visible to roles other than ADMIN, NURSE, and DOCTOR.

## Offline operation

- Batch size is 1–100. Operations are processed by offline creation time, each in its own transaction.
- A provisional patient UUID and idempotency key identify a previously synced operation.
- Conflict/rejection is reported per operation; another operation in the batch can still succeed.
- Rewriting provisional IDs held by other services belongs to the Sync Service, not PatientService.
