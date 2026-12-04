-- Runs once, when the shared Postgres volume is first created (local development only).
-- Each microservice owns one private schema. Service migrations also run
-- CREATE SCHEMA IF NOT EXISTS, so this is a convenience, not a dependency.
CREATE SCHEMA IF NOT EXISTS appointment_svc;
CREATE SCHEMA IF NOT EXISTS identity_svc;
CREATE SCHEMA IF NOT EXISTS pharmacy_svc;
CREATE SCHEMA IF NOT EXISTS laboratory_svc;
CREATE SCHEMA IF NOT EXISTS clinical_svc;
