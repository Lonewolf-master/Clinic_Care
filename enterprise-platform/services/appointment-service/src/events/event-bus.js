import { randomUUID } from 'node:crypto';

/** Events published by the Appointment Service — CC-M2-SPEC-v1.0 §6.1. */
export const TOPICS = Object.freeze({
  BOOKED: 'appointment.booked',
  RESCHEDULED: 'appointment.rescheduled',
  CANCELLED: 'appointment.cancelled',
  CHECKED_IN: 'appointment.checked_in',
  STARTED: 'appointment.started',
  COMPLETED: 'appointment.completed',
});

/** Which sibling service consumes each topic (§6.1 "Consumer" column). */
const CONSUMER_BY_TOPIC = Object.freeze({
  [TOPICS.BOOKED]: 'notification',
  [TOPICS.RESCHEDULED]: 'notification',
  [TOPICS.CANCELLED]: 'notification',
  [TOPICS.CHECKED_IN]: 'clinical',
  [TOPICS.STARTED]: 'clinical',
  [TOPICS.COMPLETED]: 'reporting',
});

function envelope(topic, payload) {
  return {
    eventId: randomUUID(),
    topic,
    source: 'appointment-svc',
    occurredAt: new Date().toISOString(),
    payload,
  };
}

/**
 * Prototype transport allowed by OD-08: POSTs each event to the consumer's
 * `/internal/events` endpoint. publish() never throws — events are sent after
 * the database commit, so a slow or missing consumer must not fail the request.
 * It is best-effort only: production needs a durable broker/outbox (OD-08).
 */
export class HttpEventBus {
  constructor({ services, fetchImpl = fetch, timeoutMs = 3000, logger = console }) {
    this.services = services;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.logger = logger;
  }

  async publish(topic, payload) {
    const consumer = CONSUMER_BY_TOPIC[topic];
    const baseUrl = consumer && this.services[consumer];
    const event = envelope(topic, payload);
    if (!baseUrl) {
      this.logger.info?.(`[events] ${topic} not delivered: no URL configured for ${consumer ?? 'consumer'}`);
      return { delivered: false, reason: 'NO_CONSUMER_URL', event };
    }
    try {
      const res = await this.fetchImpl(new URL('/internal/events', baseUrl), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { delivered: true, event };
    } catch (err) {
      this.logger.warn?.(`[events] ${topic} delivery to ${consumer} failed: ${err.message}`);
      return { delivered: false, reason: 'DELIVERY_FAILED', event };
    }
  }
}

/**
 * Placeholder for the production broker. [BLOCKED: OD-08] — the event bus
 * technology is undecided, so this only logs. Swap in a real driver here.
 */
export class AsyncEventBus {
  constructor({ logger = console } = {}) {
    this.logger = logger;
  }

  async publish(topic, payload) {
    const event = envelope(topic, payload);
    this.logger.warn?.(`[events] ${topic} dropped: async event bus not implemented [BLOCKED: OD-08]`);
    return { delivered: false, reason: 'NOT_IMPLEMENTED', event };
  }
}

/** Records events in memory; used by tests. */
export class InMemoryEventBus {
  constructor() {
    this.events = [];
  }

  async publish(topic, payload) {
    const event = envelope(topic, payload);
    this.events.push(event);
    return { delivered: true, event };
  }

  ofTopic(topic) {
    return this.events.filter((e) => e.topic === topic).map((e) => e.payload);
  }
}

/**
 * Publishes without making the HTTP response wait for consumers
 * (NFR-PERF-01). Call only after the related DB transaction has committed.
 */
export function publishInBackground(eventBus, topic, payload) {
  Promise.resolve()
    .then(() => eventBus.publish(topic, payload))
    .catch((err) => console.warn(`[events] ${topic} publish error: ${err.message}`));
}

/**
 * appointment.booked / appointment.cancelled exist only to trigger an SMS, so
 * when the patient has no registered phone nothing is dispatched at all
 * (FR-APT-04, TC-NOT-APT-04). Returns whether the event was dispatched.
 */
export function publishNotification(eventBus, topic, payload) {
  if (!payload.patientPhone) {
    console.info(`[events] ${topic} for ${payload.appointmentId} not dispatched: patient has no phone`);
    return false;
  }
  publishInBackground(eventBus, topic, payload);
  return true;
}

export function createEventBus(config, deps = {}) {
  return config.eventBusMode === 'async'
    ? new AsyncEventBus(deps)
    : new HttpEventBus({ services: config.services, ...deps });
}
