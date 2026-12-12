/**
 * Role names exactly as the Identity Service (M9, identity-svc) issues them in the JWT `role`
 * claim and in GET /api/v1/users/{id}: DOCTOR, NURSE, LABORATORY, PHARMACY, CASHIER, ADMIN.
 * (Earlier drafts used Doctor / Nurse / Lab Tech / Pharmacy Tech / Cashier / Admin.)
 */
export const ROLES = Object.freeze({
  DOCTOR: 'DOCTOR',
  NURSE: 'NURSE',
  LABORATORY: 'LABORATORY',
  PHARMACY: 'PHARMACY',
  CASHIER: 'CASHIER',
  ADMIN: 'ADMIN',
});

export const ALL_ROLES = Object.freeze(Object.values(ROLES));

const { DOCTOR, NURSE, CASHIER, ADMIN } = ROLES;

/**
 * Role Access Matrix — CC-M2-SPEC-v1.0 §1.4 with the user-approved OD-M2-18 and calendar privacy decisions.
 * Anything not listed for a role is denied (LABORATORY and PHARMACY have no M2 access).
 */
export const PERMISSIONS = Object.freeze({
  BOOK_APPOINTMENT: [NURSE, ADMIN],
  MODIFY_APPOINTMENT: [NURSE, ADMIN], // reschedule (CMP-APT-003)
  VIEW_APPOINTMENT_HISTORY: [DOCTOR, NURSE, ADMIN], // Doctor: own appointments only (api.md §3)
  CANCEL_APPOINTMENT: [NURSE, ADMIN],
  CHECK_IN: [NURSE, ADMIN],
  VIEW_QUEUE: [DOCTOR, NURSE, ADMIN], // Doctor: own queue only (BR-APT-10)
  CALL_NEXT: [DOCTOR],
  MARK_NO_SHOW: [NURSE, ADMIN],
  ADD_WALK_IN: [NURSE, ADMIN],
  // OD-M2-18: Nurse may cancel WAITING entries; Admin has no queue-cancellation override.
  CANCEL_QUEUE_ENTRY: [NURSE],
  CONFIGURE_SCHEDULE: [ADMIN],
  VIEW_CALENDAR: [DOCTOR, NURSE, CASHIER], // Doctor: own calendar only; Admin access remains excluded by Identity policy.
  // INT-APT-09: "All authenticated users (read)"
  READ_SCHEDULE_CONFIG: ALL_ROLES,
});

export function isAllowed(action, role) {
  const allowed = PERMISSIONS[action];
  if (!allowed) throw new Error(`Unknown permission action: ${action}`);
  return allowed.includes(role);
}
