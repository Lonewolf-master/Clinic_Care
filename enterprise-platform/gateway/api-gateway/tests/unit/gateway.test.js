const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../../src/app');

describe('API Gateway unit tests', () => {
  let server;
  let baseUrl;

  before(async () => {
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

  it('returns 404 for unknown routes', async () => {
    const response = await fetch(`${baseUrl}/unknown-route`);
    assert.equal(response.status, 404);
  });
});
