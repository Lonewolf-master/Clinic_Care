// WHAT: Issues and verifies isolated staff and patient JWT realms.
// COVERS: SRS-SEC-03, realm separation, OPEN(STAFF-TOKEN-SHAPE), OPEN(PORTAL-API)
// USES: jsonwebtoken
import jwt from 'jsonwebtoken';
import { STAFF_ROLES } from '../config/role-policy.js';
import { AppError } from '../domain/errors.js';

export function createTokenService(config) {
  const common = config.jwtIssuer ? { issuer: config.jwtIssuer } : {};
  function verify(token, realm, scope) {
    try {
      const staff = realm === 'staff';
      const secret = staff ? config.staffJwtSecret : config.patientJwtSecret;
      const audience = staff ? config.staffJwtAudience : config.patientJwtAudience;
      const claims = jwt.verify(token, secret, { algorithms: ['HS256'], audience, ...common });
      if (!claims.sub || (staff && !STAFF_ROLES.includes(claims.role)) ||
        (!staff && (claims.role !== 'PATIENT' || claims.scp !== scope))) throw new Error('invalid claims');
      if (staff && claims.deniedPermissions !== undefined
        && (!Array.isArray(claims.deniedPermissions) || claims.deniedPermissions.some((action) => typeof action !== 'string'))) {
        throw new Error('invalid deniedPermissions claim');
      }
      if (staff && claims.permissions !== undefined
        && (!Array.isArray(claims.permissions) || claims.permissions.some((action) => typeof action !== 'string'))) {
        throw new Error('invalid permissions claim');
      }
      return staff ? { ...claims, deniedPermissions: claims.deniedPermissions ?? [] } : claims;
    } catch { throw new AppError('ERR_UNAUTHENTICATED', 'Authentication is required.'); }
  }
  return {
    verifyStaff: (token) => verify(token, 'staff'),
    verifyPatient: (token) => verify(token, 'patient', 'access'),
    verifyReset: (token) => verify(token, 'patient', 'password-reset'),
    signPatient(patientId, scope = 'access', expiresIn = config.patientAccessTokenTtlSeconds) {
      const claims = { sub: patientId, role: 'PATIENT', scp: scope };
      return jwt.sign(claims, config.patientJwtSecret, { algorithm: 'HS256', audience: config.patientJwtAudience, expiresIn, ...common });
    },
    signStaff(claims, expiresIn = '1h') {
      return jwt.sign(claims, config.staffJwtSecret, { algorithm: 'HS256', audience: config.staffJwtAudience, expiresIn, ...common });
    }
  };
}
