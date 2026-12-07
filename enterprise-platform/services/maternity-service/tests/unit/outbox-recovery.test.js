import { describe, expect, it } from 'vitest';
import { OutboxDispatcher } from '../../src/events/outbox.js';

const silent = { info() {}, error() {} };

/** Fake pool: rows by status/last_error, understands only the requeue statement. */
function fakePool(rows) {
  return {
    rows,
    async query(sql) {
      if (!sql.includes("SET status = 'PENDING'")) throw new Error(`unexpected SQL: ${sql}`);
      let rowCount = 0;
      for (const row of rows) {
        if (row.status === 'UNROUTED' && row.lastError === 'NO_EVENT_BUS_URL') {
          Object.assign(row, { status: 'PENDING', lastError: null });
          rowCount += 1;
        }
      }
      return { rowCount };
    },
  };
}

describe('outbox events parked without a transport', () => {
  const parked = () => [
    { id: 'audit', status: 'UNROUTED', lastError: 'NO_EVENT_BUS_URL' },
    { id: 'refused', status: 'UNROUTED', lastError: 'HTTP 404' },
    { id: 'sent', status: 'PUBLISHED', lastError: null },
  ];

  it('requeues only rows parked for a missing transport once a transport is configured', async () => {
    const pool = fakePool(parked());
    const outbox = new OutboxDispatcher({ pool, eventBus: { url: 'https://events.example.test' }, logger: silent });
    expect(await outbox.requeueParkedForMissingTransport()).toBe(1);
    expect(pool.rows.map(({ id, status }) => [id, status])).toEqual([['audit', 'PENDING'], ['refused', 'UNROUTED'], ['sent', 'PUBLISHED']]);
  });

  it('leaves them parked while there is still no transport', async () => {
    const pool = fakePool(parked());
    const outbox = new OutboxDispatcher({ pool, eventBus: { url: '' }, logger: silent });
    expect(await outbox.requeueParkedForMissingTransport()).toBe(0);
    expect(pool.rows[0].status).toBe('UNROUTED');
  });

  it('runs the requeue on start and waits for it on stop', async () => {
    const pool = fakePool(parked());
    const outbox = new OutboxDispatcher({ pool, eventBus: { url: 'https://events.example.test' }, logger: silent, intervalMs: 60_000 });
    outbox.start();
    await outbox.stop();
    expect(pool.rows[0].status).toBe('PENDING');
  });
});
