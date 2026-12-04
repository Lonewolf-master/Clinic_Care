import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const config = loadConfig({});

describe('GET /health', () => {
  it('returns 200 in the standard envelope when the database answers', async () => {
    const pool = { query: async () => ({ rows: [{ '?column?': 1 }] }) };
    const res = await request(createApp({ config, pool })).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data).toEqual({ service: 'appointment-svc', db: 'up' });
    expect(res.body.meta.requestId).toEqual(expect.any(String));
    expect(Number.isNaN(Date.parse(res.body.meta.timestamp))).toBe(false);
  });

  it('returns 503 when the database is down', async () => {
    const pool = { query: async () => { throw new Error('connection refused'); } };
    const res = await request(createApp({ config, pool })).get('/health');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('error');
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });
});
