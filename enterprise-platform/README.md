# Enterprise Platform (Node.js + Express MVC Microservices)

## Quick Start
1. Copy `.env.example` to `.env` and set local credentials and secrets. One `DATABASE_URL` is shared by every runtime service; one `DATABASE_MIGRATION_URL` is shared by all migration jobs. Local Compose uses `postgres` as the host, while `npm run dev:all` translates that host to `localhost:5433`. Production CI builds both URLs from the shared runtime/migration passwords and configured database name. One `INTERNAL_SERVICE_TOKEN` is shared by internal service calls; CI supplies it from `PROD_INTERNAL_SERVICE_TOKEN`.
2. Run `npm install` at the root.
3. Start the API Gateway and all backend microservices concurrently: `npm run dev:all`
4. Open the unified Swagger UI at: `http://localhost:8000/api-docs/`
5. Create a new microservice: `bash scripts/create-service.sh <service-name> <port>`
   Example: `bash scripts/create-service.sh order-service 3001`

## Running the Tests

Run every workspace test suite from this directory:

```bash
npm test
```

The database-backed suites (identity, appointment, clinical, laboratory and pharmacy) migrate their
own test schema into a real PostgreSQL. They connect through `TEST_DATABASE_URL` when it is set and
reachable (the CI workflows provide `postgres://clinic:clinic@127.0.0.1:5433/clinic_care`); when
nothing listens there, the shared vitest setup in `shared/test-db` starts an embedded PostgreSQL 16
server for the duration of the run and removes it again afterwards, so `npm test` needs no external
database.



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

## Step 3: Wire the Service into the API Gateway

Because microservices are isolated from public traffic, you must register your new service in `gateway/api-gateway/` so clients can reach it and view its documentation in Swagger UI.

### 1. Register Swagger Docs (`gateway/api-gateway/src/config/swagger.config.js`)
Add your service's spec URL to the `urls` array so it appears in the Swagger UI dropdown:

```javascript
module.exports = {
  explorer: true,
  swaggerOptions: {
    urls: [
      { url: '/docs/order-service.json', name: 'Order Service' }, // <-- Add this line
    ],
  },
};
```

### 2. Add Proxy Routes (`gateway/api-gateway/src/routes/index.js`)
Forward both the API endpoints and the raw OpenAPI JSON spec to your microservice's port:

```javascript
// Proxy Swagger OpenAPI JSON spec
router.use(
  '/docs/order-service.json',
  createProxyMiddleware({
    target: 'http://localhost:3001',
    pathRewrite: { '^/docs/order-service.json': '/api-docs.json' },
    changeOrigin: true,
  })
);

// Proxy REST API endpoints
router.use(
  '/api/v1/orders',
  createProxyMiddleware({
    target: 'http://localhost:3001',
    changeOrigin: true,
  })
);
```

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
   - **Gateway Health Check:** `http://localhost:8000/health`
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



