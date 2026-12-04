import { defaultLogger } from '../logger.js';
/**
 * Transactional outbox (SRS-INT-25..29, AGENTS.md §8.9, data-integrity.md §3).
 *
 * Producers call enqueueEvent()/enqueueNotification() with the transaction
 * client of the change the event describes, so both commit or neither does.
 * OutboxDispatcher then delivers due rows through the configured EventBus:
 *   - at least once (a crash after sending but before marking re-sends; consumers dedupe on eventId)
 *   - no ordering guarantee across retries (consumers must tolerate out-of-order events, AGENTS.md §8.4)
 *   - bounded exponential backoff with jitter, DEAD_LETTER + error log (Admin alert) after maxAttempts
 * A row is claimed by pushing its next_attempt_at out by a lease, so the HTTP
 * call never runs while holding a database lock and a second replica skips it.
 */

export const OUTBOX_SOURCE = 'appointment-svc';

/** `availableAt` (a Date) schedules delivery for later — used for the 24h reminder. */
export async function enqueueEvent(client, { topic, payload, correlationId = null, version = '1.0', availableAt = null }) {
  const { rows: [row] } = await client.query(
    `INSERT INTO outbox_events (event_type, event_version, correlation_id, payload, next_attempt_at)
     VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, NOW())) RETURNING outbox_id`,
    [topic, version, correlationId, JSON.stringify(payload), availableAt],
  );
  return row.outbox_id;
}

/**
 * Notification events exist only to trigger an SMS, so a patient with no phone
 * gets no event at all (CONS BR-APT-04, TC-NOT-APT-04). Returns whether one was queued.
 */
export async function enqueueNotification(client, { topic, payload, correlationId = null, availableAt = null, logger = defaultLogger }) {
  if (!payload.patientPhone) {
    logger.info?.(`[events] ${topic} for ${payload.appointmentId} not queued: patient has no phone`);
    return false;
  }
  await enqueueEvent(client, { topic, payload, correlationId, availableAt });
  return true;
}

/**
 * Withdraws a not-yet-sent reminder for an appointment that was rescheduled,
 * cancelled or marked no-show. A reminder already claimed by the dispatcher at
 * this instant may still go out (at-least-once); it is then marked PUBLISHED.
 */
export async function supersedeReminder(client, appointmentId) {
  await client.query(
    `UPDATE outbox_events SET status = 'SUPERSEDED'
      WHERE event_type = 'appointment.reminder_due' AND status = 'PENDING' AND payload ->> 'appointmentId' = $1`,
    [appointmentId],
  );
}

/** The published event envelope (events.md §1). `topic` duplicates eventType for prototype consumers. */
export function toEnvelope(row) {
  return {
    eventId: row.outbox_id,
    eventType: row.event_type,
    eventVersion: row.event_version,
    topic: row.event_type,
    source: OUTBOX_SOURCE,
    occurredAt: row.created_at.toISOString(),
    correlationId: row.correlation_id,
    payload: row.payload,
  };
}

/** Results that mean "nowhere to send it", not "sending failed": park as UNROUTED instead of retrying. */
const UNROUTED_REASONS = new Set(['NO_CONSUMER_URL', 'NOT_IMPLEMENTED']);

export class OutboxDispatcher {
  constructor({
    pool, eventBus, logger = defaultLogger, random = Math.random,
    batchSize = 20, intervalMs = 1000, leaseMs = 30_000,
    maxAttempts = 8, baseDelayMs = 1000, maxDelayMs = 5 * 60_000,
  }) {
    Object.assign(this, { pool, eventBus, logger, random, batchSize, intervalMs, leaseMs, maxAttempts, baseDelayMs, maxDelayMs });
    this.timer = null;
    this.current = null; // the in-flight runOnce() promise, if any
    this.rerun = false;
  }

  /** Delay before the given attempt number (1-based): base·2^(n-1), capped, with 50–100% jitter. */
  backoffMs(attempt) {
    const raw = Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** (attempt - 1));
    return Math.round(raw * (0.5 + this.random() * 0.5));
  }

  /** Claims and delivers one batch of due rows. Returns how many rows were handled. */
  async runOnce() {
    const { rows } = await this.pool.query(
      `UPDATE outbox_events SET next_attempt_at = NOW() + make_interval(secs => $2::double precision / 1000)
        WHERE outbox_id IN (
          SELECT outbox_id FROM outbox_events
           WHERE status = 'PENDING' AND next_attempt_at <= NOW()
           ORDER BY created_at
           LIMIT $1
           FOR UPDATE SKIP LOCKED)
        RETURNING *`,
      [this.batchSize, this.leaseMs],
    );
    rows.sort((a, b) => a.created_at - b.created_at);
    for (const row of rows) await this.deliver(row);
    return rows.length;
  }

  async deliver(row) {
    let result;
    try {
      result = await this.eventBus.send(toEnvelope(row));
    } catch (err) {
      result = { delivered: false, reason: 'DELIVERY_FAILED', error: err.message };
    }

    if (result.delivered) {
      await this.pool.query(
        `UPDATE outbox_events SET status = 'PUBLISHED', published_at = NOW(), last_error = NULL WHERE outbox_id = $1`,
        [row.outbox_id],
      );
      return;
    }
    if (UNROUTED_REASONS.has(result.reason)) {
      await this.pool.query(
        `UPDATE outbox_events SET status = 'UNROUTED', last_error = $2 WHERE outbox_id = $1`,
        [row.outbox_id, result.reason],
      );
      return;
    }

    const attempt = row.retry_count + 1;
    const error = String(result.error ?? result.reason ?? 'unknown').slice(0, 500);
    if (attempt >= this.maxAttempts) {
      await this.pool.query(
        `UPDATE outbox_events SET status = 'DEAD_LETTER', retry_count = $2, last_error = $3 WHERE outbox_id = $1`,
        [row.outbox_id, attempt, error],
      );
      // SRS-INT-29: dead letters need an Admin alert; this error log is the alert hook until monitoring exists.
      this.logger.error?.(`[outbox] ALERT dead-lettered ${row.event_type} ${row.outbox_id} after ${attempt} attempts: ${error}`);
      return;
    }
    await this.pool.query(
      `UPDATE outbox_events
          SET retry_count = $2, last_error = $3, next_attempt_at = NOW() + make_interval(secs => $4::double precision / 1000)
        WHERE outbox_id = $1`,
      [row.outbox_id, attempt, error, this.backoffMs(attempt)],
    );
  }

  /** Runs batches until nothing is due. One run at a time per process. */
  async drain() {
    if (this.current) {
      this.rerun = true;
      return this.current;
    }
    this.current = (async () => {
      try {
        do {
          this.rerun = false;
          while ((await this.runOnce()) > 0) { /* keep going while rows are due */ }
        } while (this.rerun);
      } finally {
        this.current = null;
      }
    })();
    return this.current;
  }

  /** Called after a commit that queued events, so delivery starts at once rather than at the next poll. */
  wake() {
    this.drain().catch((err) => this.logger.warn?.(`[outbox] dispatch failed: ${err.message}`));
  }

  start() {
    if (!this.timer) {
      this.timer = setInterval(() => this.wake(), this.intervalMs);
      this.timer.unref?.();
    }
  }

  async stop() {
    clearInterval(this.timer);
    this.timer = null;
    await this.current?.catch(() => {});
  }
}
