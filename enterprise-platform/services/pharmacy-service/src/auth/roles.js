/** Role names as issued by identity-svc (M9) in the JWT `role` claim. */
export const ROLES = Object.freeze({
  DOCTOR: 'DOCTOR',
  NURSE: 'NURSE',
  LABORATORY: 'LABORATORY',
  PHARMACY: 'PHARMACY',
  CASHIER: 'CASHIER',
  ADMIN: 'ADMIN',
});
export const ALL_ROLES = Object.freeze(Object.values(ROLES));

const { PHARMACY, ADMIN, DOCTOR } = ROLES;

/**
 * security-privacy.md role table. Anything not listed is denied. DOCTOR may only read the formulary (to prescribe
 * by name); NURSE, LABORATORY and CASHIER have no Pharmacy API access. Prescriptions arrive by event.
 */
export const PERMISSIONS = Object.freeze({
  VIEW_PRESCRIPTIONS: [PHARMACY, ADMIN], // INT-PHA-01
  DISPENSE: [PHARMACY], // INT-PHA-02 (Admin does not dispense)
  VIEW_INVENTORY: [PHARMACY, ADMIN], // INT-PHA-03, movement history
  RECORD_STOCK_MOVEMENT: [PHARMACY, ADMIN], // receive, adjust, expired, damaged (SM-PHA-02)
  VIEW_FORMULARY: [PHARMACY, ADMIN, DOCTOR], // DOCTOR: read-only, to prescribe by name (approved 2026-12-13)
  MANAGE_FORMULARY: [ADMIN], // FR-PHA-06
  CANCEL_PRESCRIPTION: [PHARMACY, ADMIN], // OD-PHA-004 recommendation
});
