import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { loadOpenApi } from '../src/http/docs.js';
import { routes } from '../src/routes/index.js';

const spec = loadOpenApi();
const METHODS = ['get', 'put', 'post', 'patch', 'delete'];
const pool = { query: async () => ({ rows: [] }) };

/** Every route the M2 routers register, as "METHOD /path" with {params}, relative to the /api server URL. */
function registeredApiRoutes() {
  const found = [];
  const recorder = Object.fromEntries(METHODS.map((m) => [m, (path) => found.push(`${m.toUpperCase()} ${path.replace(/:(\w+)/g, '{$1}')}`)]));
  recorder.use = () => {};
  for (const mount of routes) mount(recorder, { config: loadConfig({}) });
  return found.sort();
}

const ROOT_ROUTES = [ // mounted outside API_PREFIX in app.js / internal-events.js / health.js
  'GET /health', 'GET /health/live', 'GET /health/ready', 'POST /internal/events', 'POST /internal/events/encounter-finalised',
];

const documented = Object.entries(spec.paths)
  .flatMap(([path, item]) => METHODS.filter((m) => item[m]).map((m) => `${m.toUpperCase()} ${path}`)).sort();

describe('OpenAPI contract (AGENTS.md §7)', () => {
  it('is OpenAPI 3.0.3 with bearerAuth as the default security', () => {
    expect(spec.openapi).toBe('3.0.3');
    expect(spec.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(spec.security).toEqual([{ bearerAuth: [] }]);
  });

  it('documents exactly the routes the service registers — no undocumented and no phantom routes', () => {
    expect(documented).toEqual([...registeredApiRoutes(), ...ROOT_ROUTES].sort());
  });

  it('gives every operation a unique operationId, a tag, a summary, a description and an error response', () => {
    const ops = Object.values(spec.paths).flatMap((item) => METHODS.filter((m) => item[m]).map((m) => item[m]));
    const ids = ops.map((o) => o.operationId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const op of ops) {
      expect(op.operationId, JSON.stringify(op.summary)).toMatch(/^[a-z][A-Za-z]+$/);
      expect(op.tags?.length, op.operationId).toBeGreaterThan(0);
      expect(op.summary, op.operationId).toBeTruthy();
      expect(op.description?.length ?? 0, op.operationId).toBeGreaterThan(20);
      if (op.tags[0] !== 'Health') expect(Object.keys(op.responses), op.operationId).toContain('401');
    }
  });

  it('only health probes opt out of authentication; internal routes use the internal token', () => {
    for (const [path, item] of Object.entries(spec.paths)) {
      for (const m of METHODS.filter((x) => item[x])) {
        const { security } = item[m];
        if (path.startsWith('/health')) expect(security).toEqual([]);
        else if (path.startsWith('/internal')) expect(security).toEqual([{ internalToken: [] }]);
        else expect(security, `${m} ${path}`).toBeUndefined();
      }
    }
  });

  it('every $ref resolves', () => {
    const refs = JSON.stringify(spec).match(/"\$ref":"#\/[^"]+"/g) ?? [];
    for (const ref of refs) {
      const target = ref.slice(10, -1).split('/').reduce((node, key) => node?.[key], spec);
      expect(target, ref).toBeDefined();
    }
  });
});

describe('docs routes (AGENTS.md §7.3)', () => {
  it('serves the YAML contract as JSON and Swagger UI when API_DOCS_ENABLED', async () => {
    const app = createApp({ config: loadConfig({ API_DOCS_ENABLED: 'true' }), pool });
    const json = await request(app).get('/docs/openapi.json');
    expect(json.status).toBe(200);
    expect(json.body).toEqual(spec);
    const ui = await request(app).get('/docs/').redirects(1);
    expect(ui.status).toBe(200);
    expect(ui.text).toMatch(/swagger-ui/i);
  });

  it('is off in production by default and when API_DOCS_ENABLED=false', async () => {
    for (const env of [{ NODE_ENV: 'production' }, { API_DOCS_ENABLED: 'false' }]) {
      const res = await request(createApp({ config: loadConfig(env), pool })).get('/docs/openapi.json');
      expect(res.status).toBe(404);
    }
  });
});
