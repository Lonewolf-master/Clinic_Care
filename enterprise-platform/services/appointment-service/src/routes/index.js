import { appointmentRoutes } from './appointments.js';
import { queueRoutes } from './queue.js';
import { scheduleConfigRoutes } from './schedule-config.js';

/** Route modules mounted under API_PREFIX, each `(router, deps) => void`. */
export const routes = [scheduleConfigRoutes, appointmentRoutes, queueRoutes];
