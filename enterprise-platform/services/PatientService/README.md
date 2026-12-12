# ClinicCare Patient Service

This service owns patient identity and the patient portal login. It listens on port **8002**. It uses Node.js ES modules, Express, PostgreSQL, and EJS pages.

## Run locally

1. Use Node.js 22 or newer and copy `.env.example` to `.env`.
2. Replace the three example secrets with different random secrets of at least 32 bytes.
3. Start the local database with `docker compose up -d --wait`.
4. Run `npm ci`, then `npm run migrate`.
5. Start with `npm run dev`. The service listens at `http://localhost:8002`.
6. `npm test` runs deterministic in-memory unit, API, view, and security tests; these do not require PostgreSQL.

## Health probes

`GET /health/live` reports process liveness. `GET /health/ready` runs a database
connectivity query and returns 503 when PostgreSQL is unavailable. Both are
unauthenticated; `/health` remains a backward-compatible liveness alias.

The database role used by a deployed service should have only the permissions it needs. Per-service roles must be configured by the database/Neon operator, not by these migrations.

## Request flow

For staff registration from a page, the browser sends a form to a staff route. The route checks the page origin and staff cookie, then the controller calls the patient service. The service validates fields, checks for possible duplicates, allocates a clinic ID, and writes the patient, access audit, and outbox event in one transaction through the models. The controller redirects to a detail page, whose EJS template receives a role-filtered patient projection.

The JSON API follows the same path but uses a staff Bearer token and returns a JSON envelope. The API and page controllers share the same service rules.

## MVC map

| Feature | Model | Service | Controller / route | View |
|---|---|---|---|---|
| Staff registry | `src/models/patient.model.js` | `src/services/patient.service.js` | `staff.controller.js`, `staff.routes.js` | JSON |
| Staff pages | Same patient models | Same patient service | `staffViews.controller.js`, `staffViews.routes.js` | `src/views/staff/patients/` |
| Offline sync | `offlineRegistration` model in `src/models/index.js` | `offlineRegistration.service.js` | Staff controller and route | JSON |
| History | Downstream `HistoryProvider` port | `history.service.js` | Staff controller and route | `history.ejs` |
| Portal | `patient_auth_svc` models in `src/models/index.js` | `patientPortal.service.js` | Portal controllers and routes | `src/views/portal/` |

Models contain SQL, services contain business rules, controllers translate HTTP requests and responses, and templates only render escaped values.

## Dependencies

Versions are exact-pinned in `package.json`:

| Package | Version | Purpose |
|---|---:|---|
| `express` | 4.22.3 | HTTP server and routing |
| `pg` | 8.23.1 | Local PostgreSQL driver |
| `@neondatabase/serverless` | 1.2.2 | Optional Neon database driver |
| `zod` | 4.6.7 | Input validation |
| `jsonwebtoken` | 9.0.3 | Staff and patient JWTs |
| `bcryptjs` | 3.0.3 | Patient password hashing |
| `ejs` | 7.0.2 | Server-rendered views |
| `helmet` | 7.2.0 | HTTP security headers |
| `pino` | 10.4.0 | Redacted structured logging |
| `vitest` | 5.1.2 | Test runner |
| `@vitest/coverage-v8` | 5.1.2 | Coverage provider |
| `supertest` | 7.3.2 | HTTP tests |

## Migrations and tests

`npm run migrate` applies numbered SQL files once. `npm run test:integration` is intended for a dedicated PostgreSQL database whose name ends in `_test`; it must never be pointed at a production database. Performance data is synthetic and can be created with `npm run seed:perf`.

## Open operational items

Views are intentionally inside this service per the requested MVC design. History categories without a configured downstream provider are explicitly reported as unavailable; OTP delivery is disabled until provider/content approval; and outbox events without an approved consumer are marked `UNROUTED`. The interim event transport is HTTP, while asynchronous broker selection and Neon/on-premises deployment decisions remain external. See `docs/06-decisions/open-decisions.md`.
