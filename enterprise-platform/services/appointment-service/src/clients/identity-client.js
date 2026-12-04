import { ROLES } from '../auth/permissions.js';
import { notFound } from '../http/errors.js';
import { getJson, unwrap } from './http-json.js';

function hasDoctorRole(user) {
  const roles = Array.isArray(user.roles) ? user.roles : [user.role];
  return roles.includes(ROLES.DOCTOR);
}

/**
 * Identity Service client — CC-M2-SPEC-v1.0 §6.3, against identity-svc (M9)
 * `GET /api/v1/users/{id}` (operationId getUser). That endpoint is ADMIN-only for user tokens, so this
 * service authenticates as a service with `X-Internal-Token` (IDENTITY_INTERNAL_TOKEN), not with the
 * caller's token. Without an internal token the caller's token is forwarded (works for ADMIN callers only).
 */
export class IdentityClient {
  constructor({ baseUrl, internalToken = '', serviceName = 'appointment-svc', fetchImpl = fetch, timeoutMs = 3000 }) {
    this.baseUrl = baseUrl;
    this.internalToken = internalToken;
    this.serviceName = serviceName;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  /**
   * Returns `{ doctorId, doctorName }`. A missing user, a deactivated user, or one without the
   * DOCTOR role raises 404 DOCTOR_NOT_FOUND.
   */
  async getDoctor(doctorId, { token } = {}) {
    const { status, body } = await getJson({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      path: `/api/v1/users/${encodeURIComponent(doctorId)}`,
      ...(this.internalToken
        ? { headers: { 'x-internal-token': this.internalToken, 'x-service-name': this.serviceName } }
        : { token }),
      timeoutMs: this.timeoutMs,
      serviceName: 'Identity Service',
    });
    const user = status === 200 ? unwrap(body) : null;
    if (!user || user.isActive === false || !hasDoctorRole(user)) {
      throw notFound('DOCTOR_NOT_FOUND', 'Doctor does not exist or user does not have the Doctor role');
    }
    const name = user.fullName ?? user.name ?? [user.firstName, user.lastName].filter(Boolean).join(' ');
    return { doctorId: user.userId ?? user.id ?? doctorId, doctorName: (name || '').trim() };
  }
}
