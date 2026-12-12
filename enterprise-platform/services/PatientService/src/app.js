// WHAT: Builds an Express application from injected service and adapter dependencies.
// COVERS: MVC composition, middleware, staff APIs, and health route
// USES: Express, routes, controllers, and middleware
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { staffController } from './controllers/staff.controller.js';
import { staffRoutes } from './routes/staff.routes.js';
import { healthRoutes } from './routes/health.routes.js';
import { authenticateStaffApi } from './middleware/authenticate-staff-api.js';
import { correlationId } from './middleware/correlation-id.js';
import { envelope } from './middleware/envelope.js';
import { securityHeaders } from './middleware/security-headers.js';
import { language } from './middleware/language.js';
import { errorHandler } from './middleware/error-handler.js';
import { AppError } from './domain/errors.js';
import { authenticatePatientApi } from './middleware/authenticate-patient-api.js';
import { patientPortalController } from './controllers/patientPortal.controller.js';
import { patientPortalRoutes } from './routes/patientPortal.routes.js';
import { authenticateStaffView } from './middleware/authenticate-staff-view.js';
import { staffViewsController } from './controllers/staffViews.controller.js';
import { staffViewsRoutes } from './routes/staffViews.routes.js';
import { patientPortalViewsController } from './controllers/patientPortalViews.controller.js';
import { patientPortalViewsRoutes } from './routes/patientPortalViews.routes.js';
import { authenticatePatientView } from './middleware/authenticate-patient-view.js';
import { requestLogger } from './middleware/request-logger.js';
import { docsRoutes } from './http/docs.js';

const root = path.dirname(fileURLToPath(import.meta.url));
export function createApp(deps) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', deps.config.trustProxy);
  app.set('view engine', 'ejs');
  app.set('views', path.join(root, 'views'));
  app.use(securityHeaders(deps.config));
  app.use(correlationId);
  app.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use(requestLogger(deps.logger));
  app.use('/assets', express.static(path.join(root, '../public'), { maxAge: '1h', setHeaders: (res) => res.setHeader('Cache-Control', 'public, max-age=3600') }));
  app.use(language(deps.config));
  app.use(envelope);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use((req, res, next) => {
    if (req.method === 'POST' && /^\/(?:staff\/patients\/[0-9a-f-]+\/photo|portal\/me\/photo)$/i.test(req.path)) {
      return express.raw({ type: 'image/jpeg', limit: '2mb' })(req, res, next);
    }
    next();
  });
  app.use(healthRoutes({ readinessCheck: deps.readinessCheck, logger: deps.logger }));

  if (deps.config.apiDocsEnabled) {
    docsRoutes(app);
  }

  const controller = staffController(deps);
  const portalController = patientPortalController(deps);
  app.use('/staff/patients', staffViewsRoutes(
    staffViewsController(deps), authenticateStaffView(deps.tokens, deps.config), deps.config
  ));
  app.use('/portal', patientPortalViewsRoutes(
    patientPortalViewsController(deps),
    authenticatePatientView(deps.tokens, deps.portalService, deps.config),
    deps.config
  ));
  app.use('/api/v1', (req, res, next) => {
    if (req.method === 'POST' && req.path === '/patient-portal/me/photo') return express.raw({ type: 'image/jpeg', limit: '2mb' })(req, res, next);
    if (['POST', 'PUT', 'PATCH'].includes(req.method) && req.path !== '/patient-portal/me/photo'
      && !req.path.endsWith('/photo') && !req.is('application/json')) {
      return next(new AppError('ERR_UNSUPPORTED_MEDIA_TYPE', 'JSON request bodies are required.'));
    }
    next();
  }, patientPortalRoutes(portalController, authenticatePatientApi(deps.tokens)));
  app.use('/api/v1/patients', (req, res, next) => {
    if (['PUT'].includes(req.method) && req.path.endsWith('/photo')) return express.raw({ type: 'image/jpeg', limit: '2mb' })(req, res, next);
    if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.path.endsWith('/photo') && !req.is('application/json')) {
      return next(new AppError('ERR_UNSUPPORTED_MEDIA_TYPE', 'JSON request bodies are required.'));
    }
    next();
  }, staffRoutes(controller, authenticateStaffApi(deps.tokens, deps.identityTokenValidator)));
  app.use((req, res, next) => next(new AppError('ERR_NOT_FOUND', 'Route not found.')));
  app.use(errorHandler(deps.logger));
  return app;
}
