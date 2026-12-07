# REST API Specification — Identity Service (`identity-svc`)

**Versioning (`SRS-INT-13`):** `/api/v1/...`  
**Standard Envelope (`SRS-INT-11`, `SRS-ERR-01`):**
- Success: `{ "status": "success", "data": {...}, "meta": { "requestId": "uuid", "timestamp": "ISO8601" } }`
- Error: `{ "status": "error", "error": { "code": "ERR_CODE", "message": "...", "fields": [...], "requestId": "uuid", "timestamp": "ISO8601" } }` *(include `"fields"` only on `422` validation errors)*

---

## 1. SRS-Defined Endpoints (`SRS §5.2` `[PROPOSED]` Paths)

### `INT-IDN-01` — User Login
- **Method & Path:** `POST /api/v1/auth/login` (public)
- **Request:** `{ "username": "string", "password": "string" }`
- **Success (`200 OK`):**
  - Normal / Non-Admin: `{ accessToken, refreshToken, expiresIn: 900, tokenType: "Bearer", user: { userId, username, fullName, role, mustChangePassword } }`
  - Admin with MFA (`OD-02`): `{ mfaRequired: true, challengeToken }` (full tokens issued after MFA verification)
- **Errors:** `401 ERR_TOKEN_INVALID` (`"Invalid username or password"` — generic per `SRS-ERR-07`), `403 ERR_FORBIDDEN` / `423` (account locked or inactive).

### `INT-IDN-02` — Refresh JWT
- **Method & Path:** `POST /api/v1/auth/refresh` (public with valid `refreshToken`)
- **Request:** `{ "refreshToken": "string" }`
- **Success (`200 OK`):** `{ accessToken, refreshToken, expiresIn: 900 }`
- **Errors:** `401 ERR_TOKEN_INVALID` (expired, revoked, or user locked/deactivated).

### `INT-IDN-03` — Logout / Revoke Token
- **Method & Path:** `POST /api/v1/auth/logout` (Authenticated)
- **Request:** `{ "refreshToken": "string" }`
- **Success (`200 OK`):** `{ loggedOut: true }` (revokes refresh token & writes `LOGOUT` audit entry).

---

## 2. Derived Endpoints Required by `FR-IDN-03..06`, `SRS-SEC-09` & `§6.2` (`[PROPOSED]` for OpenAPI)

| Operation | Method & Path | Auth | Purpose |
|---|---|---|---|
| **Verify MFA (`FR-IDN-04` / `OD-02`)** | `POST /api/v1/auth/mfa/verify` | Challenge token | Completes Admin TOTP/OTP login and issues JWT pair |
| **Change Password (`SRS-BRL-08`, `SRS-SEC-09`)** | `POST /api/v1/auth/change-password` | Authenticated | Validates current/temp password + enforces complexity on new password; clears `mustChangePassword` |
| **Create User (`FR-IDN-06`)** | `POST /api/v1/users` | `ADMIN` | Creates user with bcrypt-hashed password, role, `mfaEnabled` |
| **List / Get Users (`FR-IDN-06`, `§6.2`)** | `GET /api/v1/users` & `GET /api/v1/users/{id}` | `ADMIN` *(or internal services for `{id}` role check)* | Lists/retrieves user profiles (**never** returns `passwordHash` or `mfaSecret`) |
| **Modify / Deactivate User (`FR-IDN-06`)** | `PUT /api/v1/users/{id}` | `ADMIN` | Updates role, `fullName`, `email`, `isActive`; revokes tokens on role change/deactivation |
| **Legacy Unlock (`FR-IDN-05`)** | `POST /api/v1/users/{id}/unlock` | `ADMIN` | Retained for compatibility; resets legacy lock fields and records the reason. Login failures no longer lock accounts. |
| **Admin Password Reset (`SRS-SEC-09`)** | `POST /api/v1/users/{id}/reset-password` | `ADMIN` | Generates one-time temp password, sets `mustChangePassword=true`, revokes tokens |
| **Query Audit Logs (`FR-IDN-03`)** | `GET /api/v1/audit-logs` | `ADMIN` | Paginated filter by `from`, `to`, `userId`, `role`, `action`, `resourceType`, `outcome` |
| **Export Audit Logs (`SRS-SEC-14`)** | `GET /api/v1/audit-logs/export?format=csv\|pdf` | `ADMIN` | Admin-only export; automatically records `DATA_EXPORT` audit entry |
| **Internal Audit Append (`NFR-SEC-03`)** | `POST /api/v1/internal/audit-logs` | Internal service | Appends audit entry from sibling services (sync fallback alongside async events) |
| **Token Introspection / JWKS (`SRS §6.2`)** | `GET /api/v1/auth/jwks` or `POST /api/v1/internal/auth/validate` | API Gateway / Services | Allows Gateway and services to verify JWT signatures & revocation state |

---

## 3. Implementation Status (batch 1)

> **Live contract:** [`openapi/openapi.yaml`](../../openapi/openapi.yaml) (OpenAPI 3.0.3) is canonical. With the service running, open **http://localhost:3002/docs** (Swagger UI: log in, copy `accessToken`, **Authorize**, **Try it out**) or fetch `/docs/openapi.json`. `test/platform.test.js` fails if a route is added without being documented.

**Implemented (batch 1):** `POST /api/v1/auth/login`, `/refresh`, `/logout`, `/change-password`, `GET /api/v1/auth/jwks`, `/health/live`, `/health/ready`, `/health`.

**Implemented (batch 2):**

| Operation | Method & path | operationId | Who |
|---|---|---|---|
| List users (filters `role`, `isActive`, `isLocked`, `q`; `page`/`pageSize` ≤ 200) | `GET /api/v1/users` | `listUsers` | ADMIN |
| Create invited user (inactive until one-use activation) | `POST /api/v1/users` | `createUser` | ADMIN |
| Get user | `GET /api/v1/users/{id}` | `getUser` | ADMIN or `X-Internal-Token` |
| Change role / name / email / active | `PUT /api/v1/users/{id}` | `updateUser` | ADMIN |
| Unlock (reason required) | `POST /api/v1/users/{id}/unlock` | `unlockUser` | ADMIN |
| Reset password (one-time password returned once) | `POST /api/v1/users/{id}/reset-password` | `resetUserPassword` | ADMIN |
| Search audit log | `GET /api/v1/audit-logs` | `queryAuditLogs` | ADMIN |
| Export audit log (CSV, ≤ 50 000 rows, audited `AUDIT_EXPORT`) | `GET /api/v1/audit-logs/export` | `exportAuditLogs` | ADMIN |
| Append audit entry from another service (idempotent on `eventId`) | `POST /api/v1/internal/audit-logs` | `appendAuditEntry` | `X-Internal-Token` |
| Token introspection incl. current user state | `POST /api/v1/internal/auth/validate` | `validateToken` | `X-Internal-Token` |

Rules worth knowing: role/profile/action changes and deactivation revoke refresh sessions; access tokens whose signed grants no longer match current grants are refused immediately. An Admin cannot deactivate, demote or reset their own account, and the last active Admin cannot be removed. Paginated lists return `data: { items, pagination: { page, pageSize, total, totalPages } }`. Through the gateway (port 8000): `/api/v1/auth/*`, `/api/v1/users/*`, `/api/v1/audit-logs/*`; `/api/v1/internal/*` is not routed.

### Invitation onboarding and profile grants

`POST /api/v1/users` requires `username`, `fullName`, one or more `profiles`, `deliveryChannel` (`EMAIL`, `SMS`, or `WHATSAPP`), and the matching contact (`email` or `phone`). It creates an inactive account and returns a fixed 24-hour activation invitation. The notification callback is optional; when it is unavailable, the response contains an `activationUrl` for the Admin to share securely. The plaintext token is never stored or audited. `POST /api/v1/auth/activate` accepts `{ token, password }`; it is one-use and does not issue a session, so the user signs in afterward.

**Delivery providers:** Email uses Brevo (`BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`). SMS and WhatsApp use WhatsSMS.io (`WHATSSMS_API_SECRET`, `WHATSSMS_API_URL`, `WHATSSMS_SMS_MODE`, `WHATSSMS_SIM`, `WHATSSMS_WHATSAPP_ACCOUNT_ID`). If a provider is not configured, the response returns `deliveryStatus: "manual"` with the `activationUrl` for manual delivery.

Profiles are `ADMIN`, `DOCTOR`, `NURSE`, `RECEPTION`, `LABORATORY`, `PHARMACY`, and `CASHIER`. The `RECEPTION` profile maps to the backend `NURSE` role but has a narrower allow-list. A user can receive multiple profiles; their effective grants are the union of those profiles minus `deniedPermissions`. Admins can only deny actions already present in the selected profiles. `GET /api/v1/users/permissions?profiles=...` returns the available profiles and action catalog; `PUT /api/v1/users/{id}` updates profiles and denials. `POST /api/v1/users/{id}/invitation` revokes earlier pending invitations and issues a new 24-hour link. `GET /api/v1/auth/me` returns the signed-in user and grants; `POST /api/v1/auth/switch-role` changes the active assigned backend role without extending the session.

`INVITATION_BASE_URL` sets the public frontend origin. `INVITATION_DELIVERY_URL` and `INVITATION_DELIVERY_TOKEN` configure the delivery callback; provider failure is explicitly returned as `manual`/`failed` with the activation link available for manual delivery. Login and MFA verification are throttled at the Gateway to 10 requests per client IP per 15 minutes and return 429 with `Retry-After`. All routes are listed in the canonical OpenAPI document and covered by `test/platform.test.js`.

**Where the implementation differs from §1 (to confirm with the PO):**
- A must-change-password login returns `refreshToken: null` and an access token with `scope: "password_change"` and **no `role` claim**: it only works for change-password and logout, and every other service rejects it. Change-password then returns a full session.
- Login or MFA requests beyond the Gateway's per-IP threshold receive `429 ERR_RATE_LIMITED` with a `Retry-After` header.
- Refresh rotates the refresh token (the response has a new one). Reusing a rotated token revokes all of that user's sessions.
- `GET /api/v1/auth/jwks` is a plain RFC 7517 key set, not wrapped in the envelope, so JWT libraries can read it directly.
- Errors also carry `X-Correlation-ID` / `X-Request-Id` response headers; messages follow `Accept-Language` (en/fr).

**Implemented (batch 3, switched off by default — OD-02):** `POST /api/v1/auth/mfa/setup` (`setupMfa`), `POST /api/v1/auth/mfa/verify` (`verifyMfa`), `POST /api/v1/users/{id}/reset-mfa` (`resetUserMfa`, ADMIN).
With `MFA_METHOD=TOTP`, an Admin login is two calls:
```bash
# 1. password step → { mfaRequired: true, mfaEnrolled, challengeToken, expiresIn: 300 }
curl -s -X POST http://localhost:8000/api/v1/auth/login -H 'content-type: application/json' -d '{"username":"clinic_admin","password":"<password>"}'
# 2a. first time only: get the secret / otpauth URI, add it to an authenticator app
curl -s -X POST http://localhost:8000/api/v1/auth/mfa/setup -H 'content-type: application/json' -d '{"challengeToken":"<challengeToken>"}'
# 2b. the 6-digit code from the app → normal login response
curl -s -X POST http://localhost:8000/api/v1/auth/mfa/verify -H 'content-type: application/json' -d '{"challengeToken":"<challengeToken>","code":"123456"}'
```
Wrong codes count towards the 5-attempt lockout; each code works once; an enrolled authenticator can only be replaced after an Admin calls `reset-mfa`.

**Not yet implemented:** PDF export (`format=pdf` returns 422); published events (`identity.*.v1`, transport blocked on OD-08). SMS OTP and WhatsApp OTP are now implemented via WhatsSMS.io (OD-02/OD-05 addressed for password reset and invitation flows).

**Example (cURL):**
```bash
# log in (first Admin comes from BOOTSTRAP_ADMIN_USERNAME / BOOTSTRAP_ADMIN_PASSWORD)
curl -s -X POST http://localhost:8000/api/v1/auth/login -H 'content-type: application/json' \
  -d '{"username":"clinic_admin","password":"<bootstrap password>"}'
# first login: change the password with the returned (restricted) accessToken
curl -s -X POST http://localhost:8000/api/v1/auth/change-password -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"currentPassword":"<bootstrap password>","newPassword":"<new password>"}'
# Admin: create a user (temporaryPassword is shown once), then search the audit log
curl -s -X POST http://localhost:8000/api/v1/users -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"username":"nurse_bih","fullName":"Bih Example","role":"NURSE"}'
curl -s "http://localhost:8000/api/v1/audit-logs?action=USER_CREATED" -H "authorization: Bearer $TOKEN"
curl -s "http://localhost:8000/api/v1/audit-logs/export?format=csv&from=2027-01-01" -H "authorization: Bearer $TOKEN" -o audit.csv
# refresh / logout with the refreshToken from that response
curl -s -X POST http://localhost:8000/api/v1/auth/refresh -H 'content-type: application/json' -d '{"refreshToken":"<token>"}'
```
