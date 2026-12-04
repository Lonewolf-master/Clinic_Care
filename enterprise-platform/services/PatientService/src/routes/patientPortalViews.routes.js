// WHAT: Registers patient portal pages and CSRF-protected form submissions.
// COVERS: portal MVC route contract
// USES: portal view controller and patient view authentication
import { Router } from 'express';
import { originCheck } from '../middleware/origin-check.js';
import { asyncHandler as wrap } from '../lib/async-handler.js';

export function patientPortalViewsRoutes(controller, authenticate, config) {
  const router = Router();
  router.use(originCheck(config));
  router.get('/register', controller.registerPage);
  router.post('/register', wrap(controller.register));
  router.get('/verify-phone', controller.verifyPage);
  router.post('/verify-phone', wrap(controller.verify));
  router.get('/login', controller.loginPage);
  router.post('/login', wrap(controller.login));
  router.get('/forgot-password', controller.forgotPage);
  router.post('/forgot-password', wrap(controller.forgot));
  router.get('/reset-password', controller.resetPage);
  router.post('/reset-password', wrap(controller.reset));
  router.get('/me/photo', authenticate, wrap(controller.photo));
  router.post('/me/photo', authenticate, wrap(controller.photo));
  router.get('/me/edit', authenticate, wrap(controller.editPage));
  router.post('/me/edit', authenticate, wrap(controller.edit));
  router.get('/me', authenticate, wrap(controller.me));
  router.post('/logout', authenticate, wrap(controller.logout));
  return router;
}
