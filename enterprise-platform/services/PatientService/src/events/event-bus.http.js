const APPROVED_EVENT_ROUTES = Object.freeze({});

export function createHttpEventBus({
  routes = APPROVED_EVENT_ROUTES,
  internalServiceToken = '',
  fetchImpl = fetch,
  timeoutMs = 3000,
  logger = { warn() {} },
} = {}) {
  return {
    async publish(event) {
      const url = routes[event.eventName];
      if (!url) {
        logger.warn({ eventName: event.eventName }, 'Patient event remains unrouted: no compatible consumer is approved');
        return { delivered: false, reason: 'NO_CONSUMER' };
      }
      if (!internalServiceToken) throw new Error('INTERNAL_SERVICE_TOKEN is required for internal event delivery');

      const response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-internal-token': internalServiceToken,
          'x-service-name': 'patient-service',
        },
        body: JSON.stringify({
          eventId: event.eventId,
          eventType: event.eventName,
          timestamp: event.occurredAt,
          source: 'patient-service',
          correlationId: event.correlationId ?? null,
          data: {},
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { delivered: true };
    },
  };
}
