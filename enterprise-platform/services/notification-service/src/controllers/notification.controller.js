import { NotificationService } from '../services/notification.service.js';
import { asyncHandler } from '../utils/async-handler.js';

export const getAll = asyncHandler(async (_req, res) => {
  const items = await NotificationService.getAll();
  res.status(200).json({ count: items.length, data: items });
});

export const create = asyncHandler(async (req, res) => {
  const correlationId = req.correlationId || req.headers['x-correlation-id'];
  const created = await NotificationService.create(req.body, correlationId);
  res.status(201).json({ data: created });
});
