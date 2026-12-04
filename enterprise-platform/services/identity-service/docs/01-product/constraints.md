# Constraints — Module M9

Extracted from `CC-SRS-v1.0` §2.5, §2.6, §7, §9, §10, §12, and §13.

---

## 1. Technical & Architectural Constraints
- **Microservice Isolation (`SRS-INT-23`):** `identity-svc` owns `User` and `AuditLog` data exclusively. Other services interact via REST (`INT-IDN-*`, `/api/users/{id}`) or events, never direct DB reads.
- **Runtime & Platform (`SRS-DEP-02/03/04`):** Node.js ≥ 18 LTS on Linux (Ubuntu LTS / Debian Stable `[PROPOSED]`), containerized via Docker Compose (`[PROPOSED]`).
- **Database Engine (`OD-03`):** Relational database (PostgreSQL strongly recommended).
- **On-Premises LAN (`SRS §2.6`):** Core authentication and audit logging must operate 100% on the clinic LAN with **zero cloud dependency**.
- **Transport Security (`SRS-SEC-05`, `SRS-INT-12`):** HTTPS TLS 1.2+ for all client-to-server traffic; internal service-to-service mTLS `[PROPOSED]`.

---

## 2. Performance, Scale & Availability (`SRS §9`)
- **NFR-PERF-01:** Standard API responses (login, token refresh, user lookup, audit queries) **≤ 2 seconds** under ≤ 20 concurrent users.
- **SRS-SCL-01:** Must scale to **≥ 50 concurrent LAN users** without breaching `NFR-PERF-01`.
- **NFR-REL-01:** Target **99.5% availability** during clinic operating hours (`07:00–21:00` Mon–Sat `[PROPOSED]`).
- **SRS-REL-02/03:** Recover within **≤ 5 minutes** after unexpected restart; committed user/audit writes must be durable (ACID).
- **SRS-BAK-01..04:** Automated daily backup every 24h on separate volume; RTO ≤ 2h `[PROPOSED]`, RPO 24h `[PROPOSED]`.

---

## 3. Offline & Client Security Constraints (`SRS §7`, `§10`)
- **Limited Offline Auth (`SRS §7.1`):** Re-authentication / password login requires LAN connectivity to `identity-svc`; on Android, an existing valid session token may extend locally for **8 hours** (matching refresh window).
- **Forbidden Local Storage (`SRS-INT-32`, `SRS-SEC-02`):** Android tablets **SHALL NOT** store `audit_logs` or `passwordHash` locally. JWTs on Android **SHALL** be stored in Android Keystore (never `localStorage` or plaintext).
- **Bilingual UI & Errors (`SRS-LOC-01/02`, `SRS-USE-02`):** All M9 UI labels (Login, User Management, Audit Log Viewer, Password Reset) and plain-language error messages must support **English (`en`)** and **French (`fr`)**. Dates display as `DD/MM/YYYY` in UI and ISO 8601 in APIs.
- **Legal Compliance (`SRS-SEC-15`, `OD-10`):** Must satisfy **Cameroon Law No. 2010/012** on Cybersecurity and Cybercrime (formal legal review required before go-live).
