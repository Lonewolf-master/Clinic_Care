# Workflows

## Staff registration

1. Staff submits JSON or an HTML form as an ADMIN or NURSE.
2. Middleware verifies staff credentials; page routes additionally validate request origin.
3. The service validates fields and searches for potential duplicate patients.
4. If candidates exist, the caller must select an existing record, explicitly confirm a distinct new person, or receive a conflict. A selected existing record is checked against the submitted fields again; if it is no longer a candidate, the request returns `ERR_STALE_DUPLICATE_SELECTION` without creating a patient. Merge/link is unavailable.
5. In a transaction, PatientService allocates the yearly ClinicCare ID, inserts the patient, writes a `patient.registered` outbox event, and records the applicable access audit.
6. The controller returns a role-filtered patient projection or redirects the browser to the patient detail page.

## Patient update and deactivation

- Staff updates accept only permitted demographic/contact fields. A transaction writes the changed patient values, before/after history, and `patient.updated` event. A separate access audit records the operation.
- Portal self-updates are limited to portal profile fields. Changing the primary phone requires the current password and marks the account unverified; portal phone verification must then be completed.
- ADMIN deactivation changes ACTIVE to INACTIVE or DECEASED with a required reason. The record remains in the database and an audit-history row and update event are written.

## Offline registration synchronization

The staff client posts 1–100 operations. The service orders operations by `createdAt`, checks idempotency key and provisional ID, then processes each new operation in a separate transaction. The response has a result per provisional ID: ACCEPTED, CONFLICT, or REJECTED. Previously processed operations replay their prior result. Cross-service provisional-ID rewrites are not performed here.

## Portal account lifecycle

1. Public registration validates the patient fields and password, rejects likely duplicates or existing portal phone accounts with a generic clinic-desk message, and creates a portal-channel patient/account transactionally.
2. The service issues a phone-verification OTP through the notification adapter. Login is blocked until verified.
3. Login accepts ClinicCare ID or phone, checks the password and lock state, then returns an access token and refresh token.
4. Password reset uses an OTP and a short-lived reset-scoped token. Completing reset clears failed-login/lock state and revokes all refresh tokens.
5. Refresh rotates a one-time refresh token. Logout revokes a matching token belonging to the authenticated patient.

## History and photos

History requests enforce role/category access, fetch permitted categories from the HistoryProvider, merge/sort the returned items, and report unavailable categories. The current provider is a stub.

Staff and authenticated patients can upload or retrieve JPEG photos. Files are stored via the configured photo adapter; the default production composition uses disk storage.
