// WHAT: Authenticates staff pages from the HttpOnly staff cookie only.
// COVERS: staff page credentials and login redirect
// USES: cookie parser and token service
import { parseCookies } from '../lib/cookies.js';

export function authenticateStaffView(tokens, config) {
  return async (req, res, next) => {
    try {
      const token = parseCookies(req.headers.cookie).cc_staff_token;
      if (!token) throw new Error('missing');
      req.user = await tokens.verifyStaff(token);
      next();
    } catch (error) {
      // Identity being unreachable is an outage (503), not an expired session: do not send staff to log in again.
      if (error?.code === 'ERR_SERVICE_UNAVAILABLE') return next(error);
      res.redirect(302, config.staffLoginUrl);
    }
  };
}
