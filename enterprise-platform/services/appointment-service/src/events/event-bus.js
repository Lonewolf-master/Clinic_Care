import { defaultLogger } from '../logger.js';
import { randomUUID } from 'node:crypto';
import { OUTBOX_SOURCE } from './outbox.js';

/** Events published by the Appointment Service — CC-M2-SPEC-v1.0 §6.1, events.md §2. */
export const TOPICS = Object.freeze({
  BOOKED: 'appointment.booked',
  RESCHEDULED: 'appointment.rescheduled',
  CANCELLED: 'appointment.cancelled',
  CHECKED_IN: 'appointment.checked_in',
  STARTED: 'appointment.started',
  COMPLETED: 'appointment.completed',
  REMINDER_DUE: 'appointment.reminder_due',
  QUEUE_CALLED: 'queue.called',
});

/** Which sibling service consumes each topic (§6.1 "Consumer" column). */
const CONSUMER_BY_TOPIC = Object.freeze({
  [TOPICS.BOOKED]: 'notification',
  [TOPICS.RESCHEDULED]: 'notification',
  [TOPICS.CANCELLED]: 'notification',
  [TOPICS.REMINDER_DUE]: 'notification',
  [TOPICS.QUEUE_CALLED]: 'notification',
});

/** Envelope for an event that did not come from the outbox (ad-hoc publish). */
function adHocEnvelope(topic, payload) {
  return {
    eventId: randomUUID(),
    eventType: topic,
    eventVersion: '1.0',
    topic,
    source: OUTBOX_SOURCE,
    occurredAt: new Date().toISOString(),
    correlationId: null,
    payload,
  };
}

/**
 * HTTP is the approved current transport (OD-08). `send(envelope)` resolves to
 * `{ delivered, reason?, error? }`; the outbox owns retries and dead-lettering.
 */

/** Posts notification event metadata to its internal receiver without forwarding patient payloads. */
export class HttpEventBus {
  constructor({ services, internalServiceToken = '', fetchImpl = fetch, timeoutMs = 3000, logger = defaultLogger }) {
    this.services = services;
    this.internalServiceToken = internalServiceToken;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.logger = logger;
  }

  async send(event) {
    const consumer = CONSUMER_BY_TOPIC[event.eventType];
    if (!consumer) {
      this.logger.info?.(`[events] ${event.eventType} remains unrouted: no compatible consumer is approved`);
      return { delivered: false, reason: 'NO_CONSUMER' };
    }
    const baseUrl = consumer && this.services[consumer];
    if (!baseUrl) {
      this.logger.info?.(`[events] ${event.eventType} remains unrouted: no URL configured for ${consumer}`);
      return { delivered: false, reason: 'NO_CONSUMER_URL' };
    }
    if (!this.internalServiceToken) {
      return { delivered: false, reason: 'AUTH_NOT_CONFIGURED' };
    }
    try {
      const res = await this.fetchImpl(new URL('/internal/events', baseUrl), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-internal-token': this.internalServiceToken,
          'x-service-name': 'appointment-svc',
          ...(event.correlationId ? { 'x-correlation-id': event.correlationId } : {}),
        },
        body: JSON.stringify({
          eventId: event.eventId,
          eventType: event.eventType,
          timestamp: event.occurredAt,
          source: event.source,
          correlationId: event.correlationId,
          data: {},
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { delivered: true };
    } catch (err) {
      this.logger.warn?.(`[events] ${event.eventType} delivery to ${consumer} failed: ${err.message}`);
      return { delivered: false, reason: 'DELIVERY_FAILED', error: err.message };
    }
  }

  async publish(topic, payload) {
    const event = adHocEnvelope(topic, payload);
    return { ...(await this.send(event)), event };
  }
}

/** Records events in memory; used by tests. */
export class InMemoryEventBus {
  constructor() {
    this.events = [];
  }

  async send(event) {
    this.events.push(event);
    return { delivered: true };
  }

  async publish(topic, payload) {
    const event = adHocEnvelope(topic, payload);
    await this.send(event);
    return { delivered: true, event };
  }

  ofTopic(topic) {
    return this.events.filter((e) => e.eventType === topic).map((e) => e.payload);
  }
}

export function createEventBus(config, deps = {}) {
  return new HttpEventBus({
    services: config.services,
    internalServiceToken: config.internalServiceToken,
    ...deps,
  });
}
