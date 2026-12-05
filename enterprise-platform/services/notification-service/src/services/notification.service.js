const notificationsStore = [];

export class NotificationService {
  static async getAll() {
    return [...notificationsStore];
  }

  static async create(payload, correlationId) {
    const record = {
      id: Date.now().toString(),
      channel: payload?.channel || 'SMS',
      recipientId: payload?.recipientId || null,
      message: payload?.message || '',
      correlationId: correlationId || null,
      createdAt: new Date().toISOString(),
    };
    notificationsStore.push(record);
    return record;
  }
}
