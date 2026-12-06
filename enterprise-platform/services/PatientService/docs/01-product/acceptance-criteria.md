# Acceptance criteria

Criteria below reflect behavior present in the service. They do not claim that external-provider SLAs or production performance targets have been met.

| Area | Acceptance criteria |
|---|---|
| Registration | Required values are validated; unknown and read-only input fields are rejected; phone numbers are normalized; generated IDs are unique. |
| Duplicate handling | Potential matches return candidate details with a conflict response. A `USE_EXISTING` selection is rechecked against the submitted registration fields; if it is no longer a match, the service returns `ERR_STALE_DUPLICATE_SELECTION` and creates neither a patient nor a registration event. Proceeding as new requires an explicit `PROCEED_AS_NEW` decision and `confirmedDistinctPerson: true`; merge/link returns not implemented. |
| Search | At least one criterion is required. Names require at least three characters. Paging is bounded by `SEARCH_MAX_PAGE_SIZE`; UUID search is restricted to ADMIN/NURSE/DOCTOR. |
| Update | At least one permitted field is required. DOB, sex, status, IDs, and system-managed fields cannot be changed through the general update operation. Changed values are retained in patient audit history. |
| Deactivation | ADMIN only; status must be INACTIVE or DECEASED and a reason is required. Repeated deactivation is rejected. |
| Delete | A DELETE request never removes a patient and returns a conflict error. |
| Photos | Only JPEG content is accepted; payload must be at most 2 MiB and begin with JPEG signature bytes. Access requires the corresponding staff or patient authentication. |
| Offline sync | A batch contains 1–100 operations. Results are reported per operation, and repeat idempotency keys replay a saved result. |
| Portal | A registered account must verify its phone before login. Five failed password attempts lock an account; reset clears the lock and revokes refresh tokens. |
| Errors and API responses | JSON APIs use the standard success/error envelope and include a request identifier. Invalid inputs return field-level errors where available. |
| Auditing | Registration, search/view, updates, deactivation, portal actions, and offline sync create access/audit records according to the relevant flow. |

## Unverified targets

The consolidated requirement mentions a 2-second search target for 50,000 records. The repository includes a synthetic performance test but does not establish a production latency guarantee. Printed barcode/card acceptance and live SMS/history behavior require external components not currently connected.
