import pino from 'pino';

export function createLogger(config) {
  return pino({
    level: config.logLevel,
    base: { service: 'maternity-service', environment: config.nodeEnv },
    redact: {
      paths: ['req.headers.authorization', 'token', 'patientPhone', 'phoneNumber', 'clinicalNotes', 'riskDescription'],
      censor: '[REDACTED]',
    },
  });
}

export function requestLogger(logger) {
  return (req, _res, next) => {
    logger.info({ requestId: req.id, method: req.method, path: req.path }, 'request received');
    next();
  };
}
