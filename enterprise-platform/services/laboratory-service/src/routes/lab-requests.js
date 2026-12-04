import express from 'express';
import { authorize } from '../auth/authenticate.js';
import { labRequestController } from '../controllers/lab-request-controller.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/lab-requests — INT-LAB-01..04, FR-LAB-05. */
export function labRequestRoutes(deps) {
  const c = labRequestController(deps);
  const router = express.Router();
  router.get('/', authorize('VIEW_LAB_REQUESTS'), asyncHandler(c.list));
  router.get('/:id', authorize('VIEW_LAB_REQUESTS'), asyncHandler(c.get));
  router.put('/:id/status', authorize('UPDATE_LAB_STATUS'), asyncHandler(c.updateStatus));
  router.put('/:id/result', authorize('ENTER_RESULT'), asyncHandler(c.enterResult));
  router.put('/:id/validate', authorize('VALIDATE_RESULT'), asyncHandler(c.validate));
  router.get('/:id/report', authorize('PRINT_REPORT'), asyncHandler(c.report));
  return router;
}
