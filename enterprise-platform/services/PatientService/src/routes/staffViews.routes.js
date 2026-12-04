// WHAT: Defines cookie-authenticated staff HTML routes.
// COVERS: staff MVC page routes and page CSRF protection
// USES: staff view controller and role policy
import { Router } from 'express';
import { authorize } from '../middleware/authorize.js';
import { originCheck } from '../middleware/origin-check.js';
import { asyncHandler as wrap } from '../lib/async-handler.js';

export function staffViewsRoutes(controller, authenticate, config) {
  const router = Router();
  router.use(authenticate);
  router.use(originCheck(config));
  router.get('/', authorize('search'), wrap(controller.search));
  router.get('/new', authorize('register'), controller.registerPage);
  router.post('/', authorize('register'), controller.register);
  router.get('/:patientId/photo', authorize('photoDownload'), wrap(controller.photo));
  router.post('/:patientId/photo', authorize('photoUpload'), wrap(controller.photo));
  router.get('/:patientId/edit', authorize('update'), wrap(controller.editPage));
  router.post('/:patientId/edit', authorize('update'), wrap(controller.edit));
  router.get('/:patientId/deactivate', authorize('deactivate'), wrap(controller.deactivatePage));
  router.post('/:patientId/deactivate', authorize('deactivate'), wrap(controller.deactivate));
  router.get('/:patientId/card', authorize('barcode'), wrap(controller.card));
  router.get('/:patientId/history', authorize('history'), wrap(controller.history));
  router.get('/:patientId', authorize('get'), wrap(controller.detail));
  return router;
}
