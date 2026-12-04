import express from 'express';
import { authorize } from '../auth/authenticate.js';
import { encounterController } from '../controllers/encounter-controller.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/encounters — INT-CLN-01..02, FR-CLN-01..04, FR-CLN-09 (orders: next batch). */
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
