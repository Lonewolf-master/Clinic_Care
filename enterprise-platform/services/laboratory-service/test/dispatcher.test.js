import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { enqueueAudit, enqueueEvent } from '../src/events/outbox.js';
import { OutboxDispatcher, createTransport } from '../src/events/dispatcher.js';
import { loadConfig } from '../src/config.js';
import { silentLogger } from '../src/logger.js';
import { resetDb, testPool } from './helpers/db.js';

let pool;
beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => { await resetDb(); });

const TOKEN = 't'.repeat(40);
const config = (env = {}) => loadConfig({ JWT_SECRET: 'x'.repeat(40), LAB_PHI_ENCRYPTION_KEY: 'a'.repeat(64), INTERNAL_SERVICE_TOKEN: TOKEN, IDENTITY_SVC_URL: 'http://identity:3002', NOTIFICATION_SVC_URL: 'http://notify:3008', CLINICAL_SVC_URL: 'http://clinical:3003', ...env });
const rows = async () => (await pool.query('SELECT * FROM outbox_events ORDER BY created_at, event_type')).rows;
const okFetch = () => vi.fn(async () => ({ ok: true, status: 200 }));
const logger = () => ({ ...silentLogger, error: vi.fn(), warn: vi.fn() });

describe('outbox dispatcher (SRS-INT-25..29)', () => {
  it('sends audit entries to identity-svc with the internal token and the outbox id as eventId', async () => {
    await enqueueAudit(pool, { actor: { userId: '11111111-1111-4111-8111-111111111111', role: 'LABORATORY', sourceIp: '10.0.0.1', correlationId: 'c-1' }, action: 'LAB_REQUEST_VIEWED', resourceType: 'LAB_REQUEST' });
    const fetchImpl = okFetch();
    await new OutboxDispatcher({ pool, transport: createTransport({ config: config(), fetchImpl }), logger: logger() }).drain();
    const [[url, init]] = fetchImpl.mock.calls;
    expect(String(url)).toBe('http://identity:3002/api/v1/internal/audit-logs');
    expect(init.headers).toMatchObject({ 'x-internal-token': TOKEN, 'x-service-name': 'laboratory-svc', 'x-correlation-id': 'c-1' });
    const [row] = await rows();
    expect(JSON.parse(init.body)).toMatchObject({ eventId: row.outbox_id, action: 'LAB_REQUEST_VIEWED', role: 'LABORATORY', outcome: 'SUCCESS', correlationId: 'c-1' });
    expect(row.status).toBe('PUBLISHED');
  });

  it('sends domain events to their consumer in the events.md envelope; no consumer URL → UNROUTED', async () => {
    await enqueueEvent(pool, { eventType: 'lab.result.validated.v1', payload: { drugId: 'd' } });
    await enqueueEvent(pool, { eventType: 'lab.request.cancelled.v1', payload: { drugId: 'd' } });
    const fetchImpl = okFetch();
    await new OutboxDispatcher({ pool, transport: createTransport({ config: config(), fetchImpl }), logger: logger() }).drain();
    expect(fetchImpl.mock.calls.map(([url]) => String(url)).sort()).toEqual(['http://clinical:3003/api/v1/internal/events', 'http://notify:3008/internal/events']);
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toMatchObject({ eventType: 'lab.result.validated.v1', source: 'laboratory-svc', data: { drugId: 'd' } });
    expect((await rows()).map((r) => [r.event_type, r.status])).toEqual(expect.arrayContaining([
      ['lab.result.validated.v1', 'PUBLISHED'], ['lab.request.cancelled.v1', 'UNROUTED'],
    ]));
  });

  it('retries with backoff, then dead-letters and logs an alert', async () => {
    await enqueueEvent(pool, { eventType: 'lab.result.validated.v1', payload: {} });
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 503 }));
    const log = logger();
    const d = new OutboxDispatcher({ pool, transport: createTransport({ config: config(), fetchImpl }), logger: log, maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0 });
    await d.runOnce();
    let [row] = await rows();
    expect(row).toMatchObject({ status: 'PENDING', retry_count: 1, last_error: 'HTTP 503' });
    await d.runOnce();
    [row] = await rows();
    expect(row).toMatchObject({ status: 'DEAD_LETTER', retry_count: 2 });
    expect(log.error).toHaveBeenCalledWith('outbox ALERT: dead-lettered', expect.objectContaining({ attempts: 2 }));
  });
});
