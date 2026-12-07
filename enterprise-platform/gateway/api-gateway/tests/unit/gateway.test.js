const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const app = require('../../src/app');
const routes = require('../../src/routes');
const patientServiceConfig = require('../../src/config/services.json')
  .find((service) => service.slug === 'patient-service');

describe('API Gateway unit tests', () => {
  let server;
  let baseUrl;
  let mockServiceServer;
  let mockServicePort;
  let patientGatewayServer;
  let patientGatewayBaseUrl;

  before(async () => {
    const mockApp = express();
    mockApp.get('/docs/openapi.json', (_req, res) => {
      res.json({
        openapi: '3.0.3',
        info: { title: 'Mock Service', version: '1.0.0' },
        servers: [{ url: 'http://localhost:9999' }],
      });
    });
    mockApp.get('/api/mocks', (req, res) => {
      res.json({
        ok: true,
        path: req.originalUrl,
        correlationId: req.headers['x-correlation-id'] || null,
        forwardedFor: req.headers['x-forwarded-for'] || null,
      });
    });
    mockApp.use((req, res) => {
      res.json({ path: req.originalUrl });
    });

    await new Promise((resolve) => {
      mockServiceServer = http.createServer(mockApp).listen(0, '127.0.0.1', () => {
        mockServicePort = mockServiceServer.address().port;
        resolve();
      });
    });

    routes.registerServiceRoutes(routes, [
      {
        name: 'Mock Service',
        slug: 'mock-service',
        target: `http://127.0.0.1:${mockServicePort}`,
        openApiPath: '/docs/openapi.json',
        swaggerServerUrl: '/api/v1',
        routePrefixes: ['/api/v1/mocks'],
        rewritePrefixFrom: '/api/v1',
        rewritePrefixTo: '/api',
      },
      {
        name: 'Down Service',
        slug: 'down-service',
        target: 'http://127.0.0.1:1',
        openApiPath: '/api-docs.json',
        routePrefixes: ['/api/v1/downs'],
      },
    ]);

    const patientRoutes = express.Router();
    routes.registerServiceRoutes(patientRoutes, [{
      ...patientServiceConfig,
      target: `http://127.0.0.1:${mockServicePort}`,
      targetEnv: null,
    }]);
    const patientGatewayApp = express();
    patientGatewayApp.use(patientRoutes);
    await new Promise((resolve) => {
      patientGatewayServer = http.createServer(patientGatewayApp).listen(0, '127.0.0.1', () => {
        patientGatewayBaseUrl = `http://127.0.0.1:${patientGatewayServer.address().port}`;
        resolve();
      });
    });

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => patientGatewayServer.close(resolve));
    await new Promise((resolve) => mockServiceServer.close(resolve));
  });

  it('GET /health returns 200 and attaches x-correlation-id header', async () => {
    const response = await fetch(`${baseUrl}/health`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.status, 'OK');
    assert.equal(body.service, 'api-gateway');
    assert.ok(response.headers.get('x-correlation-id'));
  });

  it('preserves incoming x-correlation-id header', async () => {
    const traceId = 'test-correlation-123';
    const response = await fetch(`${baseUrl}/health`, {
      headers: { 'x-correlation-id': traceId },
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-correlation-id'), traceId);
  });

  it('serves Gateway OpenAPI JSON at /docs/gateway.json and Swagger UI at /api-docs/', async () => {
    const specRes = await fetch(`${baseUrl}/docs/gateway.json`);
    const spec = await specRes.json();
    assert.equal(specRes.status, 200);
    assert.equal(spec.openapi, '3.0.3');
    assert.ok(spec.paths['/health']);

    const allRes = await fetch(`${baseUrl}/docs/all.json`);
    const allSpec = await allRes.json();
    assert.equal(allRes.status, 200);
    assert.equal(allSpec.openapi, '3.0.3');
    assert.ok(allSpec.paths['/health']);
    assert.ok(allSpec.paths['/api/v1/appointments']);
    assert.ok(allSpec.paths['/api/v1/auth/login']);
    assert.ok(allSpec.paths['/api/v1/PatientServices']?.get);
    assert.ok(allSpec.paths['/api/v1/PatientServices']?.post);
    assert.ok(allSpec.paths['/api/v1/drugs']);
    assert.ok(allSpec.paths['/api/v1/billing/invoices']);
    assert.ok(allSpec.paths['/api/v1/reports/dashboard']);
    assert.ok(allSpec.tags.some((t) => t.name === 'M2 — Appointment & Queue'));
    assert.ok(allSpec.tags.some((t) => t.name === 'M9 — Identity, Access & Audit'));
    assert.deepEqual(allSpec.paths['/api/v1/appointments'].post.tags, ['M2 — Appointment & Queue']);
    assert.ok(allSpec.components.securitySchemes.bearerAuth);

    const uiRes = await fetch(`${baseUrl}/api-docs/`);
    const html = await uiRes.text();
    assert.equal(uiRes.status, 200);
    assert.match(html, /swagger-ui/i);
  });

  it('fetches live service OpenAPI spec, normalizes servers, and proxies rewritten routes', async () => {
    const docsRes = await fetch(`${baseUrl}/docs/mock-service.json`);
    const docsBody = await docsRes.json();
    assert.equal(docsRes.status, 200);
    assert.equal(docsBody.info.title, 'Mock Service');
    assert.deepEqual(docsBody.servers, [{ url: '/api/v1', description: 'API Gateway' }]);

    const apiRes = await fetch(`${baseUrl}/api/v1/mocks`, {
      headers: { 'x-correlation-id': 'proxy-trace-1' },
    });
    const apiBody = await apiRes.json();
    assert.equal(apiRes.status, 200);
    assert.equal(apiBody.ok, true);
    assert.equal(apiBody.path, '/api/mocks');
    assert.equal(apiBody.correlationId, 'proxy-trace-1');
    const spoofedIpRes = await fetch(`${baseUrl}/api/v1/mocks`, {
      headers: { 'x-forwarded-for': '203.0.113.99' },
    });
    const spoofedIpBody = await spoofedIpRes.json();
    assert.equal(spoofedIpRes.status, 200);
    assert.notEqual(spoofedIpBody.forwardedFor, '203.0.113.99');
  });

  it('rewrites the staff patient route while preserving patient auth and portal prefixes', async () => {
    assert.deepEqual(patientServiceConfig.routePrefixes, [
      '/api/v1/PatientServices',
      '/api/v1/patient-auth',
      '/api/v1/patient-portal',
    ]);

    const paths = [
      ['/api/v1/PatientServices', '/api/v1/patients'],
      ['/api/v1/patient-auth/login', '/api/v1/patient-auth/login'],
      ['/api/v1/patient-portal/me', '/api/v1/patient-portal/me'],
    ];
    for (const [incomingPath, expectedPath] of paths) {
      const response = await fetch(`${patientGatewayBaseUrl}${incomingPath}`);
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.path, expectedPath);
    }
  });

  it('routes maternity under /api/v1/maternity unchanged and lists its contract from the bundled fallback', async () => {
    const { buildUnifiedGatewaySpec } = require('../../src/config/openapi.aggregator');
    const maternity = require('../../src/config/services.json').find((service) => service.slug === 'maternity-service');
    assert.deepEqual(maternity.routePrefixes, ['/api/v1/maternity']);
    assert.equal(maternity.rewritePrefixFrom, undefined);
    assert.equal(maternity.targetEnv, 'MATERNITY_SVC_URL');
    const offline = { ...maternity, target: 'http://127.0.0.1:9', targetEnv: undefined };
    const spec = await buildUnifiedGatewaySpec({ paths: {} }, [offline]);
    for (const path of ['/api/v1/maternity/pregnancies', '/api/v1/maternity/pregnancies/{pregnancyId}/visits',
      '/api/v1/maternity/labour-episodes', '/api/v1/maternity/pregnancies/{pregnancyId}/delivery']) {
      assert.ok(spec.paths[path], `${path} is in the gateway contract`);
    }
    assert.equal(spec.paths['/api/v1/health/live'], undefined);
  });

  it('falls back to registered service YAML OpenAPI spec when upstream service is offline', async () => {
    const res = await fetch(`${baseUrl}/docs/appointment-service.json`);
    const spec = await res.json();
    assert.equal(res.status, 200);
    assert.ok(spec.paths['/appointments']);
    assert.deepEqual(spec.servers, [{ url: '/api/v1', description: 'API Gateway' }]);
  });

  it('returns 503 JSON when an upstream service and its fallback spec are unavailable', async () => {
    const apiRes = await fetch(`${baseUrl}/api/v1/downs`);
    const apiBody = await apiRes.json();
    assert.equal(apiRes.status, 503);
    assert.equal(apiBody.status, 'error');
    assert.equal(apiBody.service, 'api-gateway');

    const docsRes = await fetch(`${baseUrl}/docs/down-service.json`);
    assert.equal(docsRes.status, 503);
  });

  it('returns 404 for unknown routes', async () => {
    const response = await fetch(`${baseUrl}/unknown-route`);
    assert.equal(response.status, 404);
  });
});
