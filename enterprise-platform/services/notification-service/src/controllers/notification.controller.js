import { NotificationService } from '../services/notification.service.js';
import { asyncHandler } from '../utils/async-handler.js';
import { validateInboundEvent } from '../domain/inbound-events.js';

export const getAll = asyncHandler(async (_req, res) => {
  const items = await NotificationService.getAll();
  res.status(200).json({ count: items.length, data: items });
});

/** POST /internal/events: the only way a notification is created. 202 new, 200 duplicate. */
export const receiveEvent = asyncHandler(async (req, res) => {
  const event = validateInboundEvent(req.body);
  const { notification, duplicate } = await NotificationService.recordEvent(event);
  res.status(duplicate ? 200 : 202).json({
    status: 'success',
    data: { notificationId: notification.id, eventId: notification.eventId, duplicate },
    meta: { requestId: req.correlationId, timestamp: new Date().toISOString() },
  });
});
