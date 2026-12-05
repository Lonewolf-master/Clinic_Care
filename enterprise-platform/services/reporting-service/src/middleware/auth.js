import { createRemoteJWKSet, jwtVerify } from 'jose';
import { AppError } from '../utils/errors.js';

export function createAuthMiddleware(config) {
  const jwks = createRemoteJWKSet(new URL(config.jwksUrl));

  return async function authenticate(req, res, next) {
    const header = req.get('authorization');
    const match = header && /^Bearer ([^\s]+)$/i.exec(header);
    if (!match) return next(new AppError(401, 'ERR_UNAUTHENTICATED', 'Bearer token is required'));

    try {
      const { payload } = await jwtVerify(match[1], jwks, {
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
      });
      if (typeof payload.sub !== 'string' || !/^[A-Za-z0-9._:@+-]{1,200}$/.test(payload.sub)) {
        throw new AppError(401, 'ERR_UNAUTHENTICATED', 'Token subject is invalid');
      }
      const claim = payload[config.jwtRoleClaim];
      const roles = typeof claim === 'string' ? [claim] : claim;
      if (!Array.isArray(roles) || roles.length === 0 || roles.some((role) => typeof role !== 'string')) {
        throw new AppError(401, 'ERR_UNAUTHENTICATED', 'Token role claim is invalid');
      }
      const deniedPermissions = payload.deniedPermissions ?? [];
      if (!Array.isArray(deniedPermissions) || deniedPermissions.some((action) => typeof action !== 'string')) {
        throw new AppError(401, 'ERR_UNAUTHENTICATED', 'Token deniedPermissions claim is invalid');
      }
      if (payload.permissions !== undefined
        && (!Array.isArray(payload.permissions) || payload.permissions.some((action) => typeof action !== 'string'))) {
        throw new AppError(401, 'ERR_UNAUTHENTICATED', 'Token permissions claim is invalid');
      }
      req.user = {
        id: payload.sub,
        roles: [...new Set(roles)],
        ...(payload.permissions === undefined ? {} : { permissions: payload.permissions }),
        deniedPermissions,
      };
      return next();
    } catch (error) {
      if (error instanceof AppError) return next(error);
      const causeCode = error?.cause?.code;
      const unavailable = [
        'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN',
        'ERR_JWKS_TIMEOUT', 'ERR_JWKS_FETCH_FAILED',
      ].includes(error?.code) || [
        'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN',
      ].includes(causeCode) || ['JWKSTimeout', 'JWKSUnavailable'].includes(error?.name)
        || (error?.name === 'TypeError' && error?.cause);
      if (unavailable) {
        return next(new AppError(503, 'ERR_DEPENDENCY_UNAVAILABLE', 'Identity signing keys are unavailable'));
      }
      return next(new AppError(401, 'ERR_UNAUTHENTICATED', 'Bearer token is invalid'));
    }
  };
}

export function requireRoles(action, ...allowedRoles) {
  return function authorize(req, res, next) {
    if ((Array.isArray(req.user?.permissions) && !req.user.permissions.includes(action))
      || req.user?.deniedPermissions?.includes(action)
      || !req.user?.roles?.some((role) => allowedRoles.includes(role))) {
      return next(new AppError(403, 'ERR_FORBIDDEN', 'You are not authorized to access this report'));
    }
    return next();
  };
}
