# Database Migrations Strategy — `identity_svc`

1. **Isolation:** Migrations live in `backend/identity-svc/migrations/` and target **only** `identity_svc`.
2. **Least-Privilege DB Role:** Grant `identity_user`:
   - `SELECT, INSERT, UPDATE` on `identity_svc.users`, `identity_svc.refresh_tokens`, `identity_svc.processed_events`.
   - **`SELECT, INSERT` ONLY** on `identity_svc.audit_logs` (no `UPDATE` or `DELETE`, reinforced by `trg_audit_logs_immutable`).
3. **Ordered Migrations:**
   - `V001__create_schema_and_enums.sql`: `CREATE SCHEMA IF NOT EXISTS identity_svc;`, `user_role`, `audit_outcome`.
   - `V002__create_users_and_tokens.sql`: `users` table + `chk_username_format` + `refresh_tokens`.
   - `V003__create_immutable_audit_logs.sql`: `audit_logs` + indexes + `prevent_audit_mutation()` trigger.
   - `V004__create_processed_events.sql`: `processed_events` idempotency table.
   - `V005__seed_initial_admin.sql`: Bootstrap initial `ADMIN` account (with `must_change_password = TRUE` and env-injected initial credential—never a hardcoded production password).

---

## Implementation Status

- Files: `migrations/001_schema_and_enums.sql`, `002_users_and_refresh_tokens.sql`, `003_immutable_audit_logs.sql`, `004_processed_events.sql`, applied in order at startup (`RUN_MIGRATIONS=true`) or with `npm run migrate`, under an advisory lock (key `4200909`, distinct from appointment-svc's). Applied names are recorded in `identity_svc.schema_migrations`; `/health/ready` reports `pending` until all are applied.
- **V005 (bootstrap Admin) is done in code, not SQL** (`src/users/bootstrap.js`): SQL migrations cannot read the env-injected credential. On startup, if no `ADMIN` exists and `BOOTSTRAP_ADMIN_USERNAME` / `BOOTSTRAP_ADMIN_PASSWORD` are set, one Admin is created with `must_change_password = TRUE` and audited as `SYSTEM`.
- **Least-privilege grants (§2) are not applied yet:** local Postgres and Neon use one database user for all schemas. Immutability currently rests on the API (no mutation routes) and the triggers. Creating `identity_user` with `INSERT, SELECT` only on `audit_logs` is an open operations task.
- **`005_mfa_totp.sql`** (batch 3): adds nullable `users.mfa_enrolled_at` and `users.mfa_last_step`. Additive, `IF NOT EXISTS`, safe before the code that uses it. Forward-recovery: leave the columns; dropping them only loses enrolments.
- **`006_account_invitations_and_permissions.sql`** adds role profiles, signed action grants/denials, contact phone and activation state, session active role, and hashed one-use invitations. Existing users are backfilled to their prior role profile; existing Admins receive identity-management actions only.
- **`007_default_access_profile.sql`** and **`008_normalize_role_bundle.sql`** keep legacy inserts compatible and store role bundles as ordinary `TEXT[]` values for Node/JWT serialization.
- **`010_admin_setup_permissions.sql`** gives the ADMIN bundle the system set-up actions (schedule config, formulary, lab catalogue, billing tariffs, reports): the default-profile trigger is replaced (latest body from 008, ADMIN array extended) and existing ADMIN accounts gain only the codes they lack and have not been explicitly denied. Repeat-safe. Tokens pick it up at next login or refresh. **Rollback:** do not subtract the codes from ADMIN rows (another profile may grant some of them); deploy the previous code, restore 008's function body, and recompute each ADMIN account from its profiles minus its denials with that code. Tokens already issued stay valid at locally verifying services until they expire.
- **`011_clinical_permissions.sql`** adds the clinical-svc action codes to the DOCTOR, NURSE and ADMIN (`UNLOCK_ENCOUNTER` only) bundles: trigger default from 010 extended, existing accounts gain missing non-denied codes. Repeat-safe. Must run with or before the clinical-svc version that enforces the allow-list, or every doctor and nurse is refused there. Rollback: as for 010, recompute from profiles minus denials; never subtract.
- **`009_default_activation_time.sql`** preserves activation timestamps for existing active rows. These migrations are additive; do not delete or rewrite applied migration files. Run the normal migration runner and verify `/health/ready` before enabling the new UI.
