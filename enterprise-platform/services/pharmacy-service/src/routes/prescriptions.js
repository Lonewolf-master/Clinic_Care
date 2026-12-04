import express from 'express';
import { authorize } from '../auth/authenticate.js';
import { prescriptionController } from '../controllers/prescription-controller.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/prescriptions — queue (FR-PHA-01), dispense (FR-PHA-02), cancel (FR-PHA-05 / OD-PHA-004). */
export function prescriptionRoutes(deps) {
  const c = prescriptionController(deps);
  const router = express.Router();
  router.get('/', authorize('VIEW_PRESCRIPTIONS'), asyncHandler(c.list));
  router.get('/:id', authorize('VIEW_PRESCRIPTIONS'), asyncHandler(c.get));
  router.post('/:id/dispense', authorize('DISPENSE'), asyncHandler(c.dispense));
  router.post('/:id/cancel', authorize('CANCEL_PRESCRIPTION'), asyncHandler(c.cancel));
  return router;
}
