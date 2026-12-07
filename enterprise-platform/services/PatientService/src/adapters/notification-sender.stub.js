// WHAT: Provides a development-only OTP delivery stub.
// COVERS: notification sender production boundary
// USES: privacy-safe logger
export function createNotificationSender({ nodeEnv, logger }) {
  return {
    isConfigured: nodeEnv === 'development',
    async send(phone, purpose, code) {
      if (nodeEnv === 'development') console.info(`[DEV ONLY] ${purpose} code for ***${String(phone).slice(-3)}: ${code}`);
      else logger.info('notification sender not configured');
    }
  };
}
