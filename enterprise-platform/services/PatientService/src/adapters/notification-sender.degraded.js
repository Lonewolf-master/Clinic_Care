// WHAT: Explicitly disables OTP delivery until provider and content decisions are approved (OD-05).
// COVERS: notification sender production boundary
// USES: service-unavailable error and structured logger
import { AppError } from '../domain/errors.js';

export function createDegradedNotificationSender({ logger }) {
  logger.warn?.('Patient portal OTP delivery is disabled until an approved provider is configured (OD-05)');
  return {
    isConfigured: false,
    async send() {
      throw new AppError('ERR_SERVICE_UNAVAILABLE', 'Patient verification and recovery are temporarily unavailable.');
    }
  };
}
