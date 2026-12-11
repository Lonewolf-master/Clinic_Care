# Billing Frontend Implementation Plan

## Status and purpose

This document records the approved implementation plan and the outcome of
carrying it out. It is not an API approval for unresolved business decisions.

The plan is based on the Billing Service documentation and OpenAPI contract,
the frontend architecture and API reference, the current Cashier portal, and
the checked-in API Gateway service configuration.

## Scope and contract baseline

The frontend will be added to the existing role-based ClinicCare application
and Cashier workspace. It will call Billing Service only through the API
Gateway and use the service-owned API contract as the source for payloads and
response handling. The checked-in Gateway configuration registers the
`/api/v1/billing` route. Runtime unified OpenAPI and deployment availability
were not verified here and must be confirmed in the target environment before
release.

The implemented service operations are:

| Operation | Access and behavior |
| --- | --- |
| `GET /api/v1/billing/tariffs` | Cashier/Admin list tariffs; inactive tariffs are Admin-only. |
| `POST /api/v1/billing/tariffs` | Admin creates a tariff; requires an idempotency key. |
| `PATCH /api/v1/billing/tariffs/{serviceCode}` | Admin updates or deactivates a tariff with a reason; requires an idempotency key. |
| `GET /api/v1/billing/invoices` | Cashier/Admin list invoices with status and bounded pagination filters. |
| `GET /api/v1/billing/invoices/{id}` | Cashier/Admin retrieve invoice details and payments. |
| `POST /api/v1/billing/invoices/{id}/items` | Cashier/Admin append an active tariff to an unpaid invoice; the service determines the price. |
| `POST /api/v1/billing/invoices/{id}/payments` | Cashier records a supported payment; Mobile Money requires an external reference. Returns payment/invoice data and receipt HTML. |

All amounts are whole-XAF decimal strings in the API. Mutations use
`Idempotency-Key`; retries must reuse a key only for the same semantic
request. API responses include correlation metadata and use the documented
success/error envelopes.

## Planned implementation

### 1. Preflight

- Confirm the runtime Gateway contract, operation schemas, bearer security,
  permissions, and availability of the Billing Service.
- Review current frontend routing, API request/token handling, role guards,
  localization, and test harness before selecting integration points.
- Check dependency availability and use the existing lockfiles. Install or
  restore dependencies only if required tools/packages are missing or
  dependency manifests have changed.
- Preserve unrelated existing worktree changes, including any local
  modification to `frontend/package-lock.json`.

### 2. Cashier and Admin workflows

- Add a responsive Billing workspace to the existing Cashier portal rather
  than creating a separate application.
- Implement invoice listing using only supported filters and pagination;
  include clear loading, empty, error, and retry states.
- Implement invoice details with the line items, amounts, balance, payment
  history, and status returned by the service.
- Implement manual tariff-item append only for supported invoice states.
  Never accept or submit a client-calculated price.
- Implement payment entry for methods supported by the current contract,
  with positive whole-XAF validation, required Mobile Money reference where
  applicable, confirmation, duplicate-submit protection, and clear handling
  of conflicts, overpayment, and idempotent replay.
- Implement Admin-only tariff listing and management, including the required
  update/deactivation reason and confirmation for consequential actions.
- Do not add invoice creation, patient search, daily totals, or other behavior
  unless a verified endpoint and approved contract support it.

### 3. Authorization, privacy, and reliability

- Route all requests through the configured Gateway API origin. Do not call
  the Billing Service directly or access its database.
- Map each UI action to its specific billing permission and role, including
  separate list/detail, add-item, create-tariff, update-tariff, and
  payment permissions. Keep backend authorization authoritative.
- Do not display patient names or contact data: Billing Service returns
  opaque patient IDs and does not provide patient lookup. Do not broaden
  access to Admin or Receptionist without an approved policy.
- Keep patient and payment data out of URLs, logs, unnecessary browser
  storage, and user-facing error details.
- Treat network failures, authentication/authorization errors, validation
  errors, conflicts, unavailable service, and malformed responses explicitly;
  never show success-shaped fallbacks.
- Render printable receipt information safely from structured response data.
  Do not inject receipt HTML directly into the application DOM.
- Preserve safe retry behavior with idempotency keys and show the returned
  receipt number and payment outcome only after a confirmed response.
- Support English and French, keyboard navigation, visible focus, accessible
  labels and feedback, and desktop/tablet layouts.

### 4. Design and integration

- Follow the existing frontend visual system: DM Sans/Manrope typography,
  teal/deep navigation palette, neutral surfaces, and the established amber
  Billing accent.
- Reuse existing layout, form, table, status, confirmation, and API helpers
  where suitable; avoid unrelated redesign or broad refactoring.
- Replace only the supported Cashier billing actions that currently route
  into the generic API explorer. Keep separate Patient and Reporting
  workflows in their owning modules.

### 5. Documentation

- Update `frontend/CHANGELOG.md` with completed user-facing Billing UI
  changes.
- Add `TO_COME_API.md` in this service root. List only capabilities that are
  genuinely unavailable or unresolved, such as invoice creation, patient
  lookup, insurance settlement, refunds/credit notes, cashier reconciliation,
  payment-provider processing/status, and event ingress/dispatch. State the
  blocker for each and distinguish them from the seven supported operations
  above.
- Update this service's `CHANGELOG.md` only if service API or backend behavior
  changes. Do not change the service contract as a workaround for missing
  frontend capabilities.

## Verification plan

### Automated frontend checks

- Focused unit tests for billing request construction, response parsing,
  amount validation/display, filters/pagination, permission mapping, and
  idempotency behavior.
- Component/integration tests with mocked Gateway responses for invoice
  loading/detail, tariff management, item append, payment submission,
  receipt rendering, localization, and loading/empty/error/denied states.
- Regression tests for existing portal navigation and other workspace
  workflows.
- Run the existing frontend test, lint, and production build scripts.

### Backend and end-to-end checks

- Run the existing Billing Service test suite from `enterprise-platform`:
  `npm --workspace services/billing-service test`.
- Use only synthetic fixtures and an isolated environment for live API tests.
  Live payment tests require a test Identity issuer/token, a migrated isolated
  PostgreSQL database, an existing approved invoice fixture, and a running
  Gateway and Billing Service. Never use production credentials or patient
  data.
- Check whether a browser E2E runner is already configured. Run it against an
  isolated test environment if its prerequisites exist. If no runner or
  required live integration prerequisites exist, record that limitation
  explicitly; do not describe mocked component tests as live E2E coverage.
- Do not claim migration, database concurrency, provider integration, or
  full end-to-end coverage unless those checks were actually run.

## Completion gates

Implementation is ready for review when supported workflows use verified
Gateway operations, permissions and sensitive data are handled correctly,
unsupported workflows remain unavailable and are documented, relevant
regression checks pass, and any unrun live integration/E2E checks are
reported with their blockers.

## Implementation and verification record

### Delivered

- Added the bilingual Cashier/Admin Billing workspace and connected its
  invoice, payment, invoice-item, and tariff workflows to the documented
  Gateway endpoints.
- Added role and per-action permission checks, exact whole-XAF validation,
  bounded invoice/tariff pagination, confirmation before financial mutations,
  and idempotent retry handling.
- Kept patient identifiers opaque, avoided storing payment bodies or
  references, and rendered receipt content as text rather than injecting
  service-provided HTML into the application DOM.
- Omitted the optional patient UUID filter from the frontend because the
  current API accepts it only as a URL query parameter; no body-based filter
  transport is defined by the contract.
- Integrated the workspace into the existing portal navigation and added
  responsive and print-specific presentation.
- Updated `frontend/CHANGELOG.md` and added `TO_COME_API.md` for unsupported
  capabilities and their blockers.
- Added API and workspace tests covering request validation, authorization,
  payment retry, item append, tariff creation/update, and navigation.

### Checks run

| Check | Result |
| --- | --- |
| Focused Billing and navigation tests | Passed: 20 tests. |
| Complete frontend test suite | Passed: 55 tests across 8 files. |
| Frontend lint | Passed: `npm run lint`. |
| Frontend production build | Passed: `npm run build`. |
| Billing Service test suite | Passed: 22 tests. |

### Not run / environment limitations

- No browser E2E runner is configured in the frontend project, so no browser
  E2E run was performed. Component/integration tests use mocked Gateway
  responses and are not represented as live E2E coverage.
- No live Gateway/Billing Service integration or payment test was performed.
  The target runtime Gateway OpenAPI document, deployed service availability,
  test identity, and isolated migrated database/fixture were not available for
  verification here.
- No production credentials, real patient data, or live payment records were
  used. The existing `frontend/package-lock.json` worktree modification was
  preserved.

## Source references

- `README.md`
- `docs.md`
- `docs/README.md`
- `docs/03-interfaces/api.md`
- `docs/04-security-quality/security-privacy.md`
- `docs/04-security-quality/testing.md`
- `docs/06-decisions/open-decisions.md`
- `openapi/openapi.yaml`
- `frontend/ClinicCare_Frontend_README_v1.0.md`
- `frontend/API_REFERENCE.md`
- `frontend/src/portals.ts`
- `frontend/src/PortalPages.tsx`
- `frontend/src/api.ts`
- `frontend/src/styles.css`
