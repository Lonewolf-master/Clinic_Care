export class HttpEventBus {
  constructor({ url, token = '', fetchImpl = fetch, timeoutMs = 3000 }) {
    Object.assign(this, { url, token, fetchImpl, timeoutMs });
  }

  async send(event) {
    if (!this.url) return { delivered: false, reason: 'NO_EVENT_BUS_URL' };
    try {
      const response = await this.fetchImpl(this.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
          ...(event.correlationId ? { 'correlation-id': event.correlationId } : {}),
        },
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (response.ok) return { delivered: true };
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        return { delivered: false, reason: 'UNROUTED', error: `HTTP ${response.status}` };
      }
      return { delivered: false, reason: 'DELIVERY_FAILED', error: `HTTP ${response.status}` };
    } catch (error) {
      return { delivered: false, reason: 'DELIVERY_FAILED', error: error.name ?? 'NetworkError' };
    }
  }
}

export class InMemoryEventBus {
  constructor() {
    this.events = [];
  }

  async send(event) {
    this.events.push(event);
    return { delivered: true };
  }
}
