export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

export function validationError(message = 'Request validation failed') {
  return new AppError(400, 'ERR_VALIDATION', message);
}
