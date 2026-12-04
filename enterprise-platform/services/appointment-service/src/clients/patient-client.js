import { notFound } from '../http/errors.js';
import { getJson, unwrap } from './http-json.js';

function fullName(p) {
  if (typeof p.fullName === 'string' && p.fullName.trim()) return p.fullName.trim();
  if (typeof p.name === 'string' && p.name.trim()) return p.name.trim();
  return [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ').trim();
}

/**
 * Patient Service (M1) client — CC-M2-SPEC-v1.0 §6.3.
 * The M1 response shape is not fixed yet (OD-01), so field names are read tolerantly.
 */
export class PatientClient {
  constructor({ baseUrl, fetchImpl = fetch, timeoutMs = 3000 }) {
    this.baseUrl = baseUrl;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  /**
   * Returns `{ patientId, patientName, patientPhone }` for an ACTIVE patient.
   * Missing or inactive patients raise 404 PATIENT_NOT_FOUND.
   */
  async getPatient(patientId, { token } = {}) {
    const { status, body } = await getJson({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      path: `/api/patients/${encodeURIComponent(patientId)}`,
      token,
      timeoutMs: this.timeoutMs,
      serviceName: 'Patient Service',
    });
    const patient = status === 200 ? unwrap(body) : null;
    const active = patient && (patient.status ?? 'ACTIVE').toString().toUpperCase() === 'ACTIVE';
    if (!active) throw notFound('PATIENT_NOT_FOUND', 'Patient does not exist or is not active');

    const phone = patient.phone ?? patient.phoneNumber ?? patient.patientPhone ?? null;
    return {
      patientId: patient.patientId ?? patient.id ?? patientId,
      patientName: fullName(patient),
      patientPhone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
    };
  }

  /**
   * Looks up several patients for calendar/queue enrichment. Unknown or
   * unreachable patients map to null instead of failing the whole list.
   */
  async getPatientsByIds(ids, { token } = {}) {
    const unique = [...new Set(ids)];
    const entries = await Promise.all(
      unique.map(async (id) => {
        try {
          return [id, await this.getPatient(id, { token })];
        } catch {
          return [id, null];
        }
      }),
    );
    return new Map(entries);
  }
}
