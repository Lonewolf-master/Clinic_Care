# User Stories — Module M9 (Identity, Access Management, and Audit)

Derived directly from `CC-SRS-v1.0` §2.4, §3.2, §3.3.6, §4.9 (`FR-IDN-01`–`06`), and §10.

| Story ID | User Story | Requirement Trace | Priority |
|---|---|---|---|
| **US-IDN-01** | As a **Clinic Staff Member** (any of the 6 roles), I want to log in with my username and password and receive a valid session token, so that I can securely access only my role's functions. | `FR-IDN-01`, `SRS-INT-01` | Must |
| **US-IDN-02** | As an **API Gateway / Microservice**, I want every incoming request's JWT validated and role-checked, so that unauthorized callers receive `403 Forbidden`. | `FR-IDN-02`, `NFR-SEC-02`, `SRS-SEC-03` | Must |
| **US-IDN-03** | As an **Admin**, I want to authenticate with a second factor (MFA) in addition to my password, so that privileged administrative actions are protected. | `FR-IDN-04` (`OD-02`) | Must *(Blocked on `OD-02`)* |
| **US-IDN-04** | As an **Admin**, I want to create, edit, deactivate, and assign roles (`DOCTOR`, `NURSE`, `LABORATORY`, `PHARMACY`, `CASHIER`, `ADMIN`) to staff accounts, so that staff access matches their clinic duties. | `FR-IDN-06` | Must |
| **US-IDN-05** | As a **System Security Control**, I want login and MFA requests throttled to 10 per client IP per 15 minutes without locking an individual account, so that automated guessing is slowed without preventing account recovery. | `FR-IDN-05`, `SRS-BRL-09` | Must |
| **US-IDN-06** | As a **Staff Member who forgot their password**, I want an Admin to issue a one-time temporary password that I must change on first login, so that account recovery is controlled without insecure self-service resets. | `SRS-SEC-09`, `SRS-BRL-08` | Must |
| **US-IDN-07** | As an **Admin / Compliance Officer**, I want to view and filter an immutable, 7-year-retained audit log of all logins, failures, user/role changes, clinical writes, and payments, so that suspicious activity and compliance can be verified. | `FR-IDN-03`, `NFR-SEC-03`, `SRS-SEC-10` | Must |
| **US-IDN-08** | As a **Staff Member**, I want my session to refresh seamlessly during an 8-hour shift and log out cleanly (revoking tokens), so that my workstation stays usable yet secure. | `FR-IDN-01`, `SRS-SEC-01`, `INT-IDN-02/03` | Must |
