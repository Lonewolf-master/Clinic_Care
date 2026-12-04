# Audit & Observability — Module M9

## 1. Compliance Audit Trail (`FR-IDN-03`, `NFR-SEC-03`, `SRS-SEC-10`, `SRS-SEC-14`)

`identity-svc` maintains the central, append-only audit log for ClinicCare:
- **Mandatory Audited Events:**
  - All authentication events (`LOGIN_SUCCESS`, `LOGIN_FAILURE`, `ACCOUNT_LOCKED`, `ACCOUNT_UNLOCKED`, `TOKEN_REFRESH`, `LOGOUT`, `MFA_CHALLENGE_SUCCESS/FAILURE`).
  - All user & role administration (`USER_CREATED`, `USER_UPDATED`, `ROLE_CHANGED`, `USER_DEACTIVATED`, `PASSWORD_RESET_BY_ADMIN`, `PASSWORD_CHANGED`).
  - All clinical record writes (`SRS-SEC-11`), payment transactions, sync conflict events (`SRS-INT-42`), and Admin CSV/PDF data exports (`SRS-SEC-14`).
- **Retention & Immutability:** Retained **≥ 7 years**; `UPDATE` and `DELETE` forbidden at API, DB privilege, and trigger levels.

---

## 2. Structured Application Logs & Tracing (`SRS-MNT-03`, `SRS-INT-24`, `SRS-ERR-08`)

- Emit JSON logs to `stdout` with `timestamp`, `level`, `service: "identity-svc"`, `correlationId`, `requestId`, `action`, `outcome`, and `durationMs`.
- **Strict Redaction:** Never log passwords, temp passwords, `mfaSecret`, `accessToken`, `refreshToken`, or patient PHI.
- Expose `GET /health` checking PostgreSQL connectivity (`SRS-REL-02`).
