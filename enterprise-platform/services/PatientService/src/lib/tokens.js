// WHAT: Verifies identity-service staff tokens and issues/verifies the separate patient JWT realm.
// COVERS: SRS-SEC-03, realm separation, OPEN(STAFF-TOKEN-SHAPE), OPEN(PORTAL-API)
// USES: jose (staff, RS256 via a pinned identity public key or identity's JWKS) and jsonwebtoken (patient realm, HS256)
import jwt from 'jsonwebtoken';
import { createPublicKey } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { STAFF_ROLES } from '../config/role-policy.js';
import { AppError } from '../domain/errors.js';

const unauthenticated = () => new AppError('ERR_UNAUTHENTICATED', 'Authentication is required.');
const stringList = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');

/**
 * Staff tokens are issued by identity-service (RS256) and checked against a pinned public key or its JWKS
 * (`config.staffJwks` may supply a key resolver directly, as the tests do). The issuer is always
 * checked; the audience only when STAFF_JWT_AUDIENCE is set, because identity tokens carry no `aud`.
 * Patient tokens are this service's own HS256 realm and are only used when the portal is enabled.
 */
export function createTokenService(config) {
  // A pinned public key is a locally configured trust anchor and takes precedence over the network JWKS.
  const staffKeys = config.staffJwks
    ?? (config.staffPublicKey ? createPublicKey(config.staffPublicKey) : null)
    ?? (config.jwksUrl ? createRemoteJWKSet(new URL(config.jwksUrl)) : null);
  const staffOptions = {
    algorithms: ['RS256'],
    issuer: config.jwtIssuer,
    ...(config.staffJwtAudience ? { audience: config.staffJwtAudience } : {})
  };

  async function verifyStaff(token) {
    if (!staffKeys || !config.jwtIssuer) throw unauthenticated();
    let claims;
    try {
      ({ payload: claims } = await jwtVerify(token, staffKeys, staffOptions));
    } catch (error) {
      // A JWKS fetch that never got an answer (timeout, refused, DNS) is an outage, not a bad token.
      if (['JWKSTimeout', 'JWKSUnavailable'].includes(error?.name)
        || (error instanceof TypeError && error.message === 'fetch failed')) {
        throw new AppError('ERR_SERVICE_UNAVAILABLE', 'Identity signing keys are unavailable.');
      }
      throw unauthenticated();
    }
    // A password-change or MFA token carries `scope` and no role: it is not a staff session.
    if (typeof claims.sub !== 'string' || !claims.sub || claims.scope !== undefined
      || !STAFF_ROLES.includes(claims.role)) throw unauthenticated();
    if (claims.permissions !== undefined && !stringList(claims.permissions)) throw unauthenticated();
    if (claims.deniedPermissions !== undefined && !stringList(claims.deniedPermissions)) throw unauthenticated();
    return { ...claims, deniedPermissions: claims.deniedPermissions ?? [] };
  }

  const patientIssuer = config.patientJwtIssuer ? { issuer: config.patientJwtIssuer } : {};

  function verifyPatientRealm(token, scope) {
    try {
      if (!config.patientJwtSecret) throw new Error('portal disabled');
      const claims = jwt.verify(token, config.patientJwtSecret, { algorithms: ['HS256'], audience: config.patientJwtAudience, ...patientIssuer });
      if (!claims.sub || claims.role !== 'PATIENT' || claims.scp !== scope) throw new Error('invalid claims');
      return claims;
    } catch { throw unauthenticated(); }
  }

  return {
    verifyStaff,
    verifyPatient: (token) => verifyPatientRealm(token, 'access'),
    verifyReset: (token) => verifyPatientRealm(token, 'password-reset'),
    signPatient(patientId, scope = 'access', expiresIn = config.patientAccessTokenTtlSeconds) {
      const claims = { sub: patientId, role: 'PATIENT', scp: scope };
      return jwt.sign(claims, config.patientJwtSecret, { algorithm: 'HS256', audience: config.patientJwtAudience, expiresIn, ...patientIssuer });
    }
  };
}
