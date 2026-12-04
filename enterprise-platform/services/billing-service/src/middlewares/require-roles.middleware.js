import { forbidden } from '../domain/errors.js';

export function requireRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth || !allowedRoles.some((role) => req.auth.roles.includes(role))) {
      return next(forbidden());
    }
    return next();
  };
}
