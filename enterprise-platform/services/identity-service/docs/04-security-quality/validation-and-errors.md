# Input Validation & Error Catalog — Module M9

Extracted from `CC-SRS-v1.0` §11 (`SRS-ERR-01`, `SRS-ERR-07`, `SRS-ERR-08`) and §14 (`SRS-BRL-08`, `SRS-BRL-09`).

---

## 1. Standard Error Response (`SRS-ERR-01`)

```json
{
  "status": "error",
  "error": {
    "code": "ERR_VALIDATION",
    "message": "Human-readable message in active language (EN/FR)",
    "fields": [
      { "field": "password", "message": "Password must be at least 8 characters with 1 uppercase, 1 digit, and 1 special character" }
    ],
    "requestId": "uuid",
    "timestamp": "2026-12-04T08:00:00Z"
  }
}
```
*Rule:* Include `"fields"` **only** for `422` validation errors. Never leak stack traces, SQL errors, credentials, or PHI.

---

## 2. M9 Error Mapping (`SRS §11.2`, `§11.3`)

| Scenario | HTTP | Error Code | Notes |
|---|---|---|---|
| Invalid username/password (`SRS-ERR-07`) | `401` | `ERR_TOKEN_INVALID` | **Must** use generic `"Invalid username or password"` (do not distinguish bad username vs bad password) |
| Missing `Authorization` header | `401` | `ERR_AUTH_REQUIRED` | — |
| Expired / malformed / revoked JWT or refresh token | `401` | `ERR_TOKEN_INVALID` | — |
| Account locked (5 failed attempts) or inactive | `403` / `423` | `ERR_FORBIDDEN` | Inform user to contact Admin; log `DENIED` in audit log |
| Insufficient RBAC role | `403` | `ERR_FORBIDDEN` | Enforce at Gateway and service |
| User not found | `404` | `ERR_NOT_FOUND` | — |
| Duplicate `username` | `409` | `ERR_DUPLICATE` | — |
| Password complexity failure (`SRS-BRL-08`), invalid username format, missing unlock reason | `422` | `ERR_VALIDATION` | Include `fields` array in active EN/FR language |
| Audit log mutation attempt (`SRS-SEC-10`) / DB error | `500` | `ERR_INTERNAL` | Safe generic message; log server-side |
| Service unavailable | `503` | `ERR_SERVICE_UNAVAILABLE` | — |
