# Requirements

This register summarizes the consolidated Patient Management requirements and their current implementation status. The consolidated identifiers (`CMP-PAT-*`) are used because source FRS/SRS documents reuse some legacy requirement IDs with different meanings. See `../src/docs/ClinicCare_Patient_Management_Module_Consolidated_v1_2.md` for source traceability.

| ID | Requirement | Current implementation |
|---|---|---|
| CMP-PAT-001 | Authenticated staff can register patients with mandatory demographic/contact fields. | Implemented for ADMIN/NURSE; a separate public patient-portal registration flow also exists. |
| CMP-PAT-002 | Assign a unique, permanent patient identifier. | UUID plus a unique, human-readable `CC-YYYY-NNNNNN-C` ClinicCare ID; format approval remains open. |
| CMP-PAT-003 | Validate mandatory name, DOB, sex, and generated registration date. | Implemented; DOB maximum age defaults to 150 years and is configurable. |
| CMP-PAT-004 | Validate primary phone; keep address, emergency contact, and next-of-kin data distinct. | Implemented; primary phone and next-of-kin fields are required. |
| CMP-PAT-005/006 | Search by ClinicCare ID, permitted UUID, name, phone, and DOB; return paginated matches. | Implemented, with role-limited UUID search and a configurable page-size maximum. |
| CMP-PAT-007/008/018 | Detect possible duplicate registrations and record an explicit override decision. | Implemented as advisory duplicate detection; merge/link are not implemented. |
| CMP-PAT-009 | Update permitted non-clinical fields and retain before/after audit history. | Implemented for staff and portal self-service; DOB and sex are not editable. |
| CMP-PAT-010/019 | Display patient identity and visit/history information according to role. | Patient detail exists; history categories without a configured downstream provider are explicitly reported in `unavailableCategories`. |
| CMP-PAT-011 | Prevent physical deletion of patient records. | Implemented: DELETE always returns `ERR_DELETION_NOT_ALLOWED`. |
| CMP-PAT-012 | Support offline registration synchronization. | Server-side batch endpoint supports up to 100 operations, idempotency, and per-item outcomes; client storage is out of scope. |
| CMP-PAT-013/014 | Generate IDs and persist validated patient demographics. | Implemented in domain/service and database layers. |
| CMP-PAT-015 | Upload and retrieve patient photographs with type/size checks. | JPEG only, up to 2 MiB; persisted through a disk-storage adapter by default. |
| CMP-PAT-016 | Search 50,000 records within the specified performance target. | Synthetic seed/performance test exists; the target has not been demonstrated against production infrastructure. |
| CMP-PAT-017 | Generate a patient card/barcode. | Returns card data and CODE_128 value only; image rendering, scanning, and printing are not implemented. |
| CMP-PAT-020 | Deactivate records without deleting data and require a reason. | ADMIN-only transition to INACTIVE or DECEASED, with audit history. Reactivation is not implemented. |

## Portal requirements implemented

Portal additions include account registration, password login, OTP phone verification and password reset, access/refresh tokens, logout, self-profile editing, and self-photo management. See [API](../03-interfaces/api.md) and [workflows](../02-domain-design/workflows.md).
