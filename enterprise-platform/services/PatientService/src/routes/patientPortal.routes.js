// WHAT: Registers public and patient-authenticated portal JSON endpoints.
// COVERS: Phase 7 portal API contract
// USES: patient portal controller and patient realm middleware
import { Router } from 'express';
import { asyncHandler as wrap } from '../lib/async-handler.js';

export function patientPortalRoutes(controller, authenticate) {
  const router = Router();
  router.post('/patient-auth/register', wrap(controller.register));
  router.post('/patient-auth/login', wrap(controller.login));
  router.post('/patient-auth/otp/request', wrap(controller.requestOtp));
  router.post('/patient-auth/otp/verify', wrap(controller.verifyOtp));
  router.post('/patient-auth/password/reset', wrap(controller.resetPassword));
  router.post('/patient-auth/refresh', wrap(controller.refresh));
  router.post('/patient-auth/logout', authenticate, wrap(controller.logout));
  router.get('/patient-portal/me/photo', authenticate, wrap(controller.downloadPhoto));
  router.post('/patient-portal/me/photo', authenticate, wrap(controller.uploadPhoto));
  router.get('/patient-portal/me', authenticate, wrap(controller.me));
  router.patch('/patient-portal/me', authenticate, wrap(controller.updateMe));
  return router;
}
