import { describe, expect, it } from 'vitest';
import { OutboxDispatcher } from '../../src/events/outbox.js';

const silent = { info() {}, error() {} };
const BUS = { url: 'https://events.example.test' };

/**
 * Fake pool. The requeue UPDATE is applied only through the predicates it actually carries: each WHERE condition is
 * parsed from the submitted SQL, so dropping one from production code changes which rows move (and fails the test).
 * Claim queries return no rows. `hold` makes the next requeue wait for a manual release; `failNext` makes it throw.
 */
function fakePool(rows) {
  const pool = {
    rows, requeueCalls: 0, hold: null, failNext: false,
    async query(sql) {
      if (!sql.startsWith('UPDATE outbox_events SET status = \'PENDING\'')) return { rows: [] };
      pool.requeueCalls += 1;
      if (pool.failNext) { pool.failNext = false; throw new Error('connection terminated'); }
      if (pool.hold) await pool.hold;
      const where = sql.slice(sql.indexOf('WHERE') + 5);
      const conditions = [...where.matchAll(/(\w+) = '([^']*)'/g)].map(([, column, value]) => [column, value]);
      expect(conditions).toEqual([['status', 'UNROUTED'], ['last_error', 'NO_EVENT_BUS_URL']]);
      const column = { status: 'status', last_error: 'lastError' };
      let rowCount = 0;
      for (const row of rows) {
        if (conditions.every(([name, value]) => row[column[name]] === value)) {
          Object.assign(row, { status: 'PENDING', lastError: null });
          rowCount += 1;
        }
      }
      return { rowCount };
    },
  };
  return pool;
}

const parked = () => [
  { id: 'audit', status: 'UNROUTED', lastError: 'NO_EVENT_BUS_URL' },
  { id: 'refused', status: 'UNROUTED', lastError: 'HTTP 404' },
  { id: 'failed', status: 'DEAD_LETTER', lastError: 'NO_EVENT_BUS_URL' },
  { id: 'sent', status: 'PUBLISHED', lastError: null },
];
const statuses = (pool) => pool.rows.map(({ id, status }) => [id, status]);

describe('outbox events parked without a transport', () => {
  it('requeues only UNROUTED rows parked for a missing transport', async () => {
    const pool = fakePool(parked());
    const outbox = new OutboxDispatcher({ pool, eventBus: BUS, logger: silent });
    expect(await outbox.requeueParkedForMissingTransport()).toBe(1);
    expect(statuses(pool)).toEqual([['audit', 'PENDING'], ['refused', 'UNROUTED'], ['failed', 'DEAD_LETTER'], ['sent', 'PUBLISHED']]);
  });

  it('leaves them parked while there is still no transport', async () => {
    const pool = fakePool(parked());
    const outbox = new OutboxDispatcher({ pool, eventBus: { url: '' }, logger: silent });
    expect(await outbox.requeueParkedForMissingTransport()).toBe(0);
    expect(pool.requeueCalls).toBe(0);
  });

  it('stop() waits for a recovery still in progress', async () => {
    const pool = fakePool(parked());
    let release;
    pool.hold = new Promise((resolve) => { release = resolve; });
    const outbox = new OutboxDispatcher({ pool, eventBus: BUS, logger: silent, intervalMs: 60_000 });
    outbox.start();
    let stopped = false;
    const stopping = outbox.stop().then(() => { stopped = true; });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(stopped).toBe(false);
    expect(pool.rows[0].status).toBe('UNROUTED');
    release();
    await stopping;
    expect(stopped).toBe(true);
    expect(pool.rows[0].status).toBe('PENDING');
  });

  it('retries recovery on the next tick after a transient database failure, then stops retrying', async () => {
    const pool = fakePool(parked());
    pool.failNext = true;
    const outbox = new OutboxDispatcher({ pool, eventBus: BUS, logger: silent });
    await outbox.wake();
    expect(pool.rows[0].status).toBe('UNROUTED');
    await outbox.wake();
    expect(pool.rows[0].status).toBe('PENDING');
    await outbox.wake();
    expect(pool.requeueCalls).toBe(2);
  });
});
