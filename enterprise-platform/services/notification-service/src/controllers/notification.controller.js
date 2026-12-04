const NotificationService = require('../services/notification.service');
const NotificationView = require('../views/notification.view');
const asyncHandler = require('../utils/asyncHandler');

exports.getAll = asyncHandler(async (req, res) => {
  const items = await NotificationService.getAll();
  res.status(200).json(NotificationView.formatMany(items));
});

exports.create = asyncHandler(async (req, res) => {
  const correlationId = req.headers['x-correlation-id'];
  const created = await NotificationService.create(req.body, correlationId);
  res.status(201).json(NotificationView.formatOne(created));
});
