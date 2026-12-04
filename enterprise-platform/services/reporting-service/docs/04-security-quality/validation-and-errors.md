# Validation and errors

| Condition | HTTP | Behavior |
|---|---:|---|
| Invalid date syntax, unsupported filter/format/language, unexpected body field | 400 `ERR_VALIDATION` | Reject before query/export |
| Start date after end date or inclusive range exceeds 366 days | 422 `ERR_VALIDATION` | Require a narrower range |
| Missing/invalid JWT | 401 `ERR_UNAUTHENTICATED` | No report query |
| Authenticated principal outside role scope | 403 `ERR_FORBIDDEN` | No financial/clinical data returned |
| Event ID reused with different payload hash | 409 `ERR_CONFLICT` | No projection mutation |
| Unsupported event type | 422 `ERR_VALIDATION` | No inbox/fact row |
| Body larger than configured 64 KiB | 413 `ERR_PAYLOAD_TOO_LARGE` | Reject export request |
| Database unavailable or required schema missing | 503 `ERR_DEPENDENCY_UNAVAILABLE` | Readiness/report request unavailable |
| Unexpected failure | 500 `ERR_INTERNAL` | Generic response, structured safe log |

Reports are bounded by date range and aggregate fact design; export row count is capped. Successful JSON responses include `data` and correlation/projection metadata. Exports return files with safe `Content-Disposition`, content type, and no JSON body. Empty projections return empty aggregates with `NO_EVENTS` when no events have been processed; the service does not claim zero clinic activity.
