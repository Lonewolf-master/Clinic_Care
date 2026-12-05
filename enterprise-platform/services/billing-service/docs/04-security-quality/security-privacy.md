# Security and privacy

- Every request is bearer-authenticated. `jose` verifies signature through remote JWKS plus configured issuer/audience; user ID comes from a UUID `sub`; role membership comes only from the configured JWT claim.
- Route middleware denies access unless the configured principal has the required `Cashier` or `Admin` role. Payment collection is Cashier-only; tariff mutations are Admin-only; service authorization is required even if a future Gateway is added.
- When present, the signed `permissions` array must include the mapped billing operation; `deniedPermissions` vetoes a matching action. Both are enforced before the existing role check. Missing `permissions` preserves legacy role behavior and a missing denial list is empty; role mappings and invoice-level policies are unchanged.
- PostgreSQL values use parameterized SQL. Only allowlisted status/category/role values are used. Request bodies are capped at 64 KiB, and unknown fields are rejected.
- `helmet` sets security headers. HTML receipt content escapes user/catalogue fields. Error responses do not include database exception text or stack traces.
- Correlation IDs are bounded/validated and returned in response header and envelope. Structured errors log correlation ID, route, and error code—not request bodies or patient data.
- The service stores opaque patient/encounter/user IDs and financial data. It does not retrieve patient names or call external payment systems.
- Tariff update audit stores actor, reason, before/after catalogue state, and request key; records are append-only through the API. This is not a complete patient/financial audit program.
- TLS uses `sslmode=require` and certificate validation. Secrets belong in environment/secret storage, never `.env` commits or logs.

Outstanding: approved Identity role/scope contract, Gateway route and rate-limit policy, public health/docs policy, patient-scope checks, database least-privilege user, audit retention, key management, and operational threat review. No CORS/browser credential contract is configured at this service.
