import { validateListQuery, validateTemplateSet } from '../domain/notification.rules.js';
import { AppError, validationError } from '../utils/errors.js';

export function validateInboxQuery(req, res, next) {
  try {
    req.validated = validateListQuery(req.query);
    return next();
  } catch (error) {
    return next(error);
  }
}

export function validateTemplateUpdate(req, res, next) {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)
      || Object.keys(req.body).length !== 1 || !Object.hasOwn(req.body, 'templates')) {
      throw validationError('Body must contain only templates');
    }
    req.validated = { templates: validateTemplateSet(req.body.templates) };
    return next();
  } catch (error) {
    return next(error);
  }
}

export function validateNotificationId(req, res, next) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.id)) {
    return next(new AppError(400, 'ERR_VALIDATION', 'Notification id must be a UUID'));
  }
  return next();
}
