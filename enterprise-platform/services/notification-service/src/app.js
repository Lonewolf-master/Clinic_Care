import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createRoutes } from './routes/index.js';
import { correlationMiddleware } from './middleware/correlation.js';
import { notFoundHandler, errorHandler } from './middleware/error-handler.js';
import { docsRoutes } from './http/docs.js';
import { createAuthMiddleware } from './middleware/auth.js';

/** `auth` is the verification config from loadAuthConfig() (plus an optional `jwks` key resolver for tests). */
export function createApp({ auth }) {
  if (!auth) throw new Error('createApp requires an auth config');
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(correlationMiddleware);
  app.use(express.json());

  if (process.env.API_DOCS_ENABLED === 'true') {
    docsRoutes(app);
  }

  app.use('/', createRoutes({ authenticate: createAuthMiddleware(auth), internalToken: auth.internalToken }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
