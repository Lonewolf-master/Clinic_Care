# Architecture — Identity Service (`identity-svc`)

## 1. System Context (`SRS §1.7`, `§6.2`)

`identity-svc` is the central authentication, user management, and immutable audit service on the ClinicCare LAN. Every client request enters through the **API Gateway**, which validates JWTs (via `identity-svc` or its published RS256 public key / JWKS) and forwards authenticated requests to all 11 other microservices.

```mermaid
flowchart LR
    Web["Desktop / Web Browser (Admin & Reporting)"] --> GW["API Gateway (TLS 1.2+ / JWT + RBAC)"]
    Tab["Android Tablet (Keystore Token / 8h Offline Ext)"] --> GW

    GW -->|"INT-IDN-01..03 / Users / Audit"| IDN["identity-svc (Module M9)"]
    GW -->|"Sync REST: Validate Token"| IDN
    GW -->|"Validated JWT + Correlation-ID"| SVC["Downstream Services (M1..M8, M10, SYN)"]

    PAT["Patient Service (M1)"] -->|"Sync REST: User-Patient Link"| IDN
    SVC -->|"Audit Events / Sync Audit Write"| IDN
    IDN -->|"Private Schema: identity_svc"| PG[("Shared PostgreSQL Instance")]
```

---

## 2. Database & Service Boundaries (`SRS-INT-23`)

- **Shared Instance, Private Schema (`identity_svc`):** `identity-svc` owns `users`, `refresh_tokens`, and `audit_logs` exclusively. No other microservice may query `identity_svc.*` directly.
- **Zero-Trust Microservice Auth (`SRS-SEC-03`):** Downstream services validate the JWT signature and role claims themselves (using RS256 public key/JWKS or shared ≥256-bit HS256 secret) rather than blindly trusting forwarded headers.
- **Immutable Audit Sink (`FR-IDN-03`, `SRS-SEC-10`):** `identity-svc` ingests audit records via both synchronous REST (for critical security actions) and asynchronous event bus (`OD-08`), persisting them to an append-only table protected by DB-level immutability triggers.

---

## 3. Internal Layered Structure of `identity-svc`

1. **HTTP / Gateway Auth Layer:**
   - `/api/v1/auth/*` (login, refresh, logout, MFA challenge, password change)
   - `/api/v1/users/*` (Admin CRUD, role assignment, unlock, temp-password reset; internal/service `GET /api/v1/users/{id}`)
   - `/api/v1/audit-logs/*` (Admin read/filter/export; internal append endpoint)
   - Standard `SRS-ERR-01` / `SRS-INT-11` envelope + `X-Correlation-ID` propagation.
2. **Application Services:**
   - `AuthService`: Password verification (`bcrypt ≥ 12`), JWT/refresh token issuance & rotation, MFA verification (`OD-02`).
   - API Gateway: Temporary login/MFA throttle of 10 requests per client IP per 15-minute window (`FR-IDN-05`, `SRS-BRL-09`).
   - `UserAdminService`: User provisioning, role updates, deactivation (revoking active tokens), Admin password reset (`SRS-SEC-09`); legacy account-unlock endpoint retained for compatibility.
   - `AuditService`: Append-only writer, query/filter engine, Admin-only audited export (`SRS-SEC-14`).
3. **Persistence Layer (`identity_svc` schema):**
   - PostgreSQL repositories + outbox/event consumer for cross-service audit events.
