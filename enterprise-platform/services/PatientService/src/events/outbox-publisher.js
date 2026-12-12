// WHAT: Drains pending events, retries failures, and moves exhausted events to DEAD.
// COVERS: transactional outbox and at-least-once delivery
// USES: outbox model, publisher port, clock
export function createOutboxPublisher({ outboxEvent, eventPublisher, config, clock = { now: () => new Date() }, logger = { error() {}, warn() {} } }) {
  let timer;
  const publish = async (row) => {
    const result = await eventPublisher.publish(row.payload);
    if (result?.delivered !== false) return;
    if (result.reason === 'NO_CONSUMER' || result.reason === 'NO_CONSUMER_URL') {
      return { unrouted: true, reason: result.reason };
    }
    throw new Error(result.error ?? result.reason ?? 'Event delivery failed');
  };
  return {
    async drain() {
      if (outboxEvent.processPending) {
        const result = await outboxEvent.processPending(publish, 50, config.outboxMaxAttempts);
        for (const eventId of result.deadEvents ?? []) logger.error({ eventId }, 'Outbox event dead-lettered');
        for (const eventId of result.failedEvents ?? []) logger.warn({ eventId }, 'Outbox delivery failed; retry scheduled');
        for (const eventId of result.unroutedEvents ?? []) logger.warn({ eventId }, 'Outbox event has no compatible consumer');
        return result.count;
      }
      const events = await outboxEvent.pending(50);
      for (const row of events) {
        try {
          const result = await publish(row);
          if (result?.unrouted) {
            await outboxEvent.markUnrouted(row.eventId, result.reason);
            logger.warn({ eventId: row.eventId }, 'Outbox event has no compatible consumer');
          } else {
            await outboxEvent.markPublished(row.eventId, clock.now().toISOString());
          }
        } catch (error) {
          const attempts = (row.attempts ?? 0) + 1;
          const lastError = String(error.name ?? 'Error').slice(0, 300);
          await outboxEvent.markFailed(row.eventId, attempts, lastError, attempts >= config.outboxMaxAttempts);
          if (attempts >= config.outboxMaxAttempts) logger.error({ eventId: row.eventId }, 'Outbox event dead-lettered');
          else logger.warn?.({ eventId: row.eventId }, 'Outbox delivery failed; retry scheduled');
        }
      }
      return events.length;
    },
    start() {
      if (!timer) timer = setInterval(() => this.drain().catch((error) => {
        logger.error({ errorType: error.name ?? 'Error' }, 'Outbox drain failed');
      }), config.outboxPollMs);
    },
    stop() { if (timer) clearInterval(timer); timer = undefined; }
  };
}
