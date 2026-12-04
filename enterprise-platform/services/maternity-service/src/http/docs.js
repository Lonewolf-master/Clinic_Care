import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';

const contractPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/openapi/openapi.yaml');
const contract = parse(readFileSync(contractPath, 'utf8'));

export function docsRoutes(app) {
  app.get('/docs/openapi.json', (_req, res) => res.json(contract));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(contract, {
    explorer: true,
    swaggerOptions: { tryItOutEnabled: true, persistAuthorization: false },
  }));
}
