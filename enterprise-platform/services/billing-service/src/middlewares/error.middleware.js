import { AppError } from '../domain/errors.js';

export function errorMiddleware(err, req, res, _next) {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: { code: 'ERR_VALIDATION', message: 'Request body must contain valid JSON.' },
      correlationId: req.correlationId,
    });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      error: { code: 'ERR_PAYLOAD_TOO_LARGE', message: 'Request body exceeds the allowed size.' },
      correlationId: req.correlationId,
    });
  }

  if (err instanceof AppError) {
    const error = {
      code: err.code,
      message: err.message,
    };
    if (err.details) error.details = err.details;
    return res.status(err.status).json({ error, correlationId: req.correlationId });
  }

  if (err?.code === '23505') {
    return res.status(409).json({
      error: { code: 'ERR_CONFLICT', message: 'The request conflicts with an existing billing record.' },
      correlationId: req.correlationId,
    });
  }

  const dependencyFailure = ['ECONNREFUSED', 'ETIMEDOUT', '08000', '08003', '08006'].includes(err?.code);
  const status = dependencyFailure ? 503 : 500;
  const code = dependencyFailure ? 'ERR_DEPENDENCY_UNAVAILABLE' : 'ERR_INTERNAL';
  console.error(JSON.stringify({
    level: 'error',
    service: 'billing-service',
    correlationId: req.correlationId,
    route: req.route?.path || req.path,
    errorCode: typeof err?.code === 'string' ? err.code : 'UNCLASSIFIED',
  }));
  return res.status(status).json({
    error: {
      code,
      message: dependencyFailure ? 'A required service dependency is unavailable.' : 'An unexpected error occurred.',
    },
    correlationId: req.correlationId,
  });
}
