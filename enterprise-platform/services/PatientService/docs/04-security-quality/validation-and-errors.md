# Validation and errors

## Validation behavior

- Request bodies are strict: unknown fields are rejected rather than silently persisted.
- Registration requires first/last name, ISO date DOB, sex, primary phone, next-of-kin name/phone, and village/neighbourhood.
- Optional text is length-limited and may be cleared with null where allowed. Mandatory fields cannot be cleared.
- Phone inputs are normalized to Cameroon canonical format. Email, enum values, date bounds, and names are validated.
- General update accepts a non-empty subset of permitted fields; DOB, sex, status, IDs, and system fields are read-only.
- Search requires at least one criterion; free-text name search requires at least three characters.
- JSON body size is capped at 1 MiB; JPEG photo body is capped at 2 MiB and checked for `image/jpeg` content type and JPEG signature.

## Error contract

JSON API errors use `status: "error"` and provide `error.code`, localized `error.message`, request ID, timestamp, and optional field errors/details. Unknown internal errors return a generic message; internal error type/code and request ID are logged.

| Code | HTTP | Meaning |
|---|---:|---|
| `ERR_VALIDATION` | 400 | Invalid or missing input; field details may be present. |
| `ERR_INVALID_CLINIC_ID_CHECK_DIGIT` | 400 | Clinic ID check digit is invalid. |
| `ERR_OTP_INVALID` | 400 | OTP is invalid or expired. |
| `ERR_UNAUTHENTICATED` / `ERR_INVALID_CREDENTIALS` | 401 | Missing/invalid token or credentials. |
| `ERR_FORBIDDEN` / `ERR_PHONE_NOT_VERIFIED` / `ERR_CSRF` | 403 | Access, verification, or origin policy denied. |
| `ERR_NOT_FOUND` | 404 | Resource or photo not found. |
| `ERR_DUPLICATE_CANDIDATES` / `ERR_STALE_DUPLICATE_SELECTION` / `ERR_REGISTRATION_NOT_POSSIBLE` | 409 | Duplicate decision required, selected candidate is no longer a match, or portal registration not allowed. |
| `ERR_ALREADY_INACTIVE` / `ERR_DELETION_NOT_ALLOWED` | 409 | Invalid lifecycle operation; physical deletion is refused. |
| `ERR_ACCOUNT_LOCKED` | 423 | Portal account is locked. |
| `ERR_OTP_TOO_MANY_ATTEMPTS` | 429 | OTP attempt limit reached. |
| `ERR_UNSUPPORTED_MEDIA_TYPE` | 415 | Unsupported request content type. |
| `ERR_PAYLOAD_TOO_LARGE` | 413 | Request exceeds body limit. |
| `ERR_NOT_IMPLEMENTED` | 501 | Requested operation is not implemented (for example merge/link). |
| `ERR_ID_GENERATION_FAILED` / `ERR_INTERNAL` | 500 | Internal operation failed. |
| `ERR_SERVICE_UNAVAILABLE` | 503 | Service unavailable error when raised by a dependency. |

HTML routes render generic 403/404/500 pages rather than exposing internal exception details.
