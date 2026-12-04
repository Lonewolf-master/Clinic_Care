/** Role names as issued by the Identity Service (see docs/m2/step0-inventory.md). */
export const ROLES = Object.freeze({
  DOCTOR: 'Doctor',
  NURSE: 'Nurse',
  LAB_TECH: 'Lab Tech',
  PHARMACY_TECH: 'Pharmacy Tech',
  CASHIER: 'Cashier',
  ADMIN: 'Admin',
});

export const ALL_ROLES = Object.freeze(Object.values(ROLES));

const { DOCTOR, NURSE, CASHIER, ADMIN } = ROLES;

/**
 * Role Access Matrix — CC-M2-SPEC-v1.0 §1.4, cell for cell.
 * Anything not listed for a role is denied (Lab Tech and Pharmacy Tech have no M2 access).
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
  // CMP-APT-010 grants Nurse; Admin override is open under OD-M2-18, so not granted.
  CANCEL_QUEUE_ENTRY: [NURSE],
  CONFIGURE_SCHEDULE: [ADMIN],
  VIEW_CALENDAR: [DOCTOR, NURSE, CASHIER, ADMIN], // Doctor: own calendar only
  // INT-APT-09: "All authenticated users (read)"
  READ_SCHEDULE_CONFIG: ALL_ROLES,
});

export function isAllowed(action, role) {
  const allowed = PERMISSIONS[action];
  if (!allowed) throw new Error(`Unknown permission action: ${action}`);
  return allowed.includes(role);
}
