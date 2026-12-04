// WHAT: Adapts patient portal authentication and self-service API requests.
// COVERS: Phase 7 patient-facing JSON API
// USES: patient portal service and photo storage
import { AppError } from '../domain/errors.js';

export function patientPortalController({ portalService, photoStorage, patientService }) {
  const actorFor = (req) => ({ ...req.user, ip: req.ip, requestId: req.requestId });
  return {
    async register(req, res) { return res.success(await portalService.register(req.body, { ip: req.ip, requestId: req.requestId }), {}, 201); },
    async login(req, res) { return res.success(await portalService.login(req.body, { ip: req.ip, requestId: req.requestId })); },
    async requestOtp(req, res) { return res.success(await portalService.requestOtp(req.body, { ip: req.ip, requestId: req.requestId })); },
    async verifyOtp(req, res) { return res.success(await portalService.verifyOtp(req.body, { ip: req.ip, requestId: req.requestId })); },
    async resetPassword(req, res) { return res.success(await portalService.resetPassword(req.body, { ip: req.ip, requestId: req.requestId })); },
    async refresh(req, res) { return res.success(await portalService.refresh(req.body.refreshToken)); },
    async logout(req, res) { return res.success(await portalService.logout(req.user.sub, req.body.refreshToken, actorFor(req))); },
    async me(req, res) { return res.success(await portalService.getMe(req.user.sub, actorFor(req))); },
    async updateMe(req, res) { return res.success(await portalService.updateMe(req.user.sub, req.body, actorFor(req))); },
    async uploadPhoto(req, res) {
      if (req.get('content-type')?.split(';')[0] !== 'image/jpeg') throw new AppError('ERR_UNSUPPORTED_MEDIA_TYPE', 'JPEG files are required.');
      const bytes = req.body;
      if (!Buffer.isBuffer(bytes) || bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new AppError('ERR_VALIDATION', 'The uploaded file is not a valid JPEG.');
      if (bytes.length > 2 * 1024 * 1024) throw new AppError('ERR_PAYLOAD_TOO_LARGE', 'Photo exceeds 2 MB.');
      const patient = await patientService.get(req.user.sub, actorFor(req));
      await photoStorage.save(patient.patientId, bytes);
      const row = await patientService.setPhoto(patient.patientId, `/api/v1/patient-portal/me/photo`, actorFor(req));
      return res.success({ photoUrl: row.photoUrl });
    },
    async downloadPhoto(req, res) {
      const patient = await patientService.get(req.user.sub, actorFor(req));
      const bytes = await photoStorage.get(patient.patientId);
      if (!bytes) throw new AppError('ERR_NOT_FOUND', 'Photo not found.');
      return res.type('image/jpeg').set('Cache-Control', 'no-store').send(bytes);
    }
  };
}
