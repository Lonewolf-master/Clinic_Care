import { AppError } from '../utils/errors.js';

export function notFoundHandler(req, res, next) {
  next(new AppError(404, 'ERR_NOT_FOUND', 'Route not found'));
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const databaseUnavailableCodes = [
    '42P01', '3D000', '28P01', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH',
  ];
  const databaseUnavailable = typeof error?.code === 'string'
    && (databaseUnavailableCodes.includes(error.code) || error.code.startsWith('08'));
  const mapped = error instanceof AppError ? error
    : error?.code === '42P01' ? new AppError(503, 'ERR_DEPENDENCY_UNAVAILABLE', 'Reporting schema is unavailable')
      : databaseUnavailable ? new AppError(503, 'ERR_DEPENDENCY_UNAVAILABLE', 'Reporting database is unavailable')
        : null;
  const status = mapped?.status ?? 500;
  const code = mapped?.code ?? 'ERR_INTERNAL';
  const message = mapped?.message ?? 'An unexpected error occurred';

  console.error(JSON.stringify({
    level: 'error',
    service: 'reporting-service',
    correlationId: req.correlationId,
    code,
    status,
    method: req.method,
    path: req.path,
  }));
  return res.status(status).json({
    error: { code, message },
    meta: { correlationId: req.correlationId },
  });
}
