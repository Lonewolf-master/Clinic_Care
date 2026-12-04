import express from 'express';
import { authorize } from '../auth/authenticate.js';
import { labRequestController } from '../controllers/lab-request-controller.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/lab-requests — INT-LAB-01..02 (result entry and validation: next batch). */
export function labRequestRoutes(deps) {
  const c = labRequestController(deps);
  const router = express.Router();
  router.get('/', authorize('VIEW_LAB_REQUESTS'), asyncHandler(c.list));
  router.get('/:id', authorize('VIEW_LAB_REQUESTS'), asyncHandler(c.get));
  router.put('/:id/status', authorize('UPDATE_LAB_STATUS'), asyncHandler(c.updateStatus));
  return router;
}
