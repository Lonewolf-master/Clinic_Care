# Enterprise Platform (Node.js + Express MVC Microservices)

## Quick Start
1. From this directory, create a local environment file without overwriting an existing one:
   `cp -n .env.example .env`
2. Set non-placeholder local values in `.env`. Compose requires `INTERNAL_SERVICE_TOKEN` and `IDENTITY_INVITATION_BASE_URL`; the supplied local invitation URL is `http://localhost:8080/`. Keep secrets local and do not commit `.env`.
3. Validate Compose interpolation without printing resolved secrets:
   `docker compose --env-file .env config --quiet`
4. Start the full backend stack and PostgreSQL:
   `docker compose --env-file .env up --build`
   The Gateway listens on `http://localhost:8000`; PostgreSQL is published on loopback port `5433`. The backend Compose file does not include the frontend.
5. In a second terminal, start the frontend against that Gateway:
   ```bash
   cd ../frontend
   npm ci
   VITE_API_GATEWAY_URL=http://localhost:8000 npm run dev -- --host 127.0.0.1
   ```
   Open the Vite URL printed by the command (normally `http://localhost:5173`). The Gateway allows the local frontend origin.
6. Open the unified Swagger UI at `http://localhost:8000/api-docs/`.

The root `docker-compose.yml` is a separate frontend + standalone Gateway shell; it does not start these backend services or PostgreSQL. Do not start it alongside this full backend stack because both publish port 8000.

For host-run backend development instead, start only the local database with
`docker compose --env-file .env up -d postgres`, install workspace dependencies
from this directory with `npm ci`, then run `npm run dev:all`.
The launcher strips the `GATEWAY_` prefix when forwarding settings to the
Gateway. Ensure `.env` contains
`GATEWAY_LABORATORY_SERVICE_URL=http://localhost:3004`; add it to existing
host-run `.env` files created before this template update, then restart
`npm run dev:all`. Without this target, the Gateway intentionally omits
Laboratory routes and contract operations, even if LaboratoryService is
running separately.
LaboratoryService also requires a PHI encryption key and Identity JWKS
configuration when run on the host:

- Set `LAB_PHI_ENCRYPTION_KEY` in the local `.env` to a generated 32-byte key,
  encoded as 64 hexadecimal characters or Base64. It encrypts PHI at rest;
  preserve the key for as long as encrypted records must remain readable.
  Do not commit it or add a placeholder key to `.env.example`.
- Set `LABORATORY_JWKS_URL` to an Identity JWKS endpoint reachable from the
  host, for example `http://localhost:3002/api/v1/auth/jwks` for host-run
  Identity. `run-all.js` strips the `LABORATORY_` prefix and supplies
  `JWKS_URL` to LaboratoryService. For host-run service operation, use JWKS;
  `JWT_SECRET` is for local tests only.

Create a new microservice with `bash scripts/create-service.sh <service-name> <port>`.
Example: `bash scripts/create-service.sh order-service 3001`.

`bash ../scripts/check-compose-config.sh` (from this directory) renders the
root, enterprise-platform, and production Compose files using the checked-in
local template and synthetic production values. It validates configuration
only; it does not start containers. Pull requests run this check, and the
production workflow also renders its generated production environment before
deployment starts the remote stack.

## Running the Tests

Run every workspace test suite from this directory:

```bash
npm test
```

With the local stack running, validate the gateway/service OpenAPI contract and run the container health checks:

```bash
npm run test:contract
```

The API contract test reports route-by-route alignment between Express handlers, service OpenAPI operations, gateway prefixes, and rewrite rules.

The database-backed suites (identity, appointment, clinical, laboratory and pharmacy) use the
reachable `TEST_DATABASE_URL`, or the local default
`postgres://clinic:clinic@localhost:5433/clinic_care`. Their helpers recreate only their named
`*_test` schemas. If no server accepts connections at the selected host and port, the shared
Vitest setup in `shared/test-db` starts an embedded PostgreSQL 16 instance for the run and removes
it afterwards. CI provides PostgreSQL on `127.0.0.1:5433`.

Example explicit target:

```bash
TEST_DATABASE_URL=postgres://clinic:clinic@127.0.0.1:5433/clinic_care npm test
```

Use a disposable local test database when practical; never aim integration tests at production.
The local Compose database creates `clinic_care` only, so create dedicated test databases before
running either opt-in suite:

```bash
docker compose --env-file .env exec postgres createdb -U clinic clinic_care_patient_test
docker compose --env-file .env exec postgres createdb -U clinic clinic_care_maternity_test

PATIENT_SERVICE_TEST_DATABASE_URL=postgres://clinic:clinic@127.0.0.1:5433/clinic_care_patient_test \
  npm --workspace=services/PatientService run test:integration
MATERNITY_TEST_DATABASE_URL=postgres://clinic:clinic@127.0.0.1:5433/clinic_care_maternity_test \
  npm --workspace=services/maternity-service test
```

PatientService refuses a database name without the `_test` suffix and drops/recreates its
service schemas and `public.schema_migrations` inside that database. Maternity also requires the
suffix and applies its schema migrations there. The Maternity integration test is skipped when
its URL is unset. These suites do not automatically drop the test databases afterward; retain or
remove only the explicitly named disposable databases.
## Integration and provider status

The presence of an adapter does not mean its credentials are configured or that
external delivery has been verified.

| Integration | Current implementation | Runtime boundary |
|---|---|---|
| Brevo email (Identity) | Identity invitation and password-reset code paths call Brevo when configured. | Requires an API key and sender address. Without them, invitations return a manual activation link and password-reset delivery fails as not configured. |
| WhatsSMS SMS/WhatsApp (Identity) | Identity invitation and password-reset paths make HTTPS provider calls when configured. | Requires the provider secret; WhatsApp also requires an account ID. Provider acceptance is not proof of handset delivery. |
| Invitation delivery URL (Identity) | Optional authenticated HTTPS adapter for invitation email handoff. | Requires a separately configured URL and a token of at least 32 bytes; unset by default. |
| Patient photos | PatientService stores JPEG photos on local disk. The staff frontend also supports optional direct Cloudinary profile-image uploads. | Cloudinary requires `VITE_CLOUDINARY_CLOUD_NAME` and an unsigned upload preset. This optional frontend path is an external dependency, not a local backup. |
| Patient OTP delivery and history | OTP delivery is deliberately disabled; history categories use an explicit unavailable provider until downstream contracts are approved. | Patient OTP and recovery return unavailable; no message is silently queued. |
| Notification Service | Selected event intake is implemented, but records are in memory and delivery is `DISABLED`. | No SMS/email sender or durable notification store is active. Accepted events do not imply a message was sent. |
| Appointment events | Appointment uses its HTTP outbox for the approved Notification topics. | Unsupported topics remain `UNROUTED`; no RabbitMQ/Redis broker is configured. |
| Billing payments | No external payment gateway integration is implemented. | The Billing schema migration remains blocked pending formal approval; do not treat payment paths as available. |
| Reporting projections | Reporting reads its own projection tables. | Upstream source events are not currently consumed; unavailable dimensions remain unavailable rather than being inferred. |



# Generating a New Microservice

This guide explains how to scaffold a new, production-ready **Node.js + Express (MVC)** microservice with **OpenAPI/Swagger** support and a dedicated **`CHANGELOG.md`** using the platform generator script.

---

## Prerequisites

- **Node.js** (v18 or v20+) and **npm**
- **Bash** shell (Linux, macOS, WSL, or Git Bash on Windows)
- Ensure you are inside the `enterprise-platform/` root directory.

---

## Step 1: Run the Service Generator Script

Use the `create-service.sh` script (or the root npm shortcut) and pass the **service name** and a **unique port number**:

```bash
# Using npm script
npm run create:service <service-name> <port>

# Or directly via bash
bash scripts/create-service.sh <service-name> <port>
```

### Example
```bash
bash scripts/create-service.sh order-service 3001
```

> **Naming Convention:** Always end the service name with `-service` (e.g., `identity-service`, `order-service`, `payment-service`). The script automatically derives route names (`/api/v1/orders`) and class names (`OrderController`, `OrderService`) from this prefix.

---

## Step 2: Install Workspace Dependencies

Run `npm install` from the **root** `enterprise-platform/` directory so npm workspaces links your new microservice and its dependencies:

```bash
npm install
```

---

## Step 3: Register the Service with the API Gateway

The gateway builds proxy routes and Swagger entries from `gateway/api-gateway/src/config/services.json`; do not add per-service proxy code or Swagger dropdown entries. Register the target, raw OpenAPI location and bundled fallback, gateway-facing server prefix, and only the public route prefixes:

```json
{
  "slug": "order-service",
  "target": "http://localhost:3001",
  "openApiPath": "/docs/openapi.json",
  "openApiFile": "../../../../services/order-service/openapi/openapi.yaml",
  "swaggerServerUrl": "/api/v1",
  "routePrefixes": ["/api/v1/orders"]
}
```

If the service's internal route differs from its public prefix, set `rewritePrefixFrom` and `rewritePrefixTo`. Keep health, documentation, and service-internal routes out of `routePrefixes`. Operations that are documented but not implemented must carry `x-implementation-status: proposed`; they are excluded from `/docs/all.json`.

Run `npm run test:contract` from `enterprise-platform` to check every route declaration against its OpenAPI operation and gateway prefix/rewrite configuration.

---

## Step 4: Configure Environment & Run

1. Copy the generated `.env.example` to `.env` inside your new service:
   ```bash
   cp services/order-service/.env.example services/order-service/.env
   ```

2. Start both the **API Gateway** and your **new microservice** (in separate terminals):
   ```bash
   # Terminal 1: Start API Gateway
   npm run dev:gateway

   # Terminal 2: Start Order Service
   npm --workspace=services/order-service run dev
   ```

3. Verify your endpoints:
   - **Unified Swagger UI:** `http://localhost:8000/api-docs` (Select **Order Service** from the top-right dropdown)
   - **Gateway Health Check:** `http://localhost:8000/health/ready`
   - **Service Endpoint (via Gateway):** `GET http://localhost:8000/api/v1/orders`

---

## Generated Service Structure

Every generated microservice follows this exact MVC + Swagger blueprint:

```text
services/<service-name>/
├── src/
│   ├── config/         # Environment & swagger-jsdoc compiler
│   ├── controllers/    # (C) HTTP request/response handlers
│   ├── models/         # (M) Database schemas & queries
│   ├── views/          # (V) JSON response serializers
│   ├── services/       # Core business logic & workflows
│   ├── events/         # Message broker publishers & subscribers
│   ├── routes/         # Express routers & GET /api-docs.json
│   ├── docs/           # OpenAPI YAML endpoint & schema specs
│   ├── middlewares/    # Validation & centralized error handling
│   ├── utils/          # Async wrappers & helper functions
│   ├── app.js          # Express app setup
│   └── server.js       # Server entrypoint
├── tests/              # Unit & integration tests
├── CHANGELOG.md        # Service-specific version & release history
├── .env.example        # Environment variables template
├── Dockerfile          # Production container build
└── package.json        # Service dependencies
```

---

## Maintenance Rules

- **Update `src/docs/*.yaml`:** Document every new route or payload change in YAML so Swagger UI stays accurate.
- **Update `CHANGELOG.md`:** Log all new features, bug fixes, and breaking API changes inside `services/<service-name>/CHANGELOG.md` before merging.
- **Never Import Across Services:** Do not import files directly from another service's `src/` folder. Use REST APIs, events, or `@enterprise/*` shared packages.



