import { randomUUID } from 'node:crypto';

// In-memory until the notification_svc schema is wired: records are lost on restart.
const notificationsStore = [];
const byEventId = new Map();

export class NotificationService {
  static async getAll() {
    return [...notificationsStore];
  }

  /**
   * Records an inbound event as a notification, once per eventId. Delivery (recipients, templates,
   * provider) is not implemented, so the record stays RECEIVED. The event's `data` is not stored.
   * Returns { notification, duplicate }.
   */
  static async recordEvent(event) {
    const existing = byEventId.get(event.eventId);
    if (existing) return { notification: existing, duplicate: true };
    const record = {
      id: randomUUID(),
      eventId: event.eventId,
      eventType: event.eventType,
      source: event.source,
      correlationId: event.correlationId,
      occurredAt: event.occurredAt,
      status: 'RECEIVED',
      createdAt: new Date().toISOString(),
    };
    notificationsStore.push(record);
    byEventId.set(record.eventId, record);
    return { notification: record, duplicate: false };
  }
}
