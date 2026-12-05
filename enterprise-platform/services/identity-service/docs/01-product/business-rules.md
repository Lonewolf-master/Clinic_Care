# Business Rules — Module M9

Extracted from `CC-SRS-v1.0` §4.9, §10, §11.3, and §14.

| Rule ID | Rule Name | Description | Trigger & Condition | Expected Outcome | Source |
|---|---|---|---|---|---|
| **SRS-BRL-08** | Password Complexity | Passwords **SHALL** be ≥ 8 characters with ≥ 1 uppercase letter, ≥ 1 digit, and ≥ 1 special character. | User creation, password change, or temp-password replacement | Reject with `422 ERR_VALIDATION` specifying rule failure if unmet. | `FR-IDN-01`, `SRS §14` |
| **SRS-BRL-09** | Login Throttling | Individual accounts SHALL NOT be locked after failed login or MFA attempts. API Gateway allows 10 requests per client IP per 15-minute window; excess requests receive HTTP 429 with `Retry-After`. Product Owner decision: 2026-12-05. | Login or MFA verification request | Further requests from the source IP are throttled until the window expires; the account remains usable. | `FR-IDN-05`, `SRS §14` |
| **IDN-BR-01** *(from `FR-IDN-03` / `SRS-SEC-10`)* | Immutable Audit Log | Audit log entries **SHALL** be append-only and cannot be modified or deleted by any user including `ADMIN`. | Any `UPDATE`/`DELETE` attempt on audit log | System error / DB trigger rejection; retention ≥ 7 years. | `FR-IDN-03`, `SRS-SEC-10` |
| **IDN-BR-02** *(from `SRS-ERR-07`)* | Generic Auth Failure | Login failure **SHALL NOT** reveal whether the username or password was incorrect. | Wrong username or wrong password | Return generic `"Invalid username or password"` + log failure with IP & userId (if identifiable). | `SRS-ERR-07` |
| **IDN-BR-03** *(from `SRS-SEC-09`)* | Admin-Only Password Reset | Forgotten password reset requires `ADMIN` intervention, generates a one-time temporary password, and forces change on first login. | Admin password reset | Temp password issued; `mustChangePassword` flag blocks normal API access until password changed. | `SRS-SEC-09` |
| **IDN-BR-04** *(from `FR-IDN-04`)* | Mandatory Admin MFA | Users with role `ADMIN` **SHALL** have `mfaEnabled = true` and complete MFA on login. | Admin login | MFA challenge required (method pending `OD-02`). | `FR-IDN-04`, `SRS §8.2` |
| **IDN-BR-05** *(from `SRS-SEC-03`)* | Zero-Trust Downstream Auth | Microservices **SHALL NOT** trust raw role headers from clients; they must validate the signed JWT. | Any API request | Validated JWT signature & role claim required at both Gateway and service. | `SRS-SEC-03` |
