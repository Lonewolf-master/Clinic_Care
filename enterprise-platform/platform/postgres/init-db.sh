#!/usr/bin/env bash
set -euo pipefail

runtime_password="${DATABASE_RUNTIME_PASSWORD:?Set DATABASE_RUNTIME_PASSWORD}"
migration_password="${DATABASE_MIGRATION_PASSWORD:?Set DATABASE_MIGRATION_PASSWORD}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  CREATE SCHEMA IF NOT EXISTS appointment_svc;
  CREATE SCHEMA IF NOT EXISTS identity_svc;
  CREATE SCHEMA IF NOT EXISTS pharmacy_svc;
  CREATE SCHEMA IF NOT EXISTS billing_svc;
  CREATE SCHEMA IF NOT EXISTS reporting_svc;
  CREATE SCHEMA IF NOT EXISTS notification_svc;
  CREATE SCHEMA IF NOT EXISTS laboratory_svc;
  CREATE SCHEMA IF NOT EXISTS clinical_svc;
  CREATE SCHEMA IF NOT EXISTS maternity_svc;
  CREATE SCHEMA IF NOT EXISTS patient_svc;
EOSQL

for service in appointment identity pharmacy billing reporting notification laboratory clinical maternity patient; do
  schema="${service}_svc"

  if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -tAc "SELECT 1 FROM pg_roles WHERE rolname='${service}_runtime'" | grep -q 1; then
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE ROLE ${service}_runtime LOGIN PASSWORD '${runtime_password}'"
  else
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "ALTER ROLE ${service}_runtime PASSWORD '${runtime_password}'"
  fi

  if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -tAc "SELECT 1 FROM pg_roles WHERE rolname='${service}_migrator'" | grep -q 1; then
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE ROLE ${service}_migrator LOGIN PASSWORD '${migration_password}'"
  else
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "ALTER ROLE ${service}_migrator PASSWORD '${migration_password}'"
  fi

  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
    GRANT CONNECT ON DATABASE ${POSTGRES_DB} TO ${service}_runtime, ${service}_migrator;
    GRANT USAGE ON SCHEMA ${schema} TO ${service}_runtime;
    GRANT USAGE, CREATE ON SCHEMA ${schema} TO ${service}_migrator;
    ALTER SCHEMA ${schema} OWNER TO ${service}_migrator;
    ALTER DEFAULT PRIVILEGES FOR ROLE ${service}_migrator IN SCHEMA ${schema}
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${service}_runtime;
    ALTER DEFAULT PRIVILEGES FOR ROLE ${service}_migrator IN SCHEMA ${schema}
      GRANT USAGE, SELECT ON SEQUENCES TO ${service}_runtime;
EOSQL
done

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f /opt/migrations/billing/001_billing_core.sql
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f /opt/migrations/reporting/001_reporting_read_model.sql
