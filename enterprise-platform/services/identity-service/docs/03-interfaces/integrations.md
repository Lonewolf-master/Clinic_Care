# External & Cross-Service Integrations — Module M9

## 1. Service Interaction Matrix (`SRS §6.2`)

| Caller | Target | Interaction | Pattern | Purpose |
|---|---|---|---|---|
| **API Gateway** | `identity-svc` | Token validation / JWKS | Sync REST (`HTTPS`, `mTLS [PROPOSED]`) | Validates JWT on every authenticated client request and extracts `userId`/`role`. |
| **All Microservices (`M1`–`M8`, `M10`, `SYN`)** | `identity-svc` | Local JWT verification + Audit emission | JWT (`RS256`/`HS256`) + Async Event / Sync Audit REST | Enforces `SRS-SEC-03` at service boundary and records `NFR-SEC-03` audit entries. |
| **Patient Service (`M1`)** | `identity-svc` | User-patient link (admin) (`SRS §6.2`) | Sync REST | Links/validates Admin-created user references. |
| **Appointment Service (`M2`)** | `identity-svc` | `GET /api/v1/users/{doctorId}` | Sync REST | Verifies `doctorId` exists and has `DOCTOR` role. |
| **`identity-svc`** | **Notification Service (`M10`)** | `identity.mfa.otp_requested.v1` *(conditional on `OD-02`)* | Async Event | Sends SMS OTP only if SMS OTP (not TOTP) is chosen for Admin MFA. |

---

## 2. JWT Claims Contract (Shared Across All Services)

Standardize JWT claims issued by `identity-svc` so API Gateway and every microservice enforce `NFR-SEC-02` and `SRS-SEC-03` uniformly:
```json
{
  "sub": "userId (UUID)",
  "username": "jdoe",
  "role": "DOCTOR | NURSE | LABORATORY | PHARMACY | CASHIER | ADMIN",
  "iat": 1796371200,
  "exp": 1796372100
}
```
- **Signing (`NFR-SEC-01`):** `RS256` (recommended so services verify with public key/JWKS without sharing a symmetric secret) or `HS256` with ≥ 256-bit secret.
- **Correlation (`SRS-INT-24`):** Propagate `X-Correlation-ID` across every Gateway → `identity-svc` → downstream call.
