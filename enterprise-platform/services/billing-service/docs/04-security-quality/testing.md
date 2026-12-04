# Testing and QA

## Automated checks

From `enterprise-platform` after workspace installation:

```powershell
npm --workspace services/billing-service test
```

Tests cover XAF arithmetic, validation boundaries, invoice lock rules, tariff validation, role/error behavior, safe receipt HTML, event payload acceptance/rejection, manual-line/event repository orchestration against a mocked SQL pool, and OpenAPI YAML parsing/route presence.

## Manual QA prerequisites

Use an isolated PostgreSQL database, an approved Identity test issuer/JWKS with Cashier/Admin principals, and synthetic records only. Review and apply the proposed migration in the test environment. Create a test tariff as Admin and supply a pre-created invoice from an approved fixture; no public invoice-create/event-ingress route is available.

1. As Cashier, list active tariffs and invoices; verify bounded paging and correlation header.
2. Try viewing inactive tariffs as Cashier (403), then as Admin (allowed).
3. As Admin, create a tariff, retry same key/body, then reuse the key with a different body (409). Update/deactivate with reason and verify audit row plus unchanged captured invoice line snapshot.
4. As Cashier, append active tariff line to unpaid invoice; retry same key; verify one line and updated XAF totals. Attempt to add after payment (409).
5. Record a partial cash payment; verify receipt, balance, and `PARTIALLY_PAID`. Record remaining amount with Mobile Money reference; verify `PAID`, second receipt, and outbox records. Retry each payment safely.
6. Attempt zero/negative, missing Mobile Money reference, overpayment, unsupported method, and Insurance/Corporate. Expect validation/business errors and no financial mutation.
7. Remove migration tables in an isolated test database or use an unmigrated database; readiness must return 503. Restore/dispose safely.

PostgreSQL-backed repository, migration, database concurrency, Docker, real Identity, Gateway, and full event integration tests have not been run or implemented. The mocked-pool Node tests do not prove transaction or migration behavior.
