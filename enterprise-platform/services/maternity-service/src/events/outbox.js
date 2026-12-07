export class OutboxDispatcher {
  constructor({ pool, eventBus, logger, intervalMs = 1000, maxAttempts = 8, baseDelayMs = 1000, maxDelayMs = 300000 }) {
    Object.assign(this, { pool, eventBus, logger, intervalMs, maxAttempts, baseDelayMs, maxDelayMs });
    this.timer = null;
    this.current = null;
    this.recovered = false;
  }

  async claimBatch(limit = 20) {
    const { rows } = await this.pool.query(
      `WITH due AS (
         SELECT event_id FROM outbox_events
          WHERE status = 'PENDING' AND next_attempt_at <= now()
            AND (locked_until IS NULL OR locked_until < now())
          ORDER BY created_at
          LIMIT $1 FOR UPDATE SKIP LOCKED
       )
       UPDATE outbox_events AS event
          SET locked_until = now() + interval '30 seconds'
         FROM due
        WHERE event.event_id = due.event_id
       RETURNING event.event_id AS "eventId", event.event_type AS "eventType",
         event.event_version AS "eventVersion", event.correlation_id AS "correlationId",
         event.payload, event.retry_count AS "retryCount"`,
      [limit],
    );
    return rows;
  }

  async runOnce() {
    const rows = await this.claimBatch();
    for (const row of rows) await this.deliver(row);
    return rows.length;
  }

  backoff(attempt) {
    return Math.min(this.maxDelayMs, this.baseDelayMs * (2 ** Math.max(0, attempt - 1)));
  }

  async deliver(row) {
    const event = row.payload;
    const result = await this.eventBus.send(event);
    if (result.delivered) {
      await this.pool.query(
        `UPDATE outbox_events SET status = 'PUBLISHED', published_at = now(),
          locked_until = NULL, last_error = NULL WHERE event_id = $1`,
        [row.eventId],
      );
      return;
    }
    if (result.reason === 'NO_EVENT_BUS_URL' || result.reason === 'UNROUTED') {
      await this.pool.query(
        `UPDATE outbox_events SET status = 'UNROUTED', locked_until = NULL, last_error = $2
          WHERE event_id = $1`,
        [row.eventId, String(result.error ?? result.reason).slice(0, 300)],
      );
      return;
    }
    const attempt = row.retryCount + 1;
    if (attempt >= this.maxAttempts) {
      await this.pool.query(
        `UPDATE outbox_events SET status = 'DEAD_LETTER', retry_count = $2,
          locked_until = NULL, last_error = $3 WHERE event_id = $1`,
        [row.eventId, attempt, String(result.error ?? 'delivery failed').slice(0, 300)],
      );
      this.logger.error({ eventId: row.eventId, eventType: row.eventType }, 'Maternity outbox event dead-lettered');
      return;
    }
    await this.pool.query(
      `UPDATE outbox_events SET retry_count = $2,
        next_attempt_at = now() + ($3 * interval '1 millisecond'),
        locked_until = NULL, last_error = $4 WHERE event_id = $1`,
      [row.eventId, attempt, this.backoff(attempt), String(result.error ?? 'delivery failed').slice(0, 300)],
    );
  }

  wake() {
    if (!this.current) {
      this.current = this.drain().catch((error) => {
        this.logger.error({ errorType: error.name }, 'Maternity outbox dispatch failed');
      }).finally(() => { this.current = null; });
    }
    return this.current;
  }

  async drain() {
    // Recovery of parked events is retried on every tick until it succeeds once (a transient database error at start
    // must not leave them parked for good); a failure never blocks delivery of the rest of the queue.
    if (!this.recovered) {
      try {
        await this.requeueParkedForMissingTransport();
        this.recovered = true;
      } catch (error) {
        this.logger.error({ errorType: error?.name }, 'Could not requeue parked maternity outbox events; will retry');
      }
    }
    while ((await this.runOnce()) > 0) {
      // Continue while another due batch exists.
    }
  }

  /**
   * Events written while no transport was configured were parked as UNROUTED with reason NO_EVENT_BUS_URL and are
   * never claimed again (only PENDING rows are). Once a transport exists, put exactly those back in the queue. Rows
   * a consumer refused (4xx, also UNROUTED) are left alone. Returns the number of requeued events.
   */
  async requeueParkedForMissingTransport() {
    if (!this.eventBus.url) return 0;
    const { rowCount } = await this.pool.query(
      `UPDATE outbox_events SET status = 'PENDING', next_attempt_at = now(), locked_until = NULL, last_error = NULL
        WHERE status = 'UNROUTED' AND last_error = 'NO_EVENT_BUS_URL'`,
    );
    if (rowCount) this.logger.info({ requeued: rowCount }, 'Maternity outbox events parked without a transport requeued');
    return rowCount;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.wake(), this.intervalMs);
    this.timer.unref?.();
    this.wake();
  }

  async stop() {
    clearInterval(this.timer);
    this.timer = null;
    await this.current;
  }
}
