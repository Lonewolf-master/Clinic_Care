import { createRemoteJWKSet, jwtVerify } from 'jose';
import { AppError } from '../utils/errors.js';

export function createAuthMiddleware(config) {
  const jwks = createRemoteJWKSet(new URL(config.jwksUrl));
  return async function authenticate(req, res, next) {
    const match = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') || '');
    if (!match) return next(new AppError(401, 'ERR_UNAUTHENTICATED', 'Bearer token is required'));

    try {
      const { payload } = await jwtVerify(match[1], jwks, {
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
      });
      if (typeof payload.sub !== 'string' || !/^[A-Za-z0-9._:@+-]{1,200}$/.test(payload.sub)) {
        throw new AppError(401, 'ERR_UNAUTHENTICATED', 'Token subject is invalid');
      }
      const roleClaim = payload[config.jwtRoleClaim];
      const roles = typeof roleClaim === 'string' ? [roleClaim] : roleClaim;
      if (!Array.isArray(roles) || roles.length === 0
        || roles.some((role) => typeof role !== 'string' || !role.trim() || role.length > 80)) {
        throw new AppError(401, 'ERR_UNAUTHENTICATED', 'Token role claim is invalid');
      }
      req.user = { id: payload.sub, roles: [...new Set(roles)] };
      return next();
    } catch (error) {
      if (error instanceof AppError) return next(error);
      const unavailableCodes = ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN'];
      if (unavailableCodes.includes(error?.code) || unavailableCodes.includes(error?.cause?.code)
        || ['JWKSTimeout', 'JWKSUnavailable'].includes(error?.name)) {
        return next(new AppError(503, 'ERR_DEPENDENCY_UNAVAILABLE', 'Identity signing keys are unavailable'));
      }
      return next(new AppError(401, 'ERR_UNAUTHENTICATED', 'Bearer token is invalid'));
    }
  };
}

export function requireRoles(...allowedRoles) {
  return function authorize(req, res, next) {
    if (!req.user?.roles?.some((role) => allowedRoles.includes(role))) {
      return next(new AppError(403, 'ERR_FORBIDDEN', 'You are not authorized to perform this action'));
    }
    return next();
  };
}
