import express from 'express';
import { authorize } from '../auth/authenticate.js';
import { inventoryController } from '../controllers/inventory-controller.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/inventory — INT-PHA-03, stock receipt, adjustments, movement history (FR-PHA-03). */
export function inventoryRoutes(deps) {
  const c = inventoryController(deps);
  const router = express.Router();
  router.get('/', authorize('VIEW_INVENTORY'), asyncHandler(c.list));
  router.post('/receive', authorize('RECORD_STOCK_MOVEMENT'), asyncHandler(c.receive));
  router.post('/adjust', authorize('RECORD_STOCK_MOVEMENT'), asyncHandler(c.adjust));
  router.get('/:drugId/movements', authorize('VIEW_INVENTORY'), asyncHandler(c.movements));
  return router;
}
