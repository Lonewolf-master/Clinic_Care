// WHAT: Registers the public liveness endpoint.
// COVERS: health check
// USES: health controller
import { Router } from 'express';
import { healthController } from '../controllers/health.controller.js';

export const healthRoutes = Router().get('/health', healthController);
