-- ClinicCare M9 — migration 001: enums (database-schema.md, migrations.md V001).
-- The migrator creates the schema and sets search_path, so objects are unqualified.

CREATE TYPE user_role AS ENUM ('DOCTOR', 'NURSE', 'LABORATORY', 'PHARMACY', 'CASHIER', 'ADMIN');
CREATE TYPE audit_outcome AS ENUM ('SUCCESS', 'FAILURE', 'DENIED');
