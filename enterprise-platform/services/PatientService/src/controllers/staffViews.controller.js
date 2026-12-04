// WHAT: Renders staff patient pages and performs Post-Redirect-Get actions.
// COVERS: staff MVC views for registry, patient details, history, and card
// USES: patient services, presenter, and EJS views
import { AppError } from '../domain/errors.js';
import { presentPatient, presentSearchPatient } from '../presenters/patient.presenter.js';
import { can } from '../config/role-policy.js';

function actor(req) { return { ...req.user, requestId: req.requestId, ip: req.ip }; }
export function staffViewsController({ patientService, historyService, photoStorage }) {
  return {
    async search(req, res) {
      const result = req.query.q ? await patientService.search({ q: req.query.q, page: req.query.page, pageSize: req.query.pageSize }, actor(req)) : { rows: [], total: 0, page: 1, pageSize: 20 };
      return res.render('staff/patients/search', { results: result.rows.map((row) => presentSearchPatient(row, req.user.role)), query: req.query.q ?? '', page: result.page, pageSize: result.pageSize, total: result.total, canRegister: can(req.user.role, 'register') });
    },
    registerPage(req, res) { return res.render('staff/patients/register', { values: {}, errors: [], duplicate: null }); },
    async register(req, res) {
      let payload = { ...req.body };
      if (payload.duplicateResolution) {
        try { payload.duplicateResolution = JSON.parse(payload.duplicateResolution); } catch { payload.duplicateResolution = {}; }
      }
      if (payload.confirmedDistinctPerson === 'on' && payload.duplicateResolution) payload.duplicateResolution.confirmedDistinctPerson = true;
      delete payload.confirmedDistinctPerson;
      try {
        const { patient, existing } = await patientService.register(payload, actor(req));
        if (existing) return res.redirect(303, `/staff/patients/${patient.patientId}`);
        return res.redirect(303, `/staff/patients/${patient.patientId}?msg=registered`);
      } catch (error) {
        if (error.code === 'ERR_DUPLICATE_CANDIDATES') return res.status(409).render('staff/patients/duplicate-warning', { values: payload, duplicate: error.details?.candidates ?? [], errors: [] });
        if (error.code === 'ERR_VALIDATION') return res.status(400).render('staff/patients/register', { values: req.body, errors: error.fields ?? [], duplicate: null });
        throw error;
      }
    },
    async detail(req, res) {
      const patient = await patientService.get(req.params.patientId, actor(req));
      return res.render('staff/patients/detail', {
        patient: presentPatient(patient, req.user.role),
        canEdit: can(req.user.role, 'update'), canDeactivate: can(req.user.role, 'deactivate'),
        canCard: can(req.user.role, 'barcode'), canHistory: can(req.user.role, 'history'),
        canSeeDeactivationReason: can(req.user.role, 'showDeactivationReason'),
        msg: ['registered','updated','deactivated','photo_saved'].includes(req.query.msg) ? req.query.msg : null
      });
    },
    async editPage(req, res) {
      const patient = await patientService.get(req.params.patientId, actor(req));
      return res.render('staff/patients/edit', { patient: presentPatient(patient, req.user.role), values: patient, errors: [] });
    },
    async edit(req, res) {
      try {
        const updated = await patientService.update(req.params.patientId, req.body, actor(req));
        return res.redirect(303, `/staff/patients/${updated.patientId}?msg=updated`);
      } catch (error) {
        if (error.code === 'ERR_VALIDATION') {
          const patient = await patientService.get(req.params.patientId, actor(req));
          return res.status(400).render('staff/patients/edit', { patient, values: req.body, errors: error.fields ?? [] });
        }
        throw error;
      }
    },
    async deactivatePage(req, res) {
      const patient = await patientService.get(req.params.patientId, actor(req));
      return res.render('staff/patients/deactivate', { patient, errors: [] });
    },
    async deactivate(req, res) {
      const row = await patientService.deactivate(req.params.patientId, req.body, actor(req));
      return res.redirect(303, `/staff/patients/${row.patientId}?msg=deactivated`);
    },
    async card(req, res) {
      return res.render('staff/patients/card', { card: await patientService.barcode(req.params.patientId, actor(req)) });
    },
    async history(req, res) {
      const result = await historyService.get(req.params.patientId, req.query, actor(req));
      return res.render('staff/patients/history', result);
    },
    async photo(req, res) {
      const patient = await patientService.get(req.params.patientId, actor(req));
      if (req.method === 'POST') {
        if (req.get('content-type')?.split(';')[0] !== 'image/jpeg') throw new AppError('ERR_UNSUPPORTED_MEDIA_TYPE', 'JPEG files are required.');
        const bytes = req.body;
        if (!Buffer.isBuffer(bytes) || bytes.length < 3 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new AppError('ERR_VALIDATION', 'Invalid JPEG file.');
        await photoStorage.save(patient.patientId, bytes);
        const updated = await patientService.setPhoto(patient.patientId, `/api/v1/patients/${patient.patientId}/photo`, actor(req));
        return res.success({ photoUrl: updated.photoUrl });
      }
      const bytes = await photoStorage.get(patient.patientId);
      if (!bytes) throw new AppError('ERR_NOT_FOUND', 'Photo not found.');
      return res.type('image/jpeg').send(bytes);
    }
  };
}
