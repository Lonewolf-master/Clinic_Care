import { ROLES } from '../auth/permissions.js';
import { notFound } from '../http/errors.js';
import { getJson, unwrap } from './http-json.js';

function hasDoctorRole(user) {
  const roles = Array.isArray(user.roles) ? user.roles : [user.role];
  return roles.includes(ROLES.DOCTOR);
}

/** Identity Service client — CC-M2-SPEC-v1.0 §6.3. */
export class IdentityClient {
  constructor({ baseUrl, fetchImpl = fetch, timeoutMs = 3000 }) {
    this.baseUrl = baseUrl;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  /**
   * Returns `{ doctorId, doctorName }`. A missing user, or one without the
   * Doctor role, raises 404 DOCTOR_NOT_FOUND.
   */
  async getDoctor(doctorId, { token } = {}) {
    const { status, body } = await getJson({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      path: `/api/users/${encodeURIComponent(doctorId)}`,
      token,
      timeoutMs: this.timeoutMs,
      serviceName: 'Identity Service',
    });
    const user = status === 200 ? unwrap(body) : null;
    if (!user || !hasDoctorRole(user)) {
      throw notFound('DOCTOR_NOT_FOUND', 'Doctor does not exist or user does not have the Doctor role');
    }
    const name = user.fullName ?? user.name ?? [user.firstName, user.lastName].filter(Boolean).join(' ');
    return { doctorId: user.userId ?? user.id ?? doctorId, doctorName: (name || '').trim() };
  }
}
