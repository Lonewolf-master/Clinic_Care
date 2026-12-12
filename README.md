# ClinicCare — Enterprise Clinic Management Platform

**ClinicCare** is a clinic-management platform repository containing a React staff frontend, an API Gateway, and Node.js services for identity, patient management, appointments, clinical workflows, laboratory, maternity, pharmacy, billing, reporting, and notifications. The services expose varying levels of implemented functionality; check their OpenAPI contracts, service READMEs, and the open-decision register before treating a capability as ready for use.

The repository does not contain an Android application or a complete offline-first client. The platform can run locally with Docker Compose, while optional integrations such as email, SMS/WhatsApp, and profile-image uploads may use external providers when configured.

---

## Architecture

ClinicCare follows a microservices architecture with independently structured services and centralised API access.

```text
ClinicCare/
│
├── enterprise-platform/
│   ├── gateway/api-gateway/            # Gateway routes and unified OpenAPI
│   ├── services/                       # Identity, Patient, Appointment, Clinical,
│   │                                   # Laboratory, Maternity, Pharmacy, Billing,
│   │                                   # Reporting, and Notification services
│   ├── shared/                         # Shared packages and test database bootstrap
│   └── docker-compose.yml              # Local backend services and PostgreSQL
├── frontend/                           # React/Vite staff frontend and API reference
├── scripts/                            # Compose validation and deployment helpers
├── docker-compose.yml                  # Separate frontend + Gateway development shell
├── CHANGELOG.md
└── README.md
```

> **Note:** Service structures vary. Use each service's own README, source, and OpenAPI contract rather than assuming every service follows an identical MVC layout.

---

## Architecture Principles

### 1. Single Entry Point

All client-facing requests pass through a central API Gateway.

The gateway is responsible for:

- JWT verification and authentication.
- Rate limiting.
- Request routing and reverse proxying.
- Request tracing and correlation IDs.
- Unified API documentation through Swagger UI.

Individual services are not exposed directly to external clients.

### 2. Shared Service Conventions

Services reuse some platform conventions, but their internal folder structures
vary and are not uniformly MVC-based.

| Common layer | Responsibility when present |
|---|---|
| Controllers | Handle incoming HTTP requests and responses. |
| Services | Implement business logic and workflows. |
| Models | Manage database schemas and data access. |
| Views | Format API responses and serialise data. |
| Routes | Define HTTP endpoints. |
| Middlewares | Handle validation, authentication and errors. |
| Events | Publish and consume domain events. |
| Config | Manage environment variables and infrastructure connections. |
| Docs | Maintain OpenAPI specifications. |
| Utils | Provide reusable helpers and utilities. |

The services use shared conventions and workspace tooling, but their internal structures are service-specific.

### 3. Centralised API Documentation

API documentation is managed through OpenAPI 3.

- Each microservice exposes its raw OpenAPI specification at the service-specific location registered in `enterprise-platform/gateway/api-gateway/src/config/services.json`.
- The API Gateway publishes implemented operations under configured public route prefixes in `/docs/all.json`; operations marked `x-implementation-status: proposed` remain in their service specification but are not advertised as available through the gateway.
- The unified Swagger UI is served through the gateway at `/api-docs`.

This provides a unified API documentation interface for the entire platform.

### 4. Shared Internal Packages

Common functionality is maintained in reusable internal npm workspace packages.

| Package | Purpose |
|---|---|
| `events-schema` | Shared event payload schemas, types and validators. |
| `logger` | Standardised structured logging, including trace IDs. |
| `test-db` | Shared PostgreSQL bootstrap for database-backed test suites. |

Services consume these packages instead of maintaining duplicated implementations.

### 5. Event-Driven Integration

Event integration is limited and transport-specific. Appointment uses an HTTP outbox for its approved Notification event topics; unsupported event topics remain `UNROUTED`. Notification records accepted events in memory with delivery disabled. No RabbitMQ or Redis broker is configured as a platform runtime dependency.

### 6. Offline and mobile scope

There is no Android Gradle project or Android manifest in this repository. PatientService has limited offline-registration API support, but a complete offline client, encrypted mobile database, and general-purpose synchronization workflow are not delivered here.

### 7. On-Premises Deployment

The repository includes local Docker Compose configurations, but this alone does not establish a production on-premises deployment. Optional external integrations include Brevo, WhatsSMS, and Cloudinary; review the enterprise-platform integration status before enabling them.

---

## Technology Stack

| Layer | Technology currently present |
|---|---|
| Backend runtime | Node.js and Express.js services |
| Frontend | React, TypeScript, and Vite |
| Database | PostgreSQL for the documented local backend stack |
| API contracts | OpenAPI 3; Gateway serves the unified contract and Swagger UI |
| Integration | HTTP APIs and selected HTTP outbox/event adapters; no configured message broker |
| Containerisation | Docker and Docker Compose |
| Optional providers | Brevo, WhatsSMS, and Cloudinary when configured |

## Compose Configuration Validation

From the repository root, run `bash scripts/check-compose-config.sh` to validate
the local, enterprise-platform, and production Compose configurations without
starting containers or printing resolved environment values. The root
`docker-compose.yml` starts a separate frontend and standalone Gateway shell; it
does not start the backend services or PostgreSQL. For the full local backend,
follow the non-destructive setup and commands in the
[enterprise platform quick start](enterprise-platform/README.md), then start
the frontend with its Gateway URL:

```bash
# From the repository root
cd enterprise-platform
cp -n .env.example .env
# Set non-placeholder INTERNAL_SERVICE_TOKEN and IDENTITY_INVITATION_BASE_URL
# values in .env; keep that file local and untracked.
docker compose --env-file .env config --quiet
docker compose --env-file .env up --build

# In a second terminal, from the repository root
cd frontend
npm ci
VITE_API_GATEWAY_URL=http://localhost:8000 npm run dev -- --host 127.0.0.1
```

The full backend Compose file requires `INTERNAL_SERVICE_TOKEN` and
`IDENTITY_INVITATION_BASE_URL` to be set. The example uses
`http://localhost:8080/` for the invitation base URL; replace it if the staff
frontend is served elsewhere. PostgreSQL uses loopback port 5433, the Gateway
uses port 8000, and the Vite frontend normally uses port 5173. This configuration
is a local startup path, not evidence of production deployment or readiness.

---

## Core Platform Capabilities

| Capability | Description |
|---|---|
| Identity & Access Management | User authentication, authorisation and role management. |
| Patient Management | Patient registration and demographic information. |
| Clinical Management | Clinical service and frontend workflows are present; review its contract and decisions before use. |
| Laboratory Management | Laboratory requests, processing and results. |
| Pharmacy Management | Prescriptions, dispensing and medication management. |
| Billing & Payments | Billing endpoints exist, but the initial Billing schema remains unapproved and unapplied. No payment gateway integration is claimed. |
| Offline Synchronisation | Limited PatientService offline-registration API support; no complete offline mobile client. |
| API Management | Centralised routing, security and API documentation. |

---

## Development Philosophy

ClinicCare is developed around the following engineering principles:

- **Modularity:** Each service owns a distinct business capability.
- **Loose coupling:** Services interact through well-defined integration contracts.
- **Consistency:** Shared tooling and conventions with service-specific structure.
- **Security:** Gateway and service-level controls vary by API; consult each service's security documentation.
- **Resilience:** Service health and integration behavior are documented per service; no platform-wide offline-first or message-broker guarantee is made.
- **Observability:** Services provide varying logs and correlation support; no centralized metrics or distributed tracing stack is configured.
- **Maintainability:** Independently testable and deployable services.
- **Scalability:** Infrastructure designed to accommodate additional services and growing workloads.

---

## Deployment Overview

```text
Browser -> React frontend -> API Gateway -> configured backend services -> PostgreSQL

Selected Identity flows can call optional external messaging providers. The
frontend can use Cloudinary for configured profile-image uploads. Event delivery
is limited to the HTTP integrations documented by the relevant services.
```

---

## Project Status

**Architecture:** Microservices  
**Deployment Model:** Local Compose configuration is provided; production topology and optional provider dependencies are deployment-specific.
**Backend:** Node.js + Express.js  
**Mobile:** No Android project; limited offline-registration API support
**API Documentation:** Centralised Swagger UI

> This repository documents the current implementation and its open decisions; it does not claim that every described clinic workflow or integration is production-ready.

---

*Built with a focus on modularity, interoperability, security and operational resilience.*
