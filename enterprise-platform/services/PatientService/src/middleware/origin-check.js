// WHAT: Rejects cross-site state-changing page requests.
// COVERS: CSRF protection for cookie-authenticated pages
// USES: configured allowed origins and AppError
import { AppError } from '../domain/errors.js';

export function originCheck(config) {
  return (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    const origin = req.get('origin');
    const fetchSite = req.get('sec-fetch-site');
    const allowed = origin ? config.allowedOrigins.includes(origin)
      : fetchSite ? fetchSite === 'same-origin' : false;
    return allowed ? next() : next(new AppError('ERR_CSRF', 'This request could not be verified.'));
  };
}
