export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) => new AppError(400, 'ERR_VALIDATION', message, details);
export const unprocessable = (message, details) => new AppError(422, 'ERR_VALIDATION', message, details);
export const unauthorized = () => new AppError(401, 'ERR_UNAUTHENTICATED', 'Authentication is required.');
export const forbidden = () => new AppError(403, 'ERR_FORBIDDEN', 'You are not authorised to perform this action.');
export const notFound = () => new AppError(404, 'ERR_NOT_FOUND', 'The requested billing record was not found.');
export const conflict = (message, details) => new AppError(409, 'ERR_CONFLICT', message, details);
export const unavailable = () => new AppError(503, 'ERR_DEPENDENCY_UNAVAILABLE', 'A required service dependency is unavailable.');
