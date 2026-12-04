# Agent Instructions — ClinicCare Backend

You are working in the ClinicCare backend monorepo for Santé Plus Polyclinic. These instructions apply to AI agents and human contributors. Read this file before inspecting, designing, implementing, reviewing or changing backend code.

The goal is a secure, maintainable, independently testable backend whose behaviour is traceable to approved ClinicCare requirements. Patient safety, data integrity, privacy and auditability take priority over implementation speed.

## 1. Product source of truth and requirement traceability

1. Treat the approved ClinicCare Functional Requirements Specification (FRS), Software Requirements Specification (SRS), formally approved change requests and recorded Product Owner decisions as the product source of truth.
2. Preserve source requirement identifiers in relevant code comments, automated tests, OpenAPI descriptions, technical documentation and change summaries. Examples include `FR-PAT-*`, `FR-APT-*`, `SRS-INT-*` and `NFR-*`.
3. For each implemented feature, make the relationship clear between its source requirement(s), owning service, API/event contract, data changes, tests and documentation. Do not invent replacement requirement IDs. When a consolidated specification introduces a new identifier, retain its source-ID traceability as documented by the approved specification.
4. Do not silently fill gaps, reconcile conflicting FRS/SRS statements, or convert a proposal into an approved requirement. Record the issue in root `docs/open-decisions.md`, identify the affected requirement IDs and behaviour, and do not implement the disputed behaviour until the authorised Product Owner / Architect confirms it.
5. Distinguish clearly between **approved requirement**, **approved design decision**, **proposed implementation**, and **unresolved decision**. The presence of a route, field, enum or example in a scaffold does not make it an approved product requirement.
6. Neon-hosted PostgreSQL is the selected database platform (ADR-0001; OD-03 resolved). The event-broker technology remains open under `OD-08`. Cloud-only Neon availability conflicts with the source offline-operation constraint; do not claim offline core availability until OD-04 is resolved.
7. The project specifies Node.js 18 LTS or later (`SRS-DEP-03`). Express.js and JavaScript ESM in this scaffold are implementation choices, not product requirements. Do not replace the agreed stack or add major infrastructure dependencies without recording the rationale and obtaining required approval.
8. Do not make up performance, availability, retention, legal/compliance, business-hours or recovery targets. Use approved NFRs and decisions; record missing targets as open decisions.

## 2. Microservice boundaries and ownership

1. Implement a business capability only in the owning service listed in `docs/service-catalog.md`.
2. Each microservice is the exclusive owner of its domain entities and database. Never query, join, read or write another service's database directly.
3. Use logical cross-service IDs and published APIs or versioned events. Do not create cross-service physical foreign keys or shared-table dependencies.
4. Each service must expose only the data and operations required by its approved contracts. Do not duplicate another service's business rules or make one service the hidden owner of another service's records.
5. Reporting is a read-optimised, event-derived store and must not mutate source-service data.
6. The API Gateway is the client entry point. It routes requests and applies edge-level authentication, authorisation and traffic controls. Domain authorisation and business rules must also be enforced in the receiving service; a direct service route must not become a security bypass.
7. Avoid circular service dependencies and chains of synchronous calls. Keep service responsibilities explicit and document dependencies in the relevant architecture files.

## 3. MVC architecture and code organisation

For every business feature, maintain this direction of dependency:

`Route -> Middleware / Validator -> Controller -> Application Service -> Repository -> Model / Database`

- **Routes:** declare paths and middleware only. Do not put domain rules or SQL in route files.
- **Middleware:** handle cross-cutting HTTP concerns such as authentication, authorisation, request IDs, rate limits and error forwarding.
- **Validators:** validate request shape, types, formats, lengths, ranges, enum membership and required fields. Validation does not replace business-rule validation in the service layer.
- **Controllers:** translate HTTP input into application-service calls and map results to HTTP responses. Keep controllers thin; do not implement business rules or direct persistence here.
- **Application services:** implement use cases, domain rules, orchestration and transaction boundaries. They must not depend on Express request/response objects.
- **Repositories:** isolate persistence and query construction. Use only the owning service's database and parameterised queries.
- **Models:** define domain entities, persistence mapping and entity-level invariants where appropriate. Do not put HTTP logic in models.
- **Views:** this is a JSON API; do not add server-rendered HTML views. If a service needs a presentation template (for example, notification content), put it in `src/views/` and treat it as a message/template, not a browser page.
- **Events:** publish and consume versioned event contracts. Consumers must be idempotent.

Do not bypass a layer merely to save lines of code. Reuse a layer only where it has a clear responsibility; avoid unnecessary abstractions and generic frameworks that obscure the use case.

## 4. Domain logic, validation and data integrity

1. Business rules must be enforced on the server in the owning application service and, where appropriate, reinforced with database constraints. Never trust frontend validation, a client-supplied role, a hidden field, or a value merely because it appears in a request schema.
2. Validate both syntax and meaning. A well-formed UUID can still refer to a patient the caller is not allowed to access; a valid date can still violate the approved appointment rule.
3. Use database transactions for multi-step changes that must succeed or fail together. Keep transactions short and do not call slow external services while holding database locks.
4. Protect against concurrent requests and race conditions. Use appropriate unique/check constraints, transactions, row locking or optimistic version checks. A prior read followed by an unprotected write is not sufficient for rules such as “no duplicate” or “only one active allocation”.
5. Enforce uniqueness and state invariants in the database where possible, and translate constraint conflicts into documented domain/API errors. Do not rely only on application-level pre-checks.
6. Use explicit state machines for workflows. Define allowed transitions, reject invalid or repeated transitions safely, and retain the required history/audit record. Do not silently move records backwards or skip required states.
7. Avoid destructive updates to clinical, financial or operational history. Use the approved correction, amendment, cancellation, reversal or void workflow; retain who changed what and when. Never overwrite a signed/final clinical record or erase history unless an approved requirement explicitly defines the operation.
8. Make retryable create, payment, dispensing, synchronisation and event-consumer operations idempotent where applicable. Use a documented idempotency key or natural business key and persist the result needed to recognise a replay.
9. Treat all user-controlled strings as untrusted. Enforce length/range limits, normalise only where the requirements allow it, and reject unexpected fields or enum values according to the API contract.
10. Do not silently invent default values, identifiers, statuses, priority rules, queue sequences, rounding rules or fallback behaviour. Derive them from approved requirements or log an open decision.
11. Use decimal-safe representations and documented rounding rules for money. Do not use JavaScript floating-point arithmetic for authoritative financial calculations.
12. Keep timestamps in UTC/ISO 8601 for storage and API exchange unless a source requirement specifies a date-only value or local time. Use the clinic's configured timezone only for user-facing scheduling and calendar rules. Be explicit about `DATE` versus timestamp semantics and daylight-saving/timezone handling where relevant.
13. Do not hard-delete patient, clinical, payment, audit or other regulated business records unless the approved retention and deletion policy explicitly permits it. Do not invent a retention period.

### 4.1 ClinicCare workflow safeguards

The following are engineering safeguards for implementing approved ClinicCare workflows; they do not create new product scope, statuses, fields or permissions. The approved FRS/SRS and open decisions remain authoritative.

- **Patient management:** protect patient identity and demographic integrity; apply the approved patient matching/duplicate rules; audit material demographic and record changes; do not merge, delete or reassign patient records without the approved workflow and permissions.
- **Appointments and queues:** enforce approved doctor/time conflict rules safely under concurrent booking; implement queue and appointment states as explicit transition rules; make check-in, queue-number allocation and status changes safe under retries and simultaneous users. Do not invent queue reset, ordering or offline allocation policies where the sources are unresolved.
- **Clinical records:** preserve encounter and clinical-history traceability; corrections to signed or final records must use the approved amendment process rather than an untracked overwrite.
- **Billing and payments:** prevent duplicate charges, payment postings and refunds on retries; verify provider callbacks and reconcile external payment references; enforce approved payment-state transitions and keep an auditable record.
- **Pharmacy:** protect stock integrity during simultaneous dispensing/receiving; use atomic stock updates and enforce approved quantity, batch, expiry and dispensing rules. Never allow negative stock or bypass a restriction unless an approved requirement explicitly allows it.
- **Laboratory:** enforce approved order, sample, result-validation and release states; restrict result release to authorised roles and audit release/correction actions.
- **Maternity and other sensitive modules:** apply the approved role and patient-scope restrictions to sensitive records; do not expose sensitive information through broad search, reports, logs or events.
- **Notifications:** send only approved, minimal logistical information; do not put diagnoses, test results, prescriptions or other PHI in SMS/email unless a formal approved requirement and privacy decision explicitly permit it.
- **Reporting:** treat source-service data as read-only; document data freshness and event-derived limitations rather than implying that a report is transactionally current.
- **Sync:** preserve source record identity, idempotency and conflict history. Never resolve conflicting clinical data using a destructive last-write-wins merge unless explicitly approved.

## 5. Database design, migrations and Neon PostgreSQL

1. Use the service-specific Neon pooled PostgreSQL connection URI from `DATABASE_URL`; retain `sslmode=require`. Never log, print or commit a connection URI.
2. Each data-owning service must use its own database and least-privilege database role. Do not reuse another service's credentials or connect across service databases.
3. All schema changes must be version-controlled migration files in the owning service's migration location/convention. Use the repository's approved migration tooling; do not introduce a new migration framework without approval.
4. Do not modify production schemas manually and do not rely on `sequelize.sync()`, ORM auto-sync or application-startup schema mutation. Migrations must be reviewed and run as a controlled deployment step.
5. Every migration must be repeat-safe where feasible, have a clear purpose, consider existing data, include deployment-order notes and provide a rollback or documented forward-recovery plan. Never claim that a migration is reversible unless the down migration is safe and tested.
6. Prefer backwards-compatible **expand → migrate → contract** changes: add compatible schema first, deploy code that can handle old/new shape, backfill safely, then remove obsolete schema in a later approved deployment. Do not combine a destructive column/table removal with the first code change that stops using it.
7. Define primary keys, appropriate foreign keys within the same service database, `NOT NULL`, `UNIQUE`, `CHECK` constraints and indexes according to the domain. Do not add indexes indiscriminately; verify query patterns and migration cost.
8. Use parameterised SQL for all values. Never construct SQL by concatenating user input, identifiers or filter values. Dynamic identifiers (such as sort columns) must come from a strict allowlist.
9. Use bounded, configurable connection pools. Handle connection errors and pool exhaustion safely; do not create a new pool per request.
10. Liveness must not depend on Neon. Readiness must perform a safe database connectivity check and report not-ready when a required dependency is unavailable. Do not claim the service is database-ready before persistence is implemented.
11. Use transactions for data changes that form one business operation. Use concurrency controls and database constraints for uniqueness, inventory and workflow state invariants.
12. Avoid N+1 queries and unbounded collection reads. Add pagination and appropriate query limits; review query plans for expensive/high-volume paths.
13. Do not log SQL parameters that may contain patient, clinical, credential or payment data. Never return raw database errors to API clients.
14. Neon is cloud-hosted. Do not claim core workflows continue during clinic internet outages while Neon is the only authoritative database. Track this as critical under OD-04 until an approved local persistence/failover approach or scope change exists.

## 6. Security, privacy and access control

1. Authenticate protected requests with JWT according to the Identity Service contract. Enforce authorisation at both the API Gateway and every receiving service. Never trust a client-supplied role, user ID or patient scope without verifying it against the authenticated principal and approved policy.
2. Apply least privilege and deny by default. Check permissions at the resource/action level, including patient ownership/scope, doctor/department assignment and sensitive-result access where defined. A role name alone may not be sufficient.
3. Keep emergency-access/break-glass policy unresolved until formally specified. Do not invent elevated access or bypass logic.
4. Validate and sanitise untrusted input according to context. Use parameterised SQL, safe output encoding in any generated content, and allowlists for dynamic query fields.
5. Apply rate limiting and abuse protection at the Gateway and, where direct internal access is possible, at the service. Define stricter limits for login, OTP, search, export and other sensitive/high-cost actions according to approved operational policy. Do not invent a numeric limit if none is approved; record it as an operational decision.
6. Apply request-body size limits, upload size/type limits and safe file naming/storage if uploads are implemented. Store uploaded files outside executable/public paths, validate actual content rather than trusting the extension or MIME header, and scan files where the approved deployment provides scanning. Do not expose arbitrary filesystem paths.
7. Configure CORS with an explicit environment-specific allowlist. Do not use wildcard origins with credentialed requests. Implement CSRF protection when browser credentials are cookie-based; bearer-token-only APIs still require correct CORS and token handling.
8. Use HTTPS/TLS for network traffic. Internal mutual TLS remains subject to architecture approval. PHI encryption at rest and exact key-management choices must follow approved security decisions; never claim encryption is enabled unless verified in the deployed configuration.
9. Never commit `.env` files, secrets, credentials, signing keys, private certificates, production dumps or real patient data. Use environment/secret-manager configuration. Rotate compromised secrets and do not place secrets in source, logs, images or OpenAPI examples.
10. Keep PHI/PII out of logs, telemetry, event payloads, error messages and URLs unless essential and explicitly permitted. Prefer opaque record IDs, redaction and data minimisation. Do not log request/response bodies by default.
11. Audit significant patient-data reads/writes, record changes, exports, authentication/security-sensitive actions and privileged access according to approved requirements. Audit records must be append-only and must identify actor, action, target, time and correlation context without copying unnecessary PHI.
12. Use synthetic or properly anonymised data in development, demos, screenshots, fixtures and QA. Never copy production patient data into local environments.
13. Follow the clinic's approved privacy, retention, access-request and incident procedures. If these policies are not supplied, record the gap as an open decision instead of inventing legal or retention rules.
14. Return generic, safe error messages to clients. Do not expose stack traces, SQL errors, secrets, internal hostnames, filesystem paths, tokens, PII or PHI.

## 7. API-first development and mandatory Swagger documentation

These rules apply to **every HTTP endpoint in every microservice**, including internal endpoints, health endpoints, administrative endpoints and endpoints exposed through the API Gateway.

### 7.1 Contract-first rule — no undocumented API

1. Before implementing an endpoint, define or update its operation in the owning service's `openapi/openapi.yaml` (OpenAPI 3.0.3). Treat this YAML file as the canonical, version-controlled API contract.
2. Do not implement an undocumented route. Do not mark a feature complete while its OpenAPI operation is missing, incomplete or inconsistent with the running code.
3. Every operation must have a unique, stable `operationId`, a tag, a short `summary`, and a complete `description` that explains in plain language **what the endpoint does, why it exists, who may call it, what it changes or returns, and any side effects**.
4. Include relevant ClinicCare requirement IDs (`FR-*`, `NFR-*`, `SRS-*`, `INT-*`), the owning service and source decision status in the operation description or `x-` extensions. Do not treat a proposed endpoint as approved merely because it is present in OpenAPI.
5. Use `/api/v1/...` for public REST endpoints. Breaking changes require a new API version and a documented migration note.
6. The API Gateway and the receiving service must enforce authentication and authorisation. A direct service route must not become a security bypass.

### 7.2 Required documentation for every OpenAPI operation

Every operation must document all applicable items below. If an item does not apply, say so explicitly rather than leaving ambiguity.

- **Purpose and behaviour:** the use case, business action, side effects, and whether the operation is read-only or changes state.
- **Actor and permissions:** allowed RBAC role(s), ownership checks, and any patient/doctor/department scope restrictions.
- **Preconditions/dependencies:** required patient, appointment, encounter, status, configuration or external-provider state.
- **Path/query/header parameters:** names, types, formats, whether required, defaults, examples and validation constraints.
- **Request body:** content type, schema, required vs optional fields, enum values, length/range limits, nullability, examples and field-level validation.
- **Success response:** exact HTTP code, response envelope, schema, field meanings and a realistic synthetic example.
- **Failure responses:** every expected status and standard error code (at least the applicable 400/401/403/404/409/422/500/503/504 set), with field errors where relevant. Do not document a success response for a route that still returns 501.
- **Pagination/filtering/sorting:** document cursor or page strategy, limits, sort fields, allowed filter values and defaults whenever collections are returned.
- **Idempotency/concurrency:** document `Idempotency-Key`, retry behaviour, duplicate handling, optimistic concurrency/version rules and replay results wherever applicable.
- **Events/integrations:** events emitted/consumed, timing, delivery assumptions and external-provider calls caused by the operation.
- **Examples:** provide copyable request and response examples with synthetic values. Never use real patient, staff, credential or payment data.

### 7.3 Living API reference for backend users

1. Every service must publish its OpenAPI contract as JSON at `GET /docs/openapi.json` and a Swagger UI at `GET /docs` when `API_DOCS_ENABLED=true`.
2. Swagger UI must load the same YAML contract used by the service; never maintain a separate manually edited Swagger document.
3. Enable **Try it out** so a backend developer, QA engineer or integrator can call the endpoint directly from the browser without a frontend application.
4. Configure the `bearerAuth` HTTP bearer/JWT security scheme and the Swagger UI **Authorize** workflow for protected endpoints. The developer obtains a token from the Identity Service login endpoint and pastes it into Authorize; Swagger UI must send `Authorization: Bearer <token>`.
5. Keep health/readiness endpoints documented but unauthenticated only if the approved health policy says they are public. All other operations must declare their security requirement explicitly (inherit global security or override with `security: []` only when approved).
6. Provide a server URL that allows Try it out to call the same service hosting the documentation. In local Docker development, each service is bound to its own `127.0.0.1` port; the API Gateway has its own port.
7. Enable docs by default only in local development. Set `API_DOCS_ENABLED=false` in production. If a staging or production environment needs docs, protect the docs routes behind an approved developer/admin access policy; never expose internal service maps or sensitive schemas publicly.
8. Every API must also have a human-readable summary in `services/<service>/docs/api.md`, including a link to `/docs`, the endpoint's purpose, example workflow and any known contract gaps.

### 7.4 Implementation and documentation must stay in sync

When creating, modifying or deleting an endpoint, update these items in the same change:

1. `src/routes/` — route registration and middleware.
2. `src/validators/` — input validation.
3. `src/controllers/` — HTTP request/response adapter.
4. `src/services/` — business behaviour.
5. `src/repositories/` and `src/models/` — persistence/domain implementation where required.
6. `openapi/openapi.yaml` — complete request/response contract and examples.
7. Relevant service documentation, including `docs/api.md`, `docs/workflows.md`, `docs/data-model.md`, `docs/events.md` and `docs/security.md`.
8. `services/<service>/CHANGELOG.md` — mandatory entry for every service-level change; include API / schema / migration / config impacts as applicable. Update root `CHANGELOG.md` too for repository-wide changes.

The OpenAPI contract and implementation must agree on path, HTTP method, required fields, status codes, response envelope, error codes, authentication, RBAC and business rules. Do not change code only and promise to update Swagger later.

### 7.5 Developer self-service testability — frontend is not a dependency

A backend feature is not considered demonstrable until a backend user can exercise it without the frontend:

1. Start the service and its declared dependencies using the documented local run / Docker Compose instructions.
2. Open `http://localhost:<service-port>/docs`.
3. Authenticate through the documented Identity Service flow, then use **Authorize** for the JWT if the endpoint is protected.
4. Use Swagger UI **Try it out** with synthetic request bodies and documented prerequisites.
5. Inspect the actual HTTP status, response envelope, headers and returned payload directly in Swagger UI.
6. Provide a documented sequence for prerequisite data (for example: create/find patient → create appointment → check in → change queue state). Do not require the frontend to create prerequisite records.
7. Provide equivalent cURL examples for important workflows in `docs/api.md` so calls can also be run from a terminal or API client.
8. Clearly label placeholders and unimplemented routes. A placeholder returning 501 is not a successful implementation or a valid acceptance demonstration.

Swagger Try it out and cURL are interactive developer tools, not a replacement for automated tests or QA acceptance scenarios.

### 7.6 API response and transport standards

- Use the success envelope in `docs/api-standards.md`.
- Use the standard error envelope. Do not expose SQL errors, stack traces, filesystem paths, tokens, credentials, PII or PHI in responses.
- Follow the status mapping in `docs/api-standards.md`.
- Propagate a `Correlation-ID` through every service request and related event.
- Use `Idempotency-Key` for retryable create/sync/payment operations where the contract requires it.
- Use ISO 8601 UTC for timestamps in API payloads; display dates in `DD/MM/YYYY` in the UI where that is the approved presentation convention.
- Internal service calls must follow SRS transport/security rules; mutual TLS remains subject to architecture approval.
- Keep response payloads minimal; do not expose internal database structures or fields the caller is not authorised to see.

## 8. Inter-service communication and event messaging

1. Use a published API for synchronous request/response interactions and a versioned event for asynchronous domain notifications. Do not access another service's database.
2. Every domain event must have a unique, versioned identifier such as `appointment.scheduled.v1` and a documented schema/owner.
3. Event payloads must include only fields needed by consumers. Minimise PHI and avoid embedding full patient records.
4. Assume at-least-once delivery. Event consumers must be idempotent and safely handle duplicates, delayed events and out-of-order delivery where relevant.
5. Include event ID, event type/version, occurrence timestamp and correlation ID in the common event envelope. Include causation/context IDs where supported by the approved event standard.
6. Use bounded connection/request timeouts for every inter-service and external-provider call. Do not allow one dependency to hang a request indefinitely.
7. Retry only transient failures and only when the operation is safe to retry or protected by idempotency. Use bounded exponential backoff with jitter; do not blindly retry 4xx responses or non-idempotent requests.
8. Use circuit breakers, bulkheads or equivalent isolation for unstable remote dependencies where the service's reliability needs justify them. Return a documented temporary-unavailability error rather than exhausting all request workers.
9. For state changes that must be committed together with event publication, use a reliable transactional-outbox/inbox design or another approved consistency mechanism. Do not commit business data and then assume an in-memory event publish cannot fail.
10. Apply retries and dead-letter handling according to the approved event infrastructure. Do not select a broker before `OD-08` is resolved.
11. Version event schemas deliberately. Prefer backwards-compatible additions; coordinate breaking changes with every consumer and document migration/deprecation periods.
12. Avoid synchronous service-call loops and circular dependencies. Define timeout budgets for call chains and document failure behaviour.
13. Do not place credentials, payment secrets or unnecessary PHI in events. Secure broker access and transport according to the approved infrastructure decision.

## 9. Offline operation and synchronisation

1. Offline-capable features must follow the SRS offline matrix and Sync Service contract. Do not claim that a feature is offline-capable based only on local caching.
2. Offline operations must be queued with the creation timestamp, operation type, payload, provisional IDs, idempotency key and retry count as required by the approved sync design.
3. Preserve local/server conflict versions and sufficient history to investigate conflicts. Do not apply a destructive merge strategy to clinical or financial data.
4. Define which system is authoritative for each field and operation in the approved offline design. Do not assume last-write-wins.
5. Do not assume real-time queue updates, SMS dispatch, Mobile Money or other remote-provider actions are available offline.
6. Make sync processing idempotent, observable and resumable. Handle duplicate submissions, partial failures, retry exhaustion and manual conflict resolution according to the approved contract.
7. Keep locally cached PHI encrypted and access-controlled according to approved security decisions. Do not persist credentials or tokens as ordinary queued business data.
8. Neon is cloud-hosted. Until OD-04 is resolved, do not claim the Neon-backed system can continue authoritative core operations during clinic internet outages.

## 10. Errors, logs, audit and observability

1. Use the standard success/error envelopes and error-code conventions in `docs/api-standards.md`. Keep error responses consistent across services.
2. Map expected validation, not-found, permission, conflict, dependency and state-transition failures to documented HTTP codes. Do not use 500 for normal business conflicts.
3. Centralise error handling. Do not swallow errors, return success after a failed operation, or expose raw exceptions to clients.
4. Every request and related event must carry a correlation/request ID across service boundaries. Include it in safe error responses and structured logs to support tracing.
5. Use structured logs with service name, environment, severity, timestamp, correlation ID and operation context. Do not log secrets, tokens, full request bodies or sensitive patient/payment fields.
6. Separate operational logs from append-only clinical/business audit records. An application log is not a substitute for an audit trail.
7. Record relevant metrics for latency, throughput, error rates, queue/backlog depth, dependency availability and resource saturation without exposing PHI. Use tracing where the approved platform supports it.
8. Health endpoints must distinguish liveness from readiness. Liveness indicates that the process can run; readiness indicates that required dependencies for serving traffic are ready.
9. Redact sensitive values from logs, traces and monitoring labels. Never use patient names, phone numbers or other PHI as metric labels.
10. Do not claim an operational control is active unless its configuration and runtime behaviour have been verified.

## 11. Automated testing and quality assurance

The initial starter repository intentionally contains no automated `tests/` directories or test scripts. This is a scaffold decision, **not** a permanent prohibition on automated tests.

1. Whenever implementing or changing business functionality, add appropriate automated tests in the affected service. Create the necessary `tests/` structure as part of feature implementation; do not wait for the project owner to request tests.
2. Choose test types according to risk and feature behaviour:
   - **Unit tests** for validators, domain rules, state transitions, calculations and pure functions.
   - **Repository/integration tests** for PostgreSQL persistence, transactions, constraints and migrations.
   - **API tests** for routes, validation, response envelopes, authentication, authorisation and expected failures.
   - **Contract tests** for OpenAPI behaviour, service interfaces and event schemas/consumers where applicable.
   - **Regression tests** for every fixed defect and previously failing edge case.
   - **Concurrency/idempotency tests** for appointment conflicts, queue allocation, inventory, payment posting, sync retries and other race/replay-sensitive workflows.
   - **Security tests** for unauthorised access, patient-scope violations, injection attempts, rate-limit handling and sensitive-data exposure where relevant.
3. Test positive, negative, boundary and permission cases. Test invalid state transitions, duplicates, concurrent requests, retries, partial failures and dependency timeouts when the feature can encounter them.
4. Use isolated test databases and deterministic fixtures. Tests must never point at production databases or use real patient data. Clean up test data safely.
5. Test migrations against representative prior schema/data and confirm rollback or forward-recovery behaviour. Do not test migrations against a production database.
6. Keep tests repeatable and independent. Avoid relying on execution order, real external SMS/payment services or unstable network calls; use controlled mocks/sandboxes where appropriate.
7. Document manual QA and acceptance scenarios in service `docs/testing.md`, including required setup, test data, steps, expected outcomes and source requirement IDs. Manual scenarios supplement, but do not replace, automated tests for implemented business functionality.
8. Swagger Try it out and cURL demonstrations are useful for developer self-service, but they are not test automation and are not proof that edge cases pass.
9. Do not create empty test directories merely for appearance. Add tests with the feature that gives them behaviour to verify.
10. Before claiming tests pass, actually run them and report the command and result. Clearly distinguish tests not run, blocked tests and passing tests.

## 12. Code quality, dependencies and maintainability

1. Follow the repository's configured JavaScript ESM conventions, naming, formatting and error-handling patterns. Keep functions focused and code readable.
2. Use linting, formatting and static-analysis tools when configured. Do not add a competing formatter/linter or large framework without approval; propose repository-wide tooling changes with rationale.
3. Avoid duplicated business logic, unused code, dead routes, placeholder implementations presented as complete, magic values and unexplained abstractions.
4. Keep modules cohesive and dependencies explicit. Avoid circular imports, hidden global state and unnecessary cross-service shared code.
5. Pin or constrain dependencies according to repository policy. Review new dependencies for maintenance status, security, licence compatibility, footprint and necessity. Do not add a package for a trivial utility without reason.
6. Do not suppress warnings or disable security/static checks simply to make a pipeline pass. Explain and narrowly document any justified exception.
7. Do not commit generated build output, local databases, caches, temporary files, secrets or personal IDE settings unless the repository explicitly requires them.
8. Use consistent naming for API fields, database columns, events and domain concepts. Do not introduce a second name for an existing concept without a migration/compatibility reason.
9. Keep functions, queries and responses bounded. Paginate large lists and apply limits to search/export operations.
10. Prefer small, reviewable changes. Avoid broad rewrites or formatting unrelated files while implementing a feature.

## 13. Runtime, Docker and deployment operations

1. Keep each microservice independently buildable and deployable.
2. Every service must expose `/health/live` and `/health/ready`; readiness must not claim database readiness until the database connection is implemented and checked.
3. Keep configuration in environment variables; validate required variables at startup and fail with a safe, actionable message when required configuration is missing.
4. Add/maintain a service-level Dockerfile, `.dockerignore`, `.env.example`, README and `CHANGELOG.md` for each service.
5. Do not bake secrets, credentials or environment-specific values into images. Run containers as a non-root user where practical, use minimal trusted base images, and keep writable filesystem access limited.
6. Handle graceful shutdown: stop accepting new requests, finish or cancel in-flight work safely, close database pools and stop consumers cleanly.
7. Set sensible resource/time limits for outbound requests, database pools and server payloads. Do not assume unlimited memory, connections or execution time.
8. Document required environment variables, ports, dependencies, startup steps, health checks and operational failure modes.
9. CI/deployment quality gates should run the repository structure checks, OpenAPI validation, changelog checks, affected service automated tests, lint/static checks where configured and Docker build checks. Do not mark a failed or skipped gate as passed.
10. Run database migrations as a controlled deployment step with the required ordering. Do not let every application replica independently run destructive migrations on startup.
11. Keep deployment configuration and service docs synchronized. Document rollback/forward-recovery actions and any compatibility constraints.

## 14. Service documentation maintenance

Every microservice contains a `docs/` folder. When implementing or changing a service, update the relevant service documentation in the same change: service overview, architecture, API, data model, workflows, events, security, testing or runbook. Keep repository-wide architecture and cross-service conventions in root `docs/`.

- Mark proposed paths, data fields, API operations and integrations as proposed until approved.
- Document unresolved questions and operational assumptions in `docs/open-decisions.md` or the relevant service document.
- Keep examples synthetic and consistent with OpenAPI.
- Ensure documentation describes actual implemented behaviour, not an aspirational design presented as already available.

## 15. Mandatory changelog discipline — no exceptions

A change is **not complete** until its changelog entry has been written in the same work item / pull request. This is mandatory for AI agents and human contributors. Do not leave changelog updates for a later task.

1. **Service-level change:** whenever a service's code, API, OpenAPI contract, validation, business rule, database schema/migration, event contract, dependency, environment variable, Docker configuration, security policy, service documentation or runtime behaviour changes, update `services/<service>/CHANGELOG.md` under `## [Unreleased]`.
2. **Multiple services:** update the `CHANGELOG.md` of **every affected service**. One shared entry in the root changelog does not replace service-level entries.
3. **Repository-wide change:** when modifying shared packages, root configuration, Docker Compose, scripts, shared contracts, repository-wide docs, `Agent.md`, development workflow or build/release tooling, also update the root `CHANGELOG.md` under `## [Unreleased]`.
4. **API change detail:** the entry must name the HTTP method, path and `operationId`; state what changed and why; identify affected requirement IDs; note auth/RBAC, request/response or error contract changes; and include compatibility / consumer impact. For breaking changes, add `BREAKING CHANGE:` and a migration instruction.
5. **Database change detail:** name the migration file(s), describe the schema/data change, state required deployment order and rollback / recovery notes. Never claim a reversible migration unless a safe down path exists.
6. **Other change detail:** record the externally or operationally observable behaviour, dependency/configuration changes, security fixes, documentation changes, removed capabilities and any operator action required. Do not omit small fixes, refactors, dependency updates or documentation-only changes.
7. Use the categories `Added`, `Changed`, `Fixed`, `Removed`, `Security` and `Deprecated` as applicable. Group related file edits into a concise entry; do not create one duplicate bullet per modified file.
8. Keep work-in-progress entries under `[Unreleased]`. Do not invent a release version or date; only the release owner moves entries into a numbered, dated release section.
9. If a change has no user-visible API effect, still record its developer, operational, security or maintenance impact in the appropriate changelog. If a service is affected only by a shared change, add a service entry when its runtime, build, configuration or developer contract is affected.
10. Before reporting completion, inspect the diff and confirm that every affected service changelog (and the root changelog for repository-wide changes) is updated. Run `npm run check:changelog`. If it fails, fix the changelog before declaring the task done.

**Prohibited:** implementing or modifying code first and promising to update the changelog later; changing OpenAPI without recording the API contract change; adding a migration without a changelog note; or marking a task complete while an affected changelog is missing its entry.

Use `docs/changelog-policy.md` and `docs/changelog-entry-template.md` for the required entry format.

## 16. AI agent execution discipline

Before changing code:

1. Read this `Agent.md`, the root README, service catalog and development workflow relevant to the task.
2. Inspect the owning service's README and relevant `docs/` files, route/controller/service/repository/model structure, OpenAPI contract, event contracts, migrations and changelog.
3. Locate the relevant FRS/SRS requirement IDs and read the exact source wording. Check `docs/open-decisions.md` for related unresolved conflicts.
4. Identify the owning service, expected data ownership, API/event impact, security roles, offline implications and migration/test needs.
5. State internally or in the task summary what is in scope, what is out of scope and which assumptions are unresolved. Do not expand scope silently.

While implementing:

1. Work incrementally in the owning service. Do not rewrite unrelated services or replace established patterns without a clear reason.
2. Implement the smallest complete vertical slice: contract/validation, controller, application service, repository/model, persistence/migration, tests, documentation and changelog as applicable.
3. Do not create fake endpoints, success-shaped placeholders or hard-coded demo data and present them as production functionality. Clearly label scaffolding and TODOs.
4. Do not invent API fields, enum values, business states, error codes, permissions or events. Use approved contracts or record an open decision.
5. When blocked by a requirement conflict, missing external credential, unresolved design decision or unavailable dependency, implement only unaffected work and report the blocker. Do not guess the affected behaviour.

Before reporting completion:

1. Review the diff for unrelated changes, secrets, unsafe logging, cross-service database access, missing validation and undocumented behaviour.
2. Run relevant automated tests and repository checks, including `npm run check:structure`, `npm run check:openapi` and `npm run check:changelog` when applicable. Run lint, static analysis, migration checks and Docker builds where configured and available.
3. Verify the OpenAPI contract, implementation, service docs and changelog agree.
4. Report separately: **implemented**, **verified** (with commands/results), **not verified/not run**, **known limitations**, and **remaining open decisions**.
5. Never claim that a test, migration, Docker build, deployment, security control or runtime behaviour passed unless it was actually executed and observed. Do not conceal failures.

## 17. Definition of done

A feature or change is complete only when all applicable items below are satisfied:

- Its source requirement IDs and owning service are identified and traceable.
- No unresolved FRS/SRS conflict has been silently assumed; required decisions are recorded.
- Business rules, validation, state transitions, concurrency and data-integrity protections are implemented in the owning service.
- Authentication, authorisation, patient/resource scope and error cases are enforced and documented.
- Database changes use reviewed migrations with deployment and recovery notes.
- APIs and events have complete, versioned contracts and match the implementation.
- Appropriate automated unit/integration/API/contract/regression tests are added and run; manual acceptance scenarios are documented.
- Relevant service documentation and every affected service/root changelog are updated in the same change.
- Repository checks, tests, static checks and Docker build checks applicable to the change have been run; any skipped or failing check is disclosed.
- Health checks, graceful shutdown, configuration and operational documentation remain accurate.
- No secrets, real patient data, unnecessary PHI or unsafe debug output are introduced.
- The completion report accurately distinguishes what is implemented from what is merely proposed or unverified.

A feature must not be called complete merely because its route exists, Swagger UI loads, the code compiles, or a happy-path request returns success.