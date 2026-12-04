const NotificationModel = require('../models/notification.model');
const notificationPublisher = require('../events/publishers/notification.publisher');

class NotificationService {
  static async getAll() {
    return await NotificationModel.findAll();
  }

  static async create(payload, correlationId) {
    const created = await NotificationModel.create(payload);
    await notificationPublisher.publishCreated(created, correlationId);
    return created;
  }
}

module.exports = NotificationService;
