import { authorize } from '../auth/authenticate.js';
import { sendSuccess } from '../http/envelope.js';
import { asyncHandler } from '../http/errors.js';
import { getScheduleConfig, updateScheduleConfig, validateScheduleConfig } from '../schedule/schedule-config.js';

/** FR-APT-07 — INT-APT-09 / INT-APT-10 [PROPOSED]. */
export function scheduleConfigRoutes(router, { pool }) {
  router.get(
    '/schedule-config',
    authorize('READ_SCHEDULE_CONFIG'),
    asyncHandler(async (req, res) => sendSuccess(req, res, await getScheduleConfig(pool))),
  );

  router.put(
    '/schedule-config',
    authorize('CONFIGURE_SCHEDULE'),
    asyncHandler(async (req, res) => {
      const config = validateScheduleConfig(req.body);
      return sendSuccess(req, res, await updateScheduleConfig(pool, config, req.user.userId));
    }),
  );
}
