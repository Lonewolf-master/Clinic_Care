# Security and privacy

## Authentication and authorization

- Production staff API Bearer tokens are verified as RS256 IdentityService tokens using `JWKS_URL` and the required `JWT_ISSUER`; restricted-scope tokens are rejected. Local staff API fallback and staff-view cookie tokens use the separate `STAFF_JWT_SECRET`.
- Patient API tokens use their own HS256 secret and audience; patient routes require patient access-scope tokens.
- Authorization is centralized in `src/config/role-policy.js`; patient responses use audience-specific field projections.
- Verified staff JWTs may include a signed `permissions` allow-list and `deniedPermissions` veto list. When `permissions` exists, an action must be included; matching denials or omitted actions return 403 before the existing role policy. Missing `permissions` preserves legacy role behavior and missing `deniedPermissions` defaults to an empty list. Patient-realm tokens, role permissions, and patient data projections are unchanged.
- Existing staff action codes are `register`, `update`, `photoUpload`, `barcode`, `offlineSync`, `deactivate`, `get`, `search`, `uuidSearch`, `photoDownload`, `history`, `historyAll`, `fullProjection`, and `showDeactivationReason`; route-level vetoes use the existing action named by each route.
- Browser mutations enforce allowed origins or same-origin Fetch Metadata when Origin is absent. API routes do not authenticate using cookies.
- Password reset uses a short-lived reset-scope token that is not accepted as a normal patient access token.

## Credentials and OTP

- Staff JWT, patient JWT, and OTP HMAC secrets must each be at least 32 bytes, with distinct JWT secrets. Production API staff authentication uses IdentityService's public JWKS; the staff secret remains required for the staff-view session realm.
- Passwords are bcrypt-hashed; production bcrypt cost cannot be configured below 12.
- OTP values are stored as HMACs, time-limited, attempt-limited, and consumed after verification.
- Refresh tokens are stored as hashes, rotated on refresh, and revoked on logout/reset.
- Login uses a generic invalid-credentials message for unknown identifiers and bad passwords; repeated failures lock the account.

## Data protection

- Patient data, audit history, identifiers, and photos are sensitive. Use TLS, encrypted storage/backups, access-controlled database roles, and approved retention policies in deployment.
- Audit tables are append-only at the database layer. Access logs and application logs must not include passwords, tokens, OTPs, or full patient payloads.
- EJS rendering relies on escaped template output; do not introduce unescaped rendering of patient-controlled values.
- HTTP responses default to `Cache-Control: no-store`; security headers include CSP and referrer protection. HSTS is enabled in production.

## Known gaps / operator responsibilities

- Production DB role grants, secret rotation, backup/restore, data-retention policy, photo access controls, and central audit forwarding are operational responsibilities.
- SMS transport, broker security/durability, and production photo storage are not implemented by current stub/local adapters.
- See [open decisions](../06-decisions/open-decisions.md) for unresolved policy matters.
