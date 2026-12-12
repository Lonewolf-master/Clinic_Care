# Architecture

## Components

PatientService follows an Express MVC and ports/adapters design:

1. Middleware applies security headers, correlation IDs, logging, language selection, response envelopes, body parsing, and authentication.
2. Routes compose authentication and authorization with staff JSON, patient JSON, and server-rendered page controllers.
3. Controllers translate requests/responses and choose role-appropriate projections.
4. Services implement patient lifecycle, portal authentication, offline sync, and downstream history behavior.
5. Domain modules validate/normalize values and implement identifier and lifecycle rules.
6. Models own SQL and persistence operations. PostgreSQL transactions group related patient, audit, and outbox writes.
7. Adapters provide database, photo storage, history, notification, event, and clock implementations.

## Request composition

| Interface | Mount path | Authentication |
|---|---|---|
| Health | `/health` | None |
| Staff HTML | `/staff/patients` | Staff token in the configured cookie; origin checks on page routes |
| Patient HTML | `/portal` | Public registration/login/OTP routes; patient cookie for `/me` routes |
| Staff JSON | `/api/v1/patients` | Staff Bearer token |
| Patient JSON | `/api/v1` | Public auth/OTP routes; patient Bearer token for protected portal routes |

JSON writes generally require `application/json`. Photo uploads use raw `image/jpeg` bodies, up to 2 MiB.

## Persistence and delivery

Patient data is stored in `patient_svc`; portal accounts and credentials are stored in `patient_auth_svc`. The registration/update paths write outbox records in the same transaction as the patient change. A background publisher drains pending records, retries failures, and marks exhausted events DEAD.

The publisher uses an HTTP outbox adapter, but no PatientService consumers are approved. Events therefore transition to `UNROUTED`, not a success-shaped published state. See [events](../03-interfaces/events.md) and [integrations](../03-interfaces/integrations.md).

## Key code locations

- Composition: `src/app.js`, `src/server.js`
- Domain rules: `src/domain/`
- Services: `src/services/`
- Persistence: `src/models/`, `migrations/`
- Routes/controllers: `src/routes/`, `src/controllers/`
- Runtime views: `src/views/`
