/** Roles issued by identity-svc (M9). */
export const ROLES = Object.freeze({
  DOCTOR: 'DOCTOR', NURSE: 'NURSE', LABORATORY: 'LABORATORY', PHARMACY: 'PHARMACY', CASHIER: 'CASHIER', ADMIN: 'ADMIN',
});
export const ALL_ROLES = Object.values(ROLES);
const { DOCTOR, LABORATORY, ADMIN } = ROLES;

/**
 * security-privacy.md §3. NURSE, PHARMACY and CASHIER have no Laboratory access. What each role may
 * SEE of a request (DOCTOR: AVAILABLE only; ADMIN: no PHI) is enforced in the service layer.
 */
export const PERMISSIONS = Object.freeze({
  VIEW_LAB_REQUESTS: [LABORATORY, ADMIN, DOCTOR], // INT-LAB-01, filtered by role (SRS-BRL-04)
  UPDATE_LAB_STATUS: [LABORATORY, ADMIN], // INT-LAB-02; ADMIN may only cancel (T7–T9)
  ENTER_RESULT: [LABORATORY], // INT-LAB-03
  VALIDATE_RESULT: [LABORATORY], // INT-LAB-04, SRS-BRL-04 gate
  PRINT_REPORT: [LABORATORY], // FR-LAB-05
  VIEW_CATALOGUE: [LABORATORY, ADMIN, DOCTOR], // FR-LAB-06
  MANAGE_CATALOGUE: [ADMIN], // FR-LAB-06
});
