// WHAT: Registers public liveness and database-readiness probes.
// COVERS: health checks
// USES: health controller and database readiness check
import { Router } from 'express';
import { AppError } from '../domain/errors.js';
import { healthController } from '../controllers/health.controller.js';

export function healthRoutes({ readinessCheck, logger }) {
  if (typeof readinessCheck !== 'function') throw new TypeError('healthRoutes requires a readinessCheck');
  const router = Router();
  router.get('/health', healthController);
  router.get('/health/live', healthController);
  router.get('/health/ready', async (req, res) => {
    try {
      await readinessCheck();
      return res.success({ service: 'PatientService', status: 'ready' });
    } catch (error) {
      logger.error({ errorType: error.name, requestId: req.requestId }, 'PatientService readiness check failed');
      return res.status(new AppError('ERR_SERVICE_UNAVAILABLE').status)
        .json({ status: 'unavailable', service: 'PatientService' });
    }
  });
  return router;
}
