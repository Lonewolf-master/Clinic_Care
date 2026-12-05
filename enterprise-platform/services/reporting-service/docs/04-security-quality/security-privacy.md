# Security and privacy

- Every report route requires bearer JWT. `jose` verifies signature against remote JWKS and checks issuer/audience; a bounded ASCII subject and configured role claim define the principal.
- Deny-by-default route middleware and application-service checks separate Admin financial, Doctor clinical-only, Laboratory (`Lab` alias), and Pharmacist scopes.
- When present, the verified signed `permissions` array must include the route action; `deniedPermissions` vetoes a matching action. Both return 403 before the existing role check. Missing `permissions` preserves legacy role behavior and an absent denial list is empty; role mappings and report data scopes remain unchanged.
- Financial data is not queried for non-Admin dashboards/reports. Exports are Admin or Doctor; the service further restricts Doctor to clinical morbidity.
- Fact tables omit patient name, phone, address, national ID, and patient ID. Clinical encounter source ID is used only as a deterministic fact key and never returned.
- All query values use parameterized SQL; report windows, page/export dimensions, text, and payload sizes are bounded. No dynamic SQL identifiers are user-controlled.
- Report/export audit metadata stores user/report/filters/time/correlation, and export rows also store format/language. Filter validation excludes patient identifiers; audit logs and projection facts reject updates/deletes through DB triggers.
- CSV values are protected against spreadsheet formula injection; PDF text and XLSX string cells are emitted as data, not HTML.
- `helmet` sets response security headers. Error envelopes do not expose SQL, stack traces, tokens, or internal paths. Logs omit event/request bodies and patient-level data.
- Database URL requires PostgreSQL `sslmode=require`; client certificate verification is enabled. Secrets are environment/secret-manager values, never committed.

Outstanding: Identity role semantics, patient de-identification classification approval, Gateway/rate-limit/CORS, public health policy, Audit Service integration/retention, event transport authentication, database least-privilege role, encryption/key management, a moderate transitive UUID advisory reported for ExcelJS 4.4.0, and operational threat review. No patient-level drill-down exists.
