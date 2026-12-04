/**
 * An error that maps directly to an HTTP response. `code` is the spec's error
 * code (CC-M2-SPEC-v1.0 §4) and must be kept verbatim, e.g. SLOT_UNAVAILABLE.
 */
export class AppError extends Error {
  constructor(httpStatus, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (code, message, details) => new AppError(400, code, message, details);
export const notFound = (code, message) => new AppError(404, code, message);
export const forbidden = (message = 'You do not have permission to perform this action') =>
  new AppError(403, 'FORBIDDEN', message);
export const unauthorized = (message = 'A valid bearer token is required') =>
  new AppError(401, 'UNAUTHORIZED', message);
export const validationError = (details) =>
  new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', details);
export const dependencyUnavailable = (service) =>
  new AppError(503, 'DEPENDENCY_UNAVAILABLE', `${service} is not reachable`);

/** Wraps an async route handler so rejected promises reach the error middleware. */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
