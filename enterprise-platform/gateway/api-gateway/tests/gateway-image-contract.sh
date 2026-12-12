#!/usr/bin/env bash
set -euo pipefail

platform_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$platform_root"

image="clinic-care-gateway-image-contract:$(date +%s)-$$"
container_id=""
cleanup() {
  if [[ -n "$container_id" ]]; then
    docker rm -f "$container_id" >/dev/null 2>&1 || true
  fi
  docker image rm "$image" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker build --file gateway/api-gateway/Dockerfile --tag "$image" .
check_contract() {
  local target_configured="$1"
  local -a docker_args=(--detach --publish 127.0.0.1::8000)
  if [[ "$target_configured" == true ]]; then
    docker_args+=(--env APPOINTMENT_SERVICE_URL=http://127.0.0.1:1)
    docker_args+=(--env LABORATORY_SERVICE_URL=http://127.0.0.1:1)
    docker_args+=(--env CLINICAL_SERVICE_URL=http://127.0.0.1:1)
    docker_args+=(--env PHARMACY_SERVICE_URL=http://127.0.0.1:1)
    docker_args+=(--env REPORTING_SERVICE_URL=http://127.0.0.1:1)
  fi
  container_id="$(docker run "${docker_args[@]}" "$image")"
  local published_port
  published_port="$(docker port "$container_id" 8000/tcp | sed 's/.*://')"
  local base_url="http://127.0.0.1:${published_port}"
  local ready=false

  for _ in {1..30}; do
    if curl --silent --fail "$base_url/health/ready" >/dev/null; then
      ready=true
      break
    fi
    sleep 1
  done

  if [[ "$ready" != true ]]; then
    docker logs "$container_id" >&2
    echo "Gateway image did not become ready" >&2
    return 1
  fi

  node - "$target_configured" "$base_url/docs/all.json" <<'NODE'
const assert = require('node:assert/strict');

async function main() {
  const [targetConfigured, url] = process.argv.slice(2);
  const response = await fetch(url);
  assert.equal(response.status, 200);
  const spec = await response.json();
  const expected = [
    ['/api/v1/appointments', 'get'],
    ['/api/v1/appointments', 'post'],
    ['/api/v1/appointments/{id}/checkin', 'put'],
    ['/api/v1/queue/walk-in', 'post'],
    ['/api/v1/queue', 'get'],
  ];
  const expectedLab = [
    ['/api/v1/lab-requests', 'get'],
    ['/api/v1/lab-requests/{id}', 'get'],
    ['/api/v1/lab-requests/{id}/status', 'put'],
    ['/api/v1/test-catalogue', 'get'],
    ['/api/v1/test-catalogue/{id}', 'get'],
  ];
  // Production disables each service's /docs, so these contracts come only from the image.
  const expectedBundled = [
    ['/api/v1/encounters', 'get'],
    ['/api/v1/encounters', 'post'],
    ['/api/v1/encounters/{id}/soap', 'put'],
    ['/api/v1/encounters/{id}/finalise', 'post'],
    ['/api/v1/icd10/search', 'get'],
    ['/api/v1/prescriptions', 'get'],
    ['/api/v1/reports/clinical/attendance', 'get'],
  ];

  if (targetConfigured !== 'true') {
    for (const [path, method] of [...expected, ...expectedLab, ...expectedBundled]) {
      assert.equal(spec.paths?.[path]?.[method], undefined, `Unconfigured target must not publish ${method.toUpperCase()} ${path}`);
    }
    console.log('Gateway image omits Appointment, Queue, Laboratory, Clinical, Pharmacy and Reporting operations when their API targets are not configured.');
    return;
  }

  for (const [path, method] of [...expected, ...expectedLab, ...expectedBundled]) {
    const operation = spec.paths?.[path]?.[method];
    assert.ok(operation, `Expected ${method.toUpperCase()} ${path} in the image-served contract`);
    assert.deepEqual(operation.security, [{ bearerAuth: [] }], `${method.toUpperCase()} ${path} requires bearer auth`);
  }

  const upstreamResponse = await fetch(new URL('/api/v1/appointments', url));
  assert.equal(upstreamResponse.status, 503, 'Publishing a fallback contract must not imply upstream readiness');
  const laboratoryResponse = await fetch(new URL('/api/v1/lab-requests', url));
  assert.equal(laboratoryResponse.status, 503, 'Publishing a fallback contract must not imply Laboratory readiness');
  console.log('Gateway image publishes configured Appointment, Laboratory, Clinical, Pharmacy and Reporting operations with bearer security and reports offline upstreams as 503.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
NODE
  docker rm -f "$container_id" >/dev/null
  container_id=""
}

check_contract false
check_contract true
