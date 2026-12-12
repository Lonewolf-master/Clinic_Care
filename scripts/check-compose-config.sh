#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
synthetic_env="$(mktemp)"
incomplete_env="$(mktemp)"
trap 'rm -f "$synthetic_env" "$incomplete_env"' EXIT

compose_with_isolated_env() {
  env -i PATH="$PATH" HOME="$HOME" DOCKER_CONFIG="${DOCKER_CONFIG:-$HOME/.docker}" \
    docker compose "$@"
}

cat > "$synthetic_env" <<'ENV'
IMAGE_OWNER=cliniccare
IMAGE_TAG=compose-config-check
PUBLIC_DOMAIN=clinic.example.invalid
POSTGRES_PASSWORD=synthetic-postgres-password
DATABASE_RUNTIME_PASSWORD=synthetic-runtime-password
DATABASE_MIGRATION_PASSWORD=synthetic-migration-password
DATABASE_URL=postgres://clinic_runtime:synthetic-runtime-password@postgres:5432/clinic_care?sslmode=require
DATABASE_MIGRATION_URL=postgres://clinic_migrator:synthetic-migration-password@postgres:5432/clinic_care?sslmode=require
INTERNAL_SERVICE_TOKEN=synthetic-internal-service-token-for-config-check
INTERNAL_EVENT_TOKEN=synthetic-internal-event-token-for-config-check
JWT_PRIVATE_KEY=synthetic-jwt-private-key
JWT_PUBLIC_KEY=synthetic-jwt-public-key
BOOTSTRAP_ADMIN_USERNAME=synthetic_admin
BOOTSTRAP_ADMIN_PASSWORD=SyntheticPassword123
INVITATION_BASE_URL=https://clinic.example.invalid
BREVO_API_KEY=synthetic-brevo-api-key
BREVO_SENDER_EMAIL=no-reply@clinic.example.invalid
STAFF_JWT_SECRET=synthetic-staff-jwt-secret-for-config-check
PATIENT_JWT_SECRET=synthetic-patient-jwt-secret-for-config-check
OTP_HMAC_SECRET=synthetic-otp-secret-for-config-check
CLINICAL_PHI_ENCRYPTION_KEY=synthetic-clinical-phi-key-for-config-check
LAB_PHI_ENCRYPTION_KEY=synthetic-laboratory-phi-key-for-config-check
ENV

printf 'Validating root local Compose configuration...\n'
compose_with_isolated_env --env-file "$synthetic_env" -f "$repo_root/docker-compose.yml" config --quiet

printf 'Validating enterprise-platform Compose against its checked-in environment template...\n'
(
  cd "$repo_root/enterprise-platform"
  compose_with_isolated_env --env-file .env.example -f docker-compose.yml config --quiet
)

printf 'Validating production Compose with synthetic values and an empty inherited token...\n'
INTERNAL_SERVICE_TOKEN= compose_with_isolated_env --profile migrations --env-file "$synthetic_env" \
  -f "$repo_root/docker-compose.prod.yml" config --quiet

sed '/^INTERNAL_SERVICE_TOKEN=/d' "$synthetic_env" > "$incomplete_env"
printf 'Verifying production Compose rejects a missing required token...\n'
if output="$(compose_with_isolated_env --profile migrations \
  --env-file "$incomplete_env" -f "$repo_root/docker-compose.prod.yml" config --quiet 2>&1)"; then
  echo "Production Compose unexpectedly accepted a missing INTERNAL_SERVICE_TOKEN." >&2
  exit 1
fi
if [[ "$output" != *"INTERNAL_SERVICE_TOKEN"* ]]; then
  printf '%s\n' "$output" >&2
  echo "Production Compose failed for a reason other than the missing required token." >&2
  exit 1
fi
