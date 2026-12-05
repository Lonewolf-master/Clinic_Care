const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const createLoginThrottle = require('../../src/middlewares/login-throttle.middleware');

function runMiddleware(middleware, { ip, path = '/api/v1/auth/login' }) {
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  middleware({ ip, path, headers: {} }, res, () => { nextCalled = true; });
  return { ...res, nextCalled };
}

describe('Gateway login throttle', () => {
  it('limits login and MFA verification by client IP, then allows requests after the window', () => {
    let currentTime = 1000;
    const throttle = createLoginThrottle({ limit: 2, windowMs: 1000, now: () => currentTime });

    assert.equal(runMiddleware(throttle, { ip: '192.0.2.1' }).nextCalled, true);
    assert.equal(runMiddleware(throttle, { ip: '192.0.2.1', path: '/api/v1/auth/mfa/verify' }).nextCalled, true);
    const limited = runMiddleware(throttle, { ip: '192.0.2.1' });
    assert.equal(limited.statusCode, 429);
    assert.equal(limited.body.error.code, 'ERR_RATE_LIMITED');
    assert.equal(limited.headers['Retry-After'], '1');
    assert.equal(runMiddleware(throttle, { ip: '192.0.2.2' }).nextCalled, true);

    currentTime += 1000;
    assert.equal(runMiddleware(throttle, { ip: '192.0.2.1' }).nextCalled, true);
  });

  it('does not throttle unrelated API routes', () => {
    const throttle = createLoginThrottle({ limit: 1, windowMs: 1000 });
    assert.equal(runMiddleware(throttle, { ip: '192.0.2.1', path: '/api/v1/users' }).nextCalled, true);
  });

  it('allows the configured default of 10 requests per 15-minute window', () => {
    const throttle = createLoginThrottle({ now: () => 1_000 });
    for (let attempt = 0; attempt < 10; attempt += 1) {
      assert.equal(runMiddleware(throttle, { ip: '192.0.2.10' }).nextCalled, true);
    }
    assert.equal(runMiddleware(throttle, { ip: '192.0.2.10' }).statusCode, 429);
  });
});