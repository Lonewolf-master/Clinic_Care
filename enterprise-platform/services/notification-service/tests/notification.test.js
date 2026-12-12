import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import { createApp } from '../src/app.js';
import { loadAuthConfig } from '../src/config/auth.js';

const ISSUER = 'identity-svc';
const INTERNAL_TOKEN = 'test-internal-token-0123456789abcdef';
const USER_ID = '66c60747-227a-4849-8847-42951bb22813';

let signingKey;
let otherKey;
let jwks;

/** Signs a token shaped like identity-service's access token (src/auth/tokens.js). */
async function token({ roles = ['ADMIN'], issuer = ISSUER, audience, key = signingKey, extra = {} } = {}) {
  let jwt = new SignJWT({ username: 'tester', ...(roles ? { role: roles[0], roles } : {}), ...extra })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setSubject(USER_ID)
    .setIssuer(issuer)
    .setIssuedAt()
    .setExpirationTime('5m');
  if (audience) jwt = jwt.setAudience(audience);
  return jwt.sign(key);
}

async function startApp(authOverrides = {}) {
  const app = createApp({ auth: { jwks, jwtIssuer: ISSUER, jwtRoleClaim: 'roles', internalToken: INTERNAL_TOKEN, ...authOverrides } });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

const bearer = (t) => ({ authorization: `Bearer ${t}` });

before(async () => {
  const pair = await generateKeyPair('RS256');
  signingKey = pair.privateKey;
  otherKey = (await generateKeyPair('RS256')).privateKey;
  jwks = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' }] });
});

describe('notification-service unit tests', () => {
  let server;
  let baseUrl;

  before(async () => {
    ({ server, baseUrl } = await startApp());
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('serves liveness and readiness probes and the canonical OpenAPI spec without a token', async () => {
    for (const path of ['/health', '/health/live', '/health/ready']) {
      const healthRes = await fetch(`${baseUrl}${path}`);
      assert.equal(healthRes.status, 200);
      assert.deepEqual(await healthRes.json(), { status: 'OK', service: 'notification-service' });
    }

    const specRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(specRes.status, 200);
    const spec = await specRes.json();
    assert.equal(spec.openapi, '3.0.3');
    assert.ok(spec.paths['/health/live']);
    assert.ok(spec.paths['/health/ready']);
    assert.equal(spec.paths['/api/v1/notifications'].post, undefined);
  });

  it('GET /api/v1/notifications lists notifications for ADMIN', async () => {
    const res = await fetch(`${baseUrl}/api/v1/notifications`, { headers: bearer(await token()) });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.data));
  });

  it('POST /api/v1/notifications no longer exists, even for ADMIN (404)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/notifications`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...bearer(await token()) },
      body: JSON.stringify({ channel: 'SMS', recipientId: 'p-1', message: 'Reminder' }),
    });
    assert.equal(res.status, 404);
    const list = await (await fetch(`${baseUrl}/api/v1/notifications`, { headers: bearer(await token()) })).json();
    assert.equal(list.count, 0);
  });

  it('only ADMIN may list notifications; every other identity role gets 403', async () => {
    for (const role of ['NURSE', 'DOCTOR', 'PHARMACY', 'CASHIER', 'LABORATORY']) {
      const res = await fetch(`${baseUrl}/api/v1/notifications`, { headers: bearer(await token({ roles: [role] })) });
      assert.equal(res.status, 403, role);
    }
  });
});

describe('notification-service authentication', () => {
  let server;
  let baseUrl;

  before(async () => {
    ({ server, baseUrl } = await startApp());
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  const expectStatus = async (headers, status, code, method = 'GET') => {
    const res = await fetch(`${baseUrl}/api/v1/notifications`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(method === 'POST' ? { body: '{}' } : {}),
    });
    assert.equal(res.status, status);
    assert.equal((await res.json()).error.code, code);
  };

  it('rejects requests without a token on GET and POST (401)', async () => {
    await expectStatus({}, 401, 'ERR_UNAUTHENTICATED');
  });

  it('rejects a malformed token (401)', async () => {
    await expectStatus(bearer('not-a-jwt'), 401, 'ERR_UNAUTHENTICATED');
  });

  it('rejects a token signed by another key (401)', async () => {
    await expectStatus(bearer(await token({ key: otherKey })), 401, 'ERR_UNAUTHENTICATED');
  });

  it('rejects a token from another issuer (401)', async () => {
    await expectStatus(bearer(await token({ issuer: 'someone-else' })), 401, 'ERR_UNAUTHENTICATED');
  });

  it('rejects a password-change token, which carries no roles (401)', async () => {
    await expectStatus(bearer(await token({ roles: null, extra: { scope: 'password_change' } })), 401, 'ERR_UNAUTHENTICATED');
  });

  it('forbids non-ADMIN roles, such as LABORATORY (403)', async () => {
    await expectStatus(bearer(await token({ roles: ['LABORATORY'] })), 403, 'ERR_FORBIDDEN');
  });

  it('does not match role names case-insensitively', async () => {
    await expectStatus(bearer(await token({ roles: ['Admin'] })), 403, 'ERR_FORBIDDEN');
  });
});

describe('notification-service audience check', () => {
  let server;
  let baseUrl;

  before(async () => {
    ({ server, baseUrl } = await startApp({ jwtAudience: 'clinic-care' }));
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('when JWT_AUDIENCE is set, requires a matching aud', async () => {
    const missing = await fetch(`${baseUrl}/api/v1/notifications`, { headers: bearer(await token()) });
    assert.equal(missing.status, 401);
    const wrong = await fetch(`${baseUrl}/api/v1/notifications`, { headers: bearer(await token({ audience: 'other' })) });
    assert.equal(wrong.status, 401);
    const right = await fetch(`${baseUrl}/api/v1/notifications`, { headers: bearer(await token({ audience: 'clinic-care' })) });
    assert.equal(right.status, 200);
  });
});

describe('loadAuthConfig', () => {
  it('reads the compose variable names and defaults the role claim to roles', () => {
    const config = loadAuthConfig({ JWKS_URL: 'http://identity-service:3002/api/v1/auth/jwks', JWT_ISSUER: 'identity-svc', INTERNAL_SERVICE_TOKEN: ' tok ' });
    assert.equal(config.jwksUrl, 'http://identity-service:3002/api/v1/auth/jwks');
    assert.equal(config.jwtIssuer, 'identity-svc');
    assert.equal(config.jwtAudience, undefined);
    assert.equal(config.jwtRoleClaim, 'roles');
    assert.equal(config.internalToken, 'tok');
  });

  it('fails closed when JWKS_URL or JWT_ISSUER is missing', () => {
    assert.throws(() => loadAuthConfig({}), /JWKS_URL, JWT_ISSUER/);
    assert.throws(() => loadAuthConfig({ JWKS_URL: 'http://x/jwks' }), /JWT_ISSUER/);
  });

  it('rejects a JWKS_URL that is not http(s)', () => {
    assert.throws(() => loadAuthConfig({ JWKS_URL: 'ftp://x/jwks', JWT_ISSUER: 'i' }), /http or https/);
  });

  it('createApp refuses to build without an auth config', () => {
    assert.throws(() => createApp({}), /auth config/);
  });
});

describe('POST /internal/events', () => {
  let server;
  let baseUrl;

  before(async () => {
    ({ server, baseUrl } = await startApp());
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  let n = 0;
  /** Envelope exactly as laboratory-service / pharmacy-service toEnvelope() build it. */
  const envelope = (overrides = {}) => ({
    eventId: `0f1e2d3c-4b5a-4968-8776-6554433221${String(n++).padStart(2, '0')}`,
    eventType: 'lab.result.validated.v1',
    timestamp: '2027-01-05T10:00:01.000Z',
    source: 'laboratory-svc',
    correlationId: '48f4ec4d-a4be-48c7-8caa-e68ef8099419',
    data: { labRequestId: '1a2b3c4d-5e6f-4a70-8b91-a2b3c4d5e6f7' },
    ...overrides,
  });
  const post = (body, headers = { 'x-internal-token': INTERNAL_TOKEN, 'x-service-name': 'laboratory-svc' }) => fetch(`${baseUrl}/internal/events`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const adminList = async () => (await fetch(`${baseUrl}/api/v1/notifications`, { headers: bearer(await token()) })).json();

  it('records each supported event type once and shows it in the ADMIN list', async () => {
    const eventTypes = [
      'lab.result.validated.v1',
      'pharmacy.drug.dispensed.v1',
      'pharmacy.stock.low.v1',
      'appointment.booked',
      'appointment.rescheduled',
      'appointment.cancelled',
      'appointment.reminder_due',
      'queue.called',
    ];
    for (const eventType of eventTypes) {
      const source = eventType.startsWith('lab')
        ? 'laboratory-svc'
        : eventType.startsWith('pharmacy')
          ? 'pharmacy-svc'
          : 'appointment-svc';
      const body = envelope({ eventType, source, data: { phone: '+237600000000' } });
      const res = await post(body);
      assert.equal(res.status, 202, eventType);
      const json = await res.json();
      assert.equal(json.status, 'success');
      assert.equal(json.data.eventId, body.eventId);
      assert.equal(json.data.duplicate, false);
    }
    const list = await adminList();
    assert.deepEqual(list.data.map((r) => r.eventType), eventTypes);
    assert.ok(list.data.every((r) => r.status === 'RECEIVED'
      && r.deliveryStatus === 'DISABLED'
      && r.deliveryReason === 'PROVIDER_NOT_CONFIGURED'
      && !('data' in r)));
  });

  it('acknowledges a repeated eventId without creating a second notification', async () => {
    const body = envelope();
    const first = await (await post(body)).json();
    const before = (await adminList()).count;
    const res = await post(body);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.data.duplicate, true);
    assert.equal(json.data.notificationId, first.data.notificationId);
    assert.equal((await adminList()).count, before);
  });

  it('rejects calls without the internal token, with a wrong one, or with a user token (401)', async () => {
    for (const headers of [{}, { 'x-internal-token': 'wrong' }, bearer(await token())]) {
      const res = await post(envelope(), headers);
      assert.equal(res.status, 401);
      assert.equal((await res.json()).error.code, 'ERR_UNAUTHENTICATED');
    }
  });

  it('rejects unsupported event types and malformed envelopes (422)', async () => {
    const bad = [
      envelope({ eventType: 'lab.results.validated.v1' }),
      envelope({ eventId: '' }),
      envelope({ timestamp: 'yesterday' }),
      envelope({ source: undefined }),
      envelope({ data: [] }),
      envelope({ correlationId: 'has spaces' }),
    ];
    for (const body of bad) {
      const res = await post(body);
      assert.equal(res.status, 422, JSON.stringify(body));
      assert.equal((await res.json()).error.code, 'ERR_VALIDATION');
    }
  });

  it('accepts a null correlationId', async () => {
    assert.equal((await post(envelope({ correlationId: null }))).status, 202);
  });
});

describe('POST /internal/events without INTERNAL_SERVICE_TOKEN configured', () => {
  it('refuses every call, even one carrying a token (401)', async () => {
    const { server, baseUrl } = await startApp({ internalToken: undefined });
    try {
      const res = await fetch(`${baseUrl}/internal/events`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-internal-token': INTERNAL_TOKEN },
        body: '{}',
      });
      assert.equal(res.status, 401);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
