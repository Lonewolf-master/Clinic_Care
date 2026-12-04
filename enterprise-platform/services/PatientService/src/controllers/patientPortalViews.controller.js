// WHAT: Renders portal workflows and manages secure login/logout cookies.
// COVERS: patient portal MVC forms
// USES: portal service and cookie helpers
import { parseCookies, serializeCookie, clearCookie } from '../lib/cookies.js';

export function patientPortalViewsController({ portalService, patientService, photoStorage, config }) {
  const secure = config.nodeEnv === 'production';
  const actorFor = (req) => ({ ...req.user, ip: req.ip, requestId: req.requestId });
  return {
    registerPage(req, res) { res.render('portal/register', { values: {}, errors: [] }); },
    async register(req, res) {
      try { await portalService.register(req.body, { ip: req.ip, requestId: req.requestId }); return res.redirect(303, '/portal/verify-phone'); }
      catch (error) {
        if (error.code === 'ERR_REGISTRATION_NOT_POSSIBLE') return res.status(409).render('portal/register', { values: {}, errors: [{ message: 'Please visit the clinic desk to register.' }] });
        if (error.code === 'ERR_VALIDATION') return res.status(400).render('portal/register', { values: req.body, errors: error.fields ?? [] });
        throw error;
      }
    },
    verifyPage(req, res) { res.render('portal/verify-phone', { errors: [] }); },
    async verify(req, res) {
      try { await portalService.verifyOtp({ ...req.body, purpose: 'PHONE_VERIFICATION' }, { ip: req.ip, requestId: req.requestId }); return res.redirect(303, '/portal/login'); }
      catch { return res.status(400).render('portal/verify-phone', { errors: [{ message: 'The code is invalid or expired.' }] }); }
    },
    loginPage(req, res) { res.render('portal/login', { errors: [] }); },
    async login(req, res) {
      try {
        const pair = await portalService.login(req.body, { ip: req.ip, requestId: req.requestId });
        res.append('Set-Cookie', serializeCookie('cc_patient_token', pair.accessToken, { maxAge: pair.expiresIn, secure }));
        res.append('Set-Cookie', serializeCookie('cc_patient_refresh', pair.refreshToken, { maxAge: config.patientRefreshTokenTtlDays * 86400, secure }));
        return res.redirect(303, '/portal/me');
      } catch (error) {
        return res.status(error.status === 423 ? 423 : 400).render('portal/login', { errors: [{ message: error.message }] });
      }
    },
    forgotPage(req, res) { res.render('portal/forgot-password', { errors: [] }); },
    async forgot(req, res) {
      await portalService.requestOtp({ ...req.body, purpose: 'PASSWORD_RESET' }, { ip: req.ip, requestId: req.requestId });
      return res.redirect(303, '/portal/reset-password');
    },
    resetPage(req, res) { res.render('portal/reset-password', { errors: [] }); },
    async reset(req, res) {
      try {
        const { resetToken } = await portalService.verifyOtp({ ...req.body, purpose: 'PASSWORD_RESET' }, { ip: req.ip, requestId: req.requestId });
        await portalService.resetPassword({ resetToken, newPassword: req.body.newPassword }, { ip: req.ip, requestId: req.requestId });
        return res.redirect(303, '/portal/login?msg=password_changed');
      } catch { return res.status(400).render('portal/reset-password', { errors: [{ message: 'The code or password is invalid.' }] }); }
    },
    async me(req, res) { return res.render('portal/me', { patient: await portalService.getMe(req.user.sub, { ...req.user, ip: req.ip, requestId: req.requestId }) }); },
    async editPage(req, res) { return res.render('portal/edit', { patient: await portalService.getMe(req.user.sub, { ...req.user, ip: req.ip, requestId: req.requestId }), errors: [] }); },
    async edit(req, res) {
      try { await portalService.updateMe(req.user.sub, req.body, actorFor(req)); return res.redirect(303, '/portal/me?msg=updated'); }
      catch (error) { return res.status(400).render('portal/edit', { patient: await portalService.getMe(req.user.sub, actorFor(req)), errors: [{ message: error.message }] }); }
    },
    async logout(req, res) {
      const cookies = parseCookies(req.headers.cookie);
      await portalService.logout(req.user.sub, cookies.cc_patient_refresh, actorFor(req));
      res.append('Set-Cookie', clearCookie('cc_patient_token', secure));
      res.append('Set-Cookie', clearCookie('cc_patient_refresh', secure));
      return res.redirect(303, '/portal/login');
    },
    async photo(req, res) {
      const patient = await patientService.get(req.user.sub, actorFor(req));
      if (req.method === 'POST') {
        if (req.get('content-type')?.split(';')[0] !== 'image/jpeg') return res.status(415).end();
        await photoStorage.save(patient.patientId, req.body);
        await patientService.setPhoto(patient.patientId, '/api/v1/patient-portal/me/photo', actorFor(req));
        return res.redirect(303, '/portal/me?msg=photo_saved');
      }
      const bytes = await photoStorage.get(patient.patientId);
      if (!bytes) return res.status(404).end();
      return res.type('image/jpeg').send(bytes);
    }
  };
}
