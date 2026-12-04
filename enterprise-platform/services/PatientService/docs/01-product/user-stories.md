# User stories

These stories describe supported user goals; they are not a promise that unresolved integrations or proposed behavior are already available.

| Actor | Story | Outcome |
|---|---|---|
| Nurse or Admin | As staff, I want to register a patient with validated identity and contact information. | A patient record and identifiers are created, or matching candidates are presented for an explicit decision. |
| Nurse or Admin | As staff, I want to find a patient using an ID, name, phone, or DOB. | I can review a paginated, role-appropriate result set. |
| Staff with update permission | As staff, I want to correct a patient's permitted demographic/contact details. | Changes are saved and before/after values retained in audit history. |
| Admin | As an administrator, I want to deactivate an obsolete or deceased record with a reason. | The record remains stored and its lifecycle state is auditable. |
| Doctor or Nurse | As a care provider, I want to see permitted patient history. | Available downstream categories are combined, with unavailable categories reported. |
| Nurse or Admin | As staff, I want to synchronize offline-collected registrations. | Each operation is accepted, replayed, rejected, or returned as a duplicate conflict. |
| Patient | As a patient, I want to create and verify a portal account. | After phone verification, I can sign in using ClinicCare ID or phone and password. |
| Patient | As a patient, I want to recover access and update my own profile. | I can use a time-limited reset flow and change supported profile fields. |
| Patient | As a patient, I want to upload a profile photo. | A valid JPEG within the size limit can be retrieved from my authenticated profile. |

Patient portal login is unavailable until phone verification succeeds. Account phone numbers are unique, so two accounts cannot share the same phone number.
