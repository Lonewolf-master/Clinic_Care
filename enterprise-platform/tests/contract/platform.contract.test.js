const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const GATEWAY_URL = process.env.CONTRACT_GATEWAY_URL || 'http://127.0.0.1:8000';
const FRONTEND_URL = process.env.CONTRACT_FRONTEND_URL || 'http://127.0.0.1:8080';

describe('Containerized platform contract tests', () => {
  it('API Gateway /health conforms to contract and sets x-correlation-id', async () => {
    const res = await fetch(`${GATEWAY_URL}/health`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /application\/json/);
    assert.ok(res.headers.get('x-correlation-id'));

    const payload = await res.json();
    assert.equal(payload.status, 'OK');
    assert.equal(payload.service, 'api-gateway');
  });

  it('Frontend serves React SPA and proxies /health to API Gateway', async () => {
    const pageRes = await fetch(FRONTEND_URL);
    assert.equal(pageRes.status, 200);
    assert.match(pageRes.headers.get('content-type') || '', /text\/html/);
    const html = await pageRes.text();
    assert.match(html, /Clinic Care/);

    const proxyRes = await fetch(`${FRONTEND_URL}/health`);
    assert.equal(proxyRes.status, 200);
    const proxyPayload = await proxyRes.json();
    assert.equal(proxyPayload.status, 'OK');
    assert.equal(proxyPayload.service, 'api-gateway');
  });
});
