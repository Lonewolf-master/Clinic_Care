# Enterprise Platform Guidelines

## Project Overview

- This is an npm-workspaces Node.js and Express platform organized as isolated gateway, microservice, and shared packages.
- Use the existing structure in `gateway/`, `services/`, and `shared/`; follow the architecture documented in `README.md`.
- Microservices communicate across service boundaries through REST APIs or shared event schemas. Never import another service's `src/` directly.

## Code Style

- Use CommonJS (`require`/`module.exports`) consistently with the existing JavaScript codebase.
- Follow the generated Express MVC layout: routes in `src/routes/`, HTTP handling in `src/controllers/`, business logic in `src/services/`, persistence or schemas in `src/models/`, and response serialization in `src/views/`.
- Use `src/middlewares/` for validation and centralized error handling, `src/utils/` for shared helpers, and `src/events/` for broker publishers and subscribers.
- Keep environment-specific values in environment variables and preserve the `.env.example` contract for generated services.
- Add no secrets or credentials to source files, examples, logs, or tests.

## Adding a Microservice

- Name services with a `-service` suffix, such as `identity-service` or `order-service`.
- Use `npm run create:service <service-name> <port>` or `bash scripts/create-service.sh <service-name> <port>` from the platform root.
- After creating a service, register its Swagger JSON and REST proxy routes in `gateway/api-gateway/src/config/swagger.config.js` and `gateway/api-gateway/src/routes/index.js`.
- Keep OpenAPI definitions under `src/docs/*.yaml` and update them for every route or payload change.
- Update `CHANGELOG.md` in the service before merging feature, fix, or breaking API changes.

## Build and Run

- Install workspace dependencies from the platform root with `npm install`.
- Start the API gateway with `npm run dev:gateway`.
- Start an individual service with `npm --workspace=services/<service-name> run dev`.
- Verify behavior through the gateway rather than assuming direct service reachability.

## API and Reliability Conventions

- Preserve versioned REST paths such as `/api/v1/<resource>`.
- Use the existing centralized error handling and async wrapper patterns instead of ad hoc error responses.
- Add or update tests alongside service behavior changes. Do not claim verification unless the relevant test or runtime check was run.
- Keep gateway changes minimal and ensure new routes proxy both service endpoints and `/api-docs.json` Swagger data when applicable.
