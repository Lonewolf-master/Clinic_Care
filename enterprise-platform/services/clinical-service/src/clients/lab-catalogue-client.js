import { AppError } from '../http/errors.js';

const unavailable = () => new AppError(503, 'ERR_SERVICE_UNAVAILABLE', 'LAB_SERVICE_UNAVAILABLE', { details: { service: 'laboratory-service' } });

/**
 * FR-CLN-06 test lookup: laboratory-svc GET /api/v1/test-catalogue/{id} with the doctor's bearer token
 * (DOCTOR may read the catalogue). Returns { testId, testName, isActive }, null for an unknown test, or
 * undefined when LABORATORY_SVC_URL is not set (the request's testName is used as given). Unreachable or
 * refusing → 503: no lab request is created for a test nobody can confirm.
 */
export function createLabCatalogueClient({ laboratorySvcUrl, timeoutMs = 3000, fetchImpl = fetch }) {
  return {
    enabled: Boolean(laboratorySvcUrl),
    async findTest(testId, { token, correlationId } = {}) {
      if (!laboratorySvcUrl) return undefined;
      let res;
      try {
        res = await fetchImpl(new URL(`/api/v1/test-catalogue/${testId}`, laboratorySvcUrl), {
          headers: {
            accept: 'application/json', 'x-service-name': 'clinical-svc',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            ...(correlationId ? { 'x-correlation-id': correlationId } : {}),
          },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw unavailable();
      }
      if (res.status === 404) return null;
      if (!res.ok) throw unavailable();
      const body = await res.json().catch(() => null);
      const test = body?.data ?? body;
      if (!test || typeof test.testName !== 'string') throw unavailable();
      return { testId: test.testId ?? testId, testName: test.testName, isActive: test.isActive !== false };
    },
  };
}
