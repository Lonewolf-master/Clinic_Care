/**
 * An error mapped to an HTTP response with an SRS-ERR-01 code. `messageKey` is translated (i18n.js)
 * with `params`. `fields` (422 ERR_VALIDATION only): [{ field, messageKey }]. `details`: structured,
 * PHI-free context (e.g. SRS-BRL-05 rule id, drugId, currentStock).
 */
export class AppError extends Error {
  constructor(httpStatus, code, messageKey, { fields, details, params } = {}) {
    super(messageKey);
    this.name = 'AppError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.messageKey = messageKey;
    this.fields = fields;
    this.details = details;
    this.params = params;
  }
}

export const authRequired = () => new AppError(401, 'ERR_AUTH_REQUIRED', 'AUTH_REQUIRED');
export const tokenInvalid = () => new AppError(401, 'ERR_TOKEN_INVALID', 'TOKEN_INVALID');
export const forbidden = () => new AppError(403, 'ERR_FORBIDDEN', 'FORBIDDEN');
export const notFound = (key = 'NOT_FOUND') => new AppError(404, 'ERR_NOT_FOUND', key);
export const duplicate = (key) => new AppError(409, 'ERR_DUPLICATE', key);
export const validationError = (fields) => new AppError(422, 'ERR_VALIDATION', 'VALIDATION', { fields });
export const businessRule = (messageKey, { details, params } = {}) =>
  new AppError(422, 'ERR_BUSINESS_RULE', messageKey, { details, params });

/** Collects field errors; `throwIfAny()` raises one 422 with all of them. */
export class FieldErrors {
  constructor() {
    this.list = [];
  }

  add(field, messageKey) {
    this.list.push({ field, messageKey });
  }

  get any() {
    return this.list.length > 0;
  }

  throwIfAny() {
    if (this.list.length) throw validationError(this.list);
  }
}

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
