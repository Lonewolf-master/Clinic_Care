// WHAT: Authenticates portal pages from patient cookies and refreshes once if needed.
// COVERS: patient page credentials and refresh rotation
// USES: cookies, token service, and portal service
import { parseCookies, serializeCookie } from '../lib/cookies.js';

export function authenticatePatientView(tokens, portalService, config) {
  return async (req, res, next) => {
    const cookies = parseCookies(req.headers.cookie);
    try { req.user = tokens.verifyPatient(cookies.cc_patient_token); return next(); }
    catch {
      try {
        if (!cookies.cc_patient_refresh) throw new Error('No refresh token');
        const pair = await portalService.refresh(cookies.cc_patient_refresh);
        const secure = config.nodeEnv === 'production';
        res.append('Set-Cookie', serializeCookie('cc_patient_token', pair.accessToken, { maxAge: pair.expiresIn, secure }));
        res.append('Set-Cookie', serializeCookie('cc_patient_refresh', pair.refreshToken, { maxAge: config.patientRefreshTokenTtlDays * 86400, secure }));
        req.user = tokens.verifyPatient(pair.accessToken);
        return next();
      } catch { return res.redirect(302, '/portal/login'); }
    }
  };
}
