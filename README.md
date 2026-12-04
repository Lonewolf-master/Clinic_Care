# ClinicCare — Enterprise Clinic Management Platform

**ClinicCare** is an enterprise-grade, on-premises clinic management platform built around a network of autonomous microservices. It digitises and connects the operations of healthcare facilities, from patient registration and clinical consultations to pharmacy dispensing, laboratory processing, and billing, through a unified API Gateway.

The platform runs entirely on clinic-owned infrastructure, with no cloud dependency. It also provides an offline-first Android application that enables doctors and nurses to continue essential clinical workflows without network connectivity and synchronise their data when connectivity is restored.

---

## Architecture

ClinicCare follows a microservices architecture with independently structured services, centralised API access, shared internal packages, and infrastructure-level observability.

```text
enterprise-platform/
│
├── gateway/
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
├── services/
│   ├── identity-service/             # Users, authentication & roles
│   │
│   ├── order-service/                 # Orders & Saga workflow orchestration
│   │   └── src/
│   │       ├── config/               # Environment, DB, Redis, Broker & Swagger
│   │       ├── controllers/          # Request/response handling
│   │       ├── models/               # Database schemas & queries
│   │       ├── views/                # JSON serializers & response formatters
│   │       ├── services/             # Business logic & workflows
│   │       ├── events/               # Message broker publishers & subscribers
│   │       ├── routes/               # Express routers & OpenAPI JSON endpoint
│   │       ├── docs/                 # OpenAPI YAML specifications
│   │       ├── middlewares/          # Validation & error handling
│   │       ├── utils/                # APIError, asyncHandler & helpers
│   │       ├── app.js
│   │       └── server.js             # Startup & graceful shutdown
│   │
│   └── payment-service/               # Billing & payment gateways
│       └── ...                       # Follows the standard service structure
│
├── shared/
│   ├── events-schema/                 # Shared event schemas & validators
│   └── logger/                        # Standardised Pino/Winston logging
│
├── platform/
│   ├── kubernetes/                    # Kubernetes manifests / Helm charts
│   └── observability/                 # Prometheus, Grafana & Jaeger configs
│
├── docker-compose.yml                 # Local development orchestration
├── package.json                       # Root npm workspace configuration
├── CHANGELOG.md                       # Platform-wide release history
├── .gitignore
└── README.md
```

> **Note:** Each microservice follows the same internal MVC-inspired structure, making the codebase consistent and easier to navigate across services.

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

### 2. Uniform Microservice Structure

Every microservice follows a standardised MVC-inspired folder structure.

| Layer | Responsibility |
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

This consistency allows developers to move between services without having to learn a different project structure each time.

### 3. Centralised API Documentation

API documentation is managed through OpenAPI 3.

- Each microservice exposes a raw OpenAPI JSON specification through `/api-docs.json`.
- The API Gateway aggregates these specifications.
- A single Swagger UI is served through the gateway at `/api-docs`.
- Individual microservices do not host their own Swagger UI.

This provides a unified API documentation interface for the entire platform.

### 4. Shared Internal Packages

Common functionality is maintained in reusable internal npm workspace packages.

| Package | Purpose |
|---|---|
| `events-schema` | Shared event payload schemas, types and validators. |
| `logger` | Standardised structured logging, including trace IDs. |

Services consume these packages instead of maintaining duplicated implementations.

### 5. Event-Driven Integration

Microservices communicate through a message broker using asynchronous domain events.

This approach supports:

- Loose coupling between services.
- Independent service development and deployment.
- Asynchronous business workflows.
- Event-driven communication.
- Saga-based distributed transaction orchestration where required.

### 6. Offline-First Android Application

ClinicCare includes an Android application designed for environments where network connectivity is unreliable.

The application supports:

- Local clinical data capture.
- Encrypted SQLite storage using SQLCipher.
- Offline access to supported clinical workflows.
- Synchronisation with backend services when connectivity is restored.

### 7. On-Premises Deployment

The platform is designed to operate entirely on clinic-owned infrastructure.

- No mandatory cloud services.
- Local database and message broker infrastructure.
- Containerised microservices.
- Centralised infrastructure monitoring.
- Clinic-controlled deployment and data storage.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js ≥ 18 LTS |
| Backend Framework | Express.js |
| Database | PostgreSQL / MongoDB (per service) |
| Validation | Zod / Joi |
| API Documentation | OpenAPI 3 + swagger-jsdoc |
| API Documentation UI | swagger-ui-express (Gateway only) |
| Message Broker | RabbitMQ / Redis |
| Mobile Application | Android |
| Local Mobile Database | SQLite + SQLCipher |
| Logging | Pino / Winston |
| Metrics | Prometheus |
| Monitoring & Dashboards | Grafana |
| Distributed Tracing | Jaeger |
| Containerisation | Docker |
| Local Orchestration | Docker Compose |
| Production Orchestration | Kubernetes |

---

## Core Platform Capabilities

| Capability | Description |
|---|---|
| Identity & Access Management | User authentication, authorisation and role management. |
| Patient Management | Patient registration and demographic information. |
| Clinical Management | Consultations, clinical notes and patient records. |
| Laboratory Management | Laboratory requests, processing and results. |
| Pharmacy Management | Prescriptions, dispensing and medication management. |
| Order Management | Order processing and Saga workflow orchestration. |
| Billing & Payments | Financial transactions and payment gateway integration. |
| Offline Synchronisation | Offline clinical operations and data synchronisation. |
| API Management | Centralised routing, security and API documentation. |

---

## Development Philosophy

ClinicCare is developed around the following engineering principles:

- **Modularity:** Each service owns a distinct business capability.
- **Loose coupling:** Services interact through well-defined integration contracts.
- **Consistency:** Standardised project structure and shared packages.
- **Security:** Centralised authentication, service-level authorisation and encrypted data storage.
- **Resilience:** Offline-first operations and asynchronous communication.
- **Observability:** Centralised logging, metrics and distributed tracing.
- **Maintainability:** Independently testable and deployable services.
- **Scalability:** Infrastructure designed to accommodate additional services and growing workloads.

---

## Deployment Overview

```text
                 ┌─────────────────────────┐
                 │     Android Client      │
                 │   (Offline-first App)   │
                 └────────────┬────────────┘
                              │
                              ▼
                 ┌─────────────────────────┐
                 │       API Gateway       │
                 │  JWT · Routing · Trace  │
                 │     Unified Swagger     │
                 └────────────┬────────────┘
                              │
             ┌────────────────┼────────────────┐
             ▼                ▼                ▼
      ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
      │  Identity   │ │   Clinical  │ │   Pharmacy  │
      │   Service   │ │   Service   │ │   Service   │
      └──────┬──────┘ └──────┬──────┘ └──────┬──────┘
             │               │                │
             └───────────────┼────────────────┘
                             │
                             ▼
                  ┌────────────────────┐
                  │   Message Broker   │
                  │  RabbitMQ / Redis  │
                  └────────────────────┘

       ┌───────────────────────────────────────────┐
       │       On-Premises Infrastructure          │
       │                                           │
       │  Databases · Docker · Kubernetes         │
       │  Prometheus · Grafana · Jaeger           │
       └───────────────────────────────────────────┘
```

---

## Project Status

**Architecture:** Microservices  
**Deployment Model:** On-Premises  
**Backend:** Node.js + Express.js  
**Mobile:** Offline-first Android  
**API Documentation:** Centralised Swagger UI

> ClinicCare is designed to provide a unified, reliable and maintainable digital infrastructure for modern healthcare facilities, while keeping clinical operations functional even when network connectivity is unavailable.

---

*Built with a focus on modularity, interoperability, security and operational resilience.*
