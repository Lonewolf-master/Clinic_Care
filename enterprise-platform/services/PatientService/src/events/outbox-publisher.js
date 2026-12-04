// WHAT: Drains pending events, retries failures, and moves exhausted events to DEAD.
// COVERS: transactional outbox and at-least-once delivery
// USES: outbox model, publisher port, clock
export function createOutboxPublisher({ outboxEvent, eventPublisher, config, clock = { now: () => new Date() }, logger = { error() {} } }) {
  let timer;
  return {
    async drain() {
      if (outboxEvent.processPending) {
        const result = await outboxEvent.processPending((row) => eventPublisher.publish(row.payload), 50, config.outboxMaxAttempts);
        for (const eventId of result.deadEvents ?? []) logger.error({ eventId }, 'Outbox event dead-lettered');
        return result.count;
      }
      const events = await outboxEvent.pending(50);
      for (const row of events) {
        try {
          await eventPublisher.publish(row.payload);
          await outboxEvent.markPublished(row.eventId, clock.now().toISOString());
        } catch (error) {
          const attempts = (row.attempts ?? 0) + 1;
          const lastError = String(error.name ?? 'Error').slice(0, 300);
          await outboxEvent.markFailed(row.eventId, attempts, lastError, attempts >= config.outboxMaxAttempts);
          if (attempts >= config.outboxMaxAttempts) logger.error({ eventId: row.eventId }, 'Outbox event dead-lettered');
        }
      }
      return events.length;
    },
    start() { if (!timer) timer = setInterval(() => this.drain().catch(() => {}), config.outboxPollMs); },
    stop() { if (timer) clearInterval(timer); timer = undefined; }
  };
}
