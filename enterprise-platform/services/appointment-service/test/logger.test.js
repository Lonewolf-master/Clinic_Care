import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { requestId } from '../src/http/envelope.js';
import { createLogger, requestLogger } from '../src/logger.js';

const capture = (opts) => {
  const lines = [];
  return { lines, logger: createLogger({ write: (l) => lines.push(JSON.parse(l)), env: 'test', ...opts }) };
};

describe('structured logging (SRS-INT-24, AGENTS.md §10.5)', () => {
  it('writes one JSON object per entry with the required fields', () => {
    const { lines, logger } = capture();
    logger.child({ component: 'outbox' }).warn('retrying', { correlationId: 'c-1' });
    expect(lines).toEqual([{
      timestamp: expect.any(String), level: 'warn', service: 'appointment-svc', env: 'test',
      message: 'retrying', component: 'outbox', correlationId: 'c-1',
    }]);
  });

  it('drops entries below the configured level and serialises errors', () => {
    const { lines, logger } = capture({ level: 'warn' });
    logger.info('hidden');
    logger.error('boom', { err: new Error('bad') });
    expect(lines).toHaveLength(1);
    expect(lines[0].err).toMatchObject({ name: 'Error', message: 'bad' });
  });

  it('access log has route, status, duration and correlation id but no query string or body', async () => {
    const { lines, logger } = capture();
    const app = express();
    app.use(requestId, requestLogger(logger), express.json());
    app.post('/api/appointments/:id', (req, res) => res.status(201).end());
    await request(app).post('/api/appointments/abc?patientId=secret').set('X-Correlation-ID', 'corr-9')
      .send({ reason: 'Persistent cough' });
    expect(lines).toEqual([expect.objectContaining({
      level: 'info', message: 'request', method: 'POST', path: '/api/appointments/:id', status: 201,
      durationMs: expect.any(Number), correlationId: 'corr-9',
    })]);
    expect(JSON.stringify(lines)).not.toMatch(/secret|cough/);
  });
});
