import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import routes from './routes/index.js';
import { correlationMiddleware } from './middleware/correlation.js';
import { notFoundHandler, errorHandler } from './middleware/error-handler.js';

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(correlationMiddleware);
  app.use(express.json());

  app.use('/', routes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

export default createApp();
