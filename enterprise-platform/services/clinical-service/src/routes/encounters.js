import express from 'express';
import { authorize } from '../auth/authenticate.js';
import { requireInternal } from '../auth/internal.js';
import { encounterController } from '../controllers/encounter-controller.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/encounters — INT-CLN-01..04, FR-CLN-01..07, FR-CLN-09. */
export function encounterRoutes(deps) {
  const c = encounterController(deps);
  const router = express.Router();
  router.post('/', authorize('CREATE_ENCOUNTER'), asyncHandler(c.create));
  router.get('/', authorize('VIEW_ENCOUNTER'), asyncHandler(c.list));
  router.get('/:id', authorize('VIEW_ENCOUNTER'), asyncHandler(c.get));
  router.put('/:id/soap', authorize('WRITE_SOAP'), asyncHandler(c.saveSoap));
  router.post('/:id/vitals', authorize('RECORD_VITALS'), asyncHandler(c.recordVitals));
  router.post('/:id/diagnoses', authorize('MANAGE_DIAGNOSES'), asyncHandler(c.addDiagnosis));
  router.delete('/:id/diagnoses/:diagnosisId', authorize('MANAGE_DIAGNOSES'), asyncHandler(c.removeDiagnosis));
  router.post('/:id/prescriptions', authorize('CREATE_PRESCRIPTION'), asyncHandler(c.createPrescription));
  router.post('/:id/lab-requests', authorize('CREATE_LAB_REQUEST'), asyncHandler(c.createLabRequest));
  router.post('/:id/referrals', authorize('CREATE_REFERRAL'), asyncHandler(c.createReferral));
  router.post('/:id/finalise', authorize('FINALISE_ENCOUNTER'), asyncHandler(c.finalise));
  router.post('/:id/unlock', authorize('UNLOCK_ENCOUNTER'), asyncHandler(c.unlock));
  return router;
}

/** /api/v1/icd10 — FR-CLN-03 search over the bundled catalogue. */
export function icd10Routes(deps) {
  const c = encounterController(deps);
  const router = express.Router();
  router.get('/search', authorize('SEARCH_ICD10'), asyncHandler(c.searchIcd10));
  return router;
}

/** /api/v1/internal — service-to-service only (X-Internal-Token); the gateway does not route it. */
export function internalRoutes(deps) {
  const c = encounterController(deps);
  const router = express.Router();
  router.use(requireInternal(deps));
  router.post('/events', asyncHandler(c.receiveEvent));
  return router;
}
