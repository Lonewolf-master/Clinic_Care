import { EVENT_SOURCE } from './outbox.js';

/**
 * Delivers outbox rows at least once (SRS-INT-25..29), the same design as appointment-svc:
 * a row is claimed by pushing next_attempt_at out by a lease (FOR UPDATE SKIP LOCKED), so no HTTP
 * call runs under a database lock and replicas never send the same row at the same time.
 * Routing (prototype HTTP transport, OD-08):
 *   audit.recorded.v1           → identity-svc POST /api/v1/internal/audit-logs (eventId = outbox id, idempotent)
 *   lab.result.validated.v1     → Notification Service  POST {NOTIFICATION_SVC_URL}/internal/events (FR-NOT-02)
 *                                 and clinical-svc      POST {CLINICAL_SVC_URL}/api/v1/internal/events (FR-CLN-08)
 * An event with several consumers is PUBLISHED once every configured consumer accepted it; a retry
 * resends to all of them (consumers deduplicate by eventId).
 * No URL configured → UNROUTED (kept; replay by resetting to PENDING). Failures retry with
 * exponential backoff and jitter; after maxAttempts the row is DEAD_LETTER and an error is logged.
 */
export function toEnvelope(row) {
  return {
    eventId: row.outbox_id,
    eventType: row.event_type,
    timestamp: row.created_at.toISOString(),
    source: EVENT_SOURCE,
    correlationId: row.correlation_id,
    data: row.payload,
  };
}

export function createTransport({ config, fetchImpl = fetch, timeoutMs = 3000 }) {
  const { identitySvcUrl, notificationSvcUrl, clinicalSvcUrl, internalToken } = config.events;
  const post = async (url, body, correlationId) => {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json', 'x-service-name': EVENT_SOURCE,
        ...(internalToken ? { 'x-internal-token': internalToken } : {}),
        ...(correlationId ? { 'x-correlation-id': correlationId } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  };
  const consumers = {
    'lab.result.validated.v1': [[notificationSvcUrl, '/internal/events'], [clinicalSvcUrl, '/api/v1/internal/events']],
  };
  return async (row) => {
    if (row.event_type === 'audit.recorded.v1') {
      if (!identitySvcUrl || !internalToken) return { routed: false };
      await post(new URL('/api/v1/internal/audit-logs', identitySvcUrl), {
        ...row.payload, eventId: row.outbox_id, timestamp: row.created_at.toISOString(), ...(row.correlation_id ? { correlationId: row.correlation_id } : {}),
      }, row.correlation_id);
      return { routed: true };
    }
    const targets = (consumers[row.event_type] ?? []).filter(([base]) => base);
    if (!targets.length) return { routed: false };
    const envelope = toEnvelope(row);
    await Promise.all(targets.map(([base, path]) => post(new URL(path, base), envelope, row.correlation_id)));
    return { routed: true };
  };
}

export class OutboxDispatcher {
  constructor({ pool, transport, logger, random = Math.random, batchSize = 20, intervalMs = 1000, leaseMs = 30_000, maxAttempts = 8, baseDelayMs = 1000, maxDelayMs = 300_000 }) {
    Object.assign(this, { pool, transport, logger, random, batchSize, intervalMs, leaseMs, maxAttempts, baseDelayMs, maxDelayMs });
    this.timer = null;
    this.current = null;
    this.rerun = false;
  }

  backoffMs(attempt) {
    const raw = Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** (attempt - 1));
    return Math.round(raw * (0.5 + this.random() * 0.5));
  }

  async runOnce() {
    const { rows } = await this.pool.query(
      `UPDATE outbox_events SET next_attempt_at = NOW() + make_interval(secs => $2::double precision / 1000)
        WHERE outbox_id IN (SELECT outbox_id FROM outbox_events WHERE status = 'PENDING' AND next_attempt_at <= NOW()
                             ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED)
        RETURNING *`,
      [this.batchSize, this.leaseMs],
    );
    rows.sort((a, b) => a.created_at - b.created_at);
    for (const row of rows) await this.deliver(row);
    return rows.length;
  }

  async deliver(row) {
    try {
      const { routed } = await this.transport(row);
      await this.pool.query(
        routed
          ? `UPDATE outbox_events SET status = 'PUBLISHED', published_at = NOW(), last_error = NULL WHERE outbox_id = $1`
          : `UPDATE outbox_events SET status = 'UNROUTED', last_error = 'NO_CONSUMER_URL' WHERE outbox_id = $1`,
        [row.outbox_id],
      );
    } catch (err) {
      const attempt = row.retry_count + 1;
      const error = String(err.message).slice(0, 500);
      if (attempt >= this.maxAttempts) {
        await this.pool.query(`UPDATE outbox_events SET status = 'DEAD_LETTER', retry_count = $2, last_error = $3 WHERE outbox_id = $1`, [row.outbox_id, attempt, error]);
        // SRS-INT-29: dead letters need an Admin alert; this error log is the hook until monitoring exists.
        this.logger.error('outbox ALERT: dead-lettered', { eventType: row.event_type, outboxId: row.outbox_id, attempts: attempt, error });
        return;
      }
      await this.pool.query(
        `UPDATE outbox_events SET retry_count = $2, last_error = $3, next_attempt_at = NOW() + make_interval(secs => $4::double precision / 1000) WHERE outbox_id = $1`,
        [row.outbox_id, attempt, error, this.backoffMs(attempt)],
      );
    }
  }

  async drain() {
    if (this.current) { this.rerun = true; return this.current; }
    this.current = (async () => {
      try {
        do {
          this.rerun = false;
          while ((await this.runOnce()) > 0) { /* more due rows */ }
        } while (this.rerun);
      } finally { this.current = null; }
    })();
    return this.current;
  }

  /** Called after a commit that queued events, so delivery starts now rather than at the next poll. */
  wake() { this.drain().catch((err) => this.logger.warn('outbox dispatch failed', { error: err.message })); }

  start() {
    if (!this.timer) { this.timer = setInterval(() => this.wake(), this.intervalMs); this.timer.unref?.(); }
  }

  async stop() {
    clearInterval(this.timer);
    this.timer = null;
    await this.current?.catch(() => {});
  }
}
