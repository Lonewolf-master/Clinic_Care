import swaggerJsdoc from 'swagger-jsdoc';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'ClinicCare Notification Service API',
      version: '1.0.0',
      description: 'API documentation for notification-service (routed via API Gateway)',
    },
    servers: [
      {
        url: 'http://localhost:8000',
        description: 'API Gateway',
      },
    ],
  },
  apis: [path.join(currentDir, '../docs/*.yaml')],
};

export default swaggerJsdoc(options);
