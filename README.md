ClinicCare

An enterprise on-premises clinic management platform built as a network of autonomous microservices. ClinicCare digitises and connects every department of a healthcare facility — from patient registration and clinical consultation to pharmacy dispensing, laboratory processing, and billing — through a single API gateway.

The platform runs entirely on clinic infrastructure with no cloud dependency, and ships an offline-first Android client so doctors and nurses can keep working without network connectivity.

Architecture
enterprise-platform/
├── gateway/                          # Edge layer & single public entry point
│   └── api-gateway/
│       ├── config/                   # Proxy targets & unified Swagger UI config
│       ├── middlewares/              # JWT verification, rate-limiting & trace IDs
│       ├── routes/                   # Proxy rules & GET /api-docs
│       ├── app.js                    # Express gateway initialisation
│       ├── server.js                 # Gateway server startup
│       ├── .env.example
│       ├── Dockerfile
│       └── package.json              # Includes swagger-ui-express
│
├── services/                         # Autonomous microservices (identical layout)
│   ├── identity-service/             # Users, authentication & roles
│   ├── order-service/                # Orders & Saga workflow orchestration
│   │   ├── src/
│   │   │   ├── config/               # Env vars, DB, Redis, Broker & swagger-jsdoc
│   │   │   ├── controllers/          # Handles req/res, delegates to services
│   │   │   ├── models/               # Database schemas & queries (Prisma/Mongoose)
│   │   │   ├── views/                # JSON response serializers & error formatters
│   │   │   ├── services/             # Core business logic & cross-service workflows
│   │   │   ├── events/               # Message broker publishers & subscribers
│   │   │   ├── routes/               # Express routers + GET /api-docs.json
│   │   │   ├── docs/                 # OpenAPI YAML files
│   │   │   ├── middlewares/          # Payload validation (Zod/Joi) & error handler
│   │   │   ├── utils/                # APIError class, asyncHandler & helpers
│   │   │   ├── app.js
│   │   │   └── server.js             # Service startup & graceful shutdown
│   │   ├── tests/
│   │   ├── .env.example
│   │   ├── Dockerfile
│   │   └── package.json              # No swagger-ui-express
│   └── payment-service/              # Billing & payment gateways (same layout)
│
├── shared/                           # Internal npm workspace packages
│   ├── events-schema/                # Shared event payload schemas & validators
│   └── logger/                       # Standardised Pino/Winston logger with trace IDs
│
├── platform/                         # DevOps, deployment & observability
│   ├── kubernetes/                   # K8s manifests or Helm charts
│   └── observability/                # Prometheus, Grafana & Jaeger tracing configs
│
├── docker-compose.yml                # Local orchestration (gateway, services, DBs, broker)
├── package.json                      # Root workspace scripts (lint, test, changesets)
├── CHANGELOG.md                      # Platform-wide milestones & releases
├── .gitignore
└── README.md                         # Architecture overview & quick-start guide
Design Principles
Single entry point — all client traffic passes through the API gateway, which handles JWT verification, rate-limiting, and serves the unified Swagger UI
Uniform service layout — every microservice follows the same MVC folder structure so any developer can navigate any service immediately
Swagger UI in gateway only — services expose /api-docs.json (raw OpenAPI JSON); the rendered UI lives in the gateway, never duplicated per service
Shared packages — events-schema and logger are internal npm workspace packages consumed by all services, never copy-pasted
Event-driven integration — services communicate through a message broker, not direct HTTP calls between services
Offline-first Android client — clinical data entry works without connectivity and syncs when the network is restored
On-premises only — no cloud dependency; designed for clinic-owned infrastructure
Tech Stack
Layer	Technology
Runtime	Node.js ≥ 18 LTS
Framework	Express.js
Database	PostgreSQL / MongoDB (per service)
Validation	Zod / Joi
API Docs	OpenAPI 3 + swagger-jsdoc
Broker	RabbitMQ / Redis
Mobile	Android (offline-first, SQLite + SQLCipher)
Observability	Prometheus · Grafana · Jaeger
Deployment	Docker Compose (local) · Kubernetes (production)
