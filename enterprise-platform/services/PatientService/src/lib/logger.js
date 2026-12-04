// WHAT: Creates a structured logger with patient-data redaction.
// COVERS: R8 privacy-safe logging
// USES: pino
import pino from 'pino';

export function createLogger(options = {}) {
  return pino({
    level: options.level ?? process.env.LOG_LEVEL ?? 'info',
    ...options,
    redact: {
      paths: ['authorization', 'password', 'token', 'code', 'firstName', 'lastName', 'phoneNumber',
        'dateOfBirth', 'address', 'email', 'req.headers.authorization', 'req.body', 'req.url'],
      censor: '[REDACTED]',
      ...options.redact
    }
  }, options.destination);
}
export const logger = createLogger();
