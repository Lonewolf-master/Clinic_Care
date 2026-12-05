import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import routes from './routes/index.js';
import { correlationMiddleware } from './middleware/correlation.js';
import { notFoundHandler, errorHandler } from './middleware/error-handler.js';
import { docsRoutes } from './http/docs.js';

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(correlationMiddleware);
  app.use(express.json());

  if (process.env.API_DOCS_ENABLED === 'true') {
    docsRoutes(app);
  }

  app.use('/', routes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

export default createApp();
