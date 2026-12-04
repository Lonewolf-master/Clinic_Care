import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';

export const OPENAPI_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../openapi/openapi.yaml');

/** The canonical contract (openapi/openapi.yaml), parsed. */
export function loadOpenApi() {
  return parse(readFileSync(OPENAPI_PATH, 'utf8'));
}

/**
 * AGENTS.md §7.3: GET /docs/openapi.json (the YAML contract as JSON) and Swagger UI at /docs,
 * with Try it out and the bearer Authorize flow. Only when API_DOCS_ENABLED.
 */
export function docsRoutes(app) {
  const spec = loadOpenApi();
  app.get('/docs/openapi.json', (_req, res) => res.json(spec));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(null, {
    swaggerOptions: { url: '/docs/openapi.json', persistAuthorization: true, tryItOutEnabled: true },
  }));
}
