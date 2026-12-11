# Operations & Runbook — `identity-svc`

## 1. Local Docker & Deployment (`SRS-DEP-02/03/04`, `SRS-REL-02`)
- **Runtime:** Node.js ≥ 18 LTS in Docker (`restart: unless-stopped` for ≤ 5 min recovery).
- **Commands:**
  ```powershell
  docker compose up -d --build identity-svc postgres
  docker compose logs -f identity-svc
  ```
- **Verify Private Schema & Immutability Trigger:**
  ```powershell
  docker compose exec postgres psql -U postgres -d cliniccare_db -c "\dt identity_svc.*"
  ```

---

## 2. Backup & Recovery (`SRS-BAK-01..04`)
- Automated daily PostgreSQL backup every 24 hours stored on a separate volume/device (`SRS-BAK-01/02`).
- **Targets:** `RTO ≤ 2 hours [PROPOSED]`, `RPO = 24 hours [PROPOSED]`.
- Documented restore procedure must allow IT Admin to restore `identity_svc` + all schemas without developer assistance (`SRS-DEP-10`).

---

## 3. Security Incident Procedures
- **Login Throttle (`FR-IDN-05`):** Failed attempts do not lock user accounts. The API Gateway returns HTTP 429 with `Retry-After` after 10 login/MFA requests from one client IP in 15 minutes. Wait for the indicated window to expire; investigate repeated abuse using authentication audit entries.
- **Forgotten Password (`SRS-SEC-09`):** Admin issues one-time temp password via `POST /api/v1/users/{id}/reset-password`; user forced to change on first login.
- **Key Rotation (`NFR-SEC-01`):** Support RS256 key rotation via JWKS `kid` so active sessions drain cleanly without downtime.

---

## 4. Running Locally (implemented)

```bash
cd enterprise-platform/services/identity-service
npm install
cp .env.example .env     # set DATABASE_URL and BOOTSTRAP_ADMIN_* (never commit .env)
node --env-file=.env src/server.js        # migrations run on start
npx vitest run                             # needs local Postgres on localhost:5433
```
- Probes: `GET /health/live`, `GET /health/ready` (database + migrations). Docker `HEALTHCHECK` uses ready.
- Logs: one JSON line per entry on stdout (`service: identity-svc`, `correlationId`); passwords, tokens and secrets are never logged.
- Migration `010_remove_account_lockout.sql` clears legacy `locked_at` / `failed_login_count` values and writes a system audit entry for each account that was locked.

## 5. EC2 image deployment

The repository's main-only deployment workflow builds and publishes the Identity Service image and deploys it beside the Gateway. Configure these GitHub Actions production environment secrets before merging/deploying:

- `PROD_JWT_PRIVATE_KEY`: stable RS256 PKCS#8 private key. Keep it stable across deploys so existing tokens remain verifiable; multiline PEM is accepted.
- `PROD_BOOTSTRAP_ADMIN_USERNAME`: 4-50 lowercase letters, digits, or underscores.
- `PROD_BOOTSTRAP_ADMIN_PASSWORD`: at least 8 characters with uppercase, digit, and special character, per `SRS-BRL-08`.

The Identity runtime and migration URLs remain separate GitHub environment secrets (`PROD_IDENTITY_DATABASE_URL` and `PROD_IDENTITY_MIGRATION_DATABASE_URL`) and use dedicated roles on the Compose hostname `postgres`. Optionally set the GitHub Actions variable `PROD_BOOTSTRAP_ADMIN_FULL_NAME` (defaults to `Wisdom`). The bootstrap Admin is created once if none exists and must change the password at first login. The login uses the username, not the email address. The workflow only deploys on `main`; pushing a feature branch does not update EC2.
