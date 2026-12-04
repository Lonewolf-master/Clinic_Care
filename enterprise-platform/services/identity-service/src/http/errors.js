/**
 * An error that maps to an HTTP response with an SRS-ERR-01 code. `messageKey` is looked up in
 * i18n.js for the caller's language. `fields` (422 only): [{ field, messageKey }].
 */
export class AppError extends Error {
  constructor(httpStatus, code, messageKey, fields) {
    super(messageKey);
    this.name = 'AppError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.messageKey = messageKey;
    this.fields = fields;
  }
}

export const authRequired = () => new AppError(401, 'ERR_AUTH_REQUIRED', 'AUTH_REQUIRED');
export const tokenInvalid = () => new AppError(401, 'ERR_TOKEN_INVALID', 'TOKEN_INVALID');
export const invalidCredentials = () => new AppError(401, 'ERR_TOKEN_INVALID', 'INVALID_CREDENTIALS');
export const forbidden = (key = 'FORBIDDEN') => new AppError(403, 'ERR_FORBIDDEN', key);
export const notFound = () => new AppError(404, 'ERR_NOT_FOUND', 'NOT_FOUND');
export const duplicate = (key) => new AppError(409, 'ERR_DUPLICATE', key);
export const validationError = (fields) => new AppError(422, 'ERR_VALIDATION', 'VALIDATION', fields);

/** Collects field errors; `throwIfAny()` raises one 422 with all of them. */
export class FieldErrors {
  constructor() {
    this.list = [];
  }

  add(field, messageKey) {
    this.list.push({ field, messageKey });
  }

  throwIfAny() {
    if (this.list.length) throw validationError(this.list);
  }
}

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
