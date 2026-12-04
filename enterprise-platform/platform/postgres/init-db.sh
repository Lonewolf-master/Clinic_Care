#!/usr/bin/env bash
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  CREATE SCHEMA IF NOT EXISTS appointment_svc;
  CREATE SCHEMA IF NOT EXISTS identity_svc;
  CREATE SCHEMA IF NOT EXISTS pharmacy_svc;
  CREATE DATABASE billing_db;
  CREATE DATABASE reporting_db;
EOSQL

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname billing_db -f /opt/migrations/billing/001_billing_core.sql
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname reporting_db -f /opt/migrations/reporting/001_reporting_read_model.sql
