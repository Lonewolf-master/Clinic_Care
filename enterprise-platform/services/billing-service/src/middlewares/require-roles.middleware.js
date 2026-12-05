import { forbidden } from '../domain/errors.js';

export function requireRoles(action, ...allowedRoles) {
  return (req, _res, next) => {
    if ((Array.isArray(req.auth?.permissions) && !req.auth.permissions.includes(action))
      || req.auth?.deniedPermissions?.includes(action)
      || !req.auth || !allowedRoles.some((role) => req.auth.roles.includes(role))) {
      return next(forbidden());
    }
    return next();
  };
}
