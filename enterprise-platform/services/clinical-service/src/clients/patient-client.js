import { AppError } from '../http/errors.js';

const unavailable = () => new AppError(503, 'ERR_SERVICE_UNAVAILABLE', 'PATIENT_SERVICE_UNAVAILABLE', { details: { service: 'patient-service' } });

/**
 * SRS-BRL-02 lookup at encounter creation (integrations.md §1, SRS-INT-21): Patient Service
 * GET /api/v1/patients/{id}, forwarding the caller's bearer token and correlation id.
 * Returns 'ACTIVE' | 'INACTIVE' | 'NOT_FOUND', or 'UNCHECKED' when PATIENT_SVC_URL is not set
 * (OD-CLN-006). Unreachable or refusing (5xx, 401/403, timeout) → 503: fail fast, never create an
 * encounter on an unverified patient.
 */
export function createPatientClient({ patientSvcUrl, timeoutMs = 3000, fetchImpl = fetch }) {
  return {
    enabled: Boolean(patientSvcUrl),
    async patientStatus(patientId, { token, correlationId } = {}) {
      if (!patientSvcUrl) return 'UNCHECKED';
      let res;
      try {
        res = await fetchImpl(new URL(`/api/v1/patients/${patientId}`, patientSvcUrl), {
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
      if (res.status === 404) return 'NOT_FOUND';
      if (!res.ok) throw unavailable();
      const body = await res.json().catch(() => null);
      const p = body?.data ?? body;
      if (!p || typeof p !== 'object') throw unavailable();
      return p.isActive === true || String(p.status ?? '').toUpperCase() === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE';
    },
  };
}
