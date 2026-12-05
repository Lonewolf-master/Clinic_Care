/** Roles issued by identity-svc (M9). */
export const ROLES = Object.freeze({
  DOCTOR: 'DOCTOR', NURSE: 'NURSE', LABORATORY: 'LABORATORY', PHARMACY: 'PHARMACY', CASHIER: 'CASHIER', ADMIN: 'ADMIN',
});
export const ALL_ROLES = Object.values(ROLES);
const { DOCTOR, NURSE, ADMIN } = ROLES;

/** RBAC matrix, security-privacy.md. LABORATORY, PHARMACY and CASHIER have no access to encounters. */
export const PERMISSIONS = Object.freeze({
  CREATE_ENCOUNTER: [DOCTOR], // FR-CLN-01
  VIEW_ENCOUNTER: [DOCTOR, NURSE, ADMIN], // "Read encounter"
  WRITE_SOAP: [DOCTOR], // FR-CLN-02
  RECORD_VITALS: [DOCTOR, NURSE], // FR-CLN-04
  MANAGE_DIAGNOSES: [DOCTOR], // FR-CLN-03
  SEARCH_ICD10: [DOCTOR, NURSE], // FR-CLN-03 (nurses read diagnoses; search is harmless)
  CREATE_PRESCRIPTION: [DOCTOR], // FR-CLN-05
  CREATE_LAB_REQUEST: [DOCTOR], // FR-CLN-06
  CREATE_REFERRAL: [DOCTOR], // FR-CLN-07
  FINALISE_ENCOUNTER: [DOCTOR], // FR-CLN-09
  UNLOCK_ENCOUNTER: [ADMIN], // FR-CLN-09, SRS-BRL-03
});
