import { bookAppointment } from '../appointments/booking.js';
import { listAppointments, parseCalendarQuery } from '../appointments/calendar.js';
import { cancelAppointment, markNoShow } from '../appointments/lifecycle.js';
import { getAppointmentHistory, rescheduleAppointment } from '../appointments/reschedule.js';
import { authorize } from '../auth/authenticate.js';
import { sendSuccess } from '../http/envelope.js';
import { asyncHandler } from '../http/errors.js';

/** FR-APT-01, 02, 04, 05 — INT-APT-01, 02, 05, 06. */
export function appointmentRoutes(router, deps) {
  router.post(
    '/appointments',
    authorize('BOOK_APPOINTMENT'),
    asyncHandler(async (req, res) => {
      const a = await bookAppointment(deps, req.body, req.user, req.token);
      return sendSuccess(req, res, { appointmentId: a.appointmentId, status: a.status, createdAt: a.createdAt }, 201);
    }),
  );

  router.get(
    '/appointments',
    authorize('VIEW_CALENDAR'),
    asyncHandler(async (req, res) => {
      const filter = parseCalendarQuery(req.query, req.user);
      return sendSuccess(req, res, await listAppointments(deps, filter, req.user, req.token));
    }),
  );

  router.put(
    '/appointments/:id/cancel',
    authorize('CANCEL_APPOINTMENT'),
    asyncHandler(async (req, res) =>
      sendSuccess(req, res, await cancelAppointment(deps, req.params.id, req.body, req.user, req.token))),
  );

  router.put(
    '/appointments/:id/reschedule',
    authorize('MODIFY_APPOINTMENT'),
    asyncHandler(async (req, res) =>
      sendSuccess(req, res, await rescheduleAppointment(deps, req.params.id, req.body, req.user, req.token))),
  );

  router.get(
    '/appointments/:id/history',
    authorize('VIEW_APPOINTMENT_HISTORY'),
    asyncHandler(async (req, res) => sendSuccess(req, res, await getAppointmentHistory(deps, req.params.id, req.user))),
  );

  router.put(
    '/appointments/:id/no-show',
    authorize('MARK_NO_SHOW'),
    asyncHandler(async (req, res) => sendSuccess(req, res, await markNoShow(deps, req.params.id, req.user))),
  );
}
