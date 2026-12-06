/**
 * Maternity action codes and the roles that may hold them. Must match identity-service's catalogue
 * (services/identity-service/src/permissions/catalog.js, portal `maternity`). identity grants them to the DOCTOR and
 * NURSE profiles only: ADMIN and RECEPTION bundles carry none, so their tokens are refused here even though ADMIN may
 * hold VIEW_PREGNANCY by role.
 */
export const PERMISSIONS = Object.freeze({
  VIEW_PREGNANCY: ['DOCTOR', 'NURSE', 'ADMIN'],
  ENROL_PREGNANCY: ['DOCTOR', 'NURSE'],
  RECORD_ANC_VISIT: ['DOCTOR', 'NURSE'],
  RECORD_LABOUR: ['DOCTOR', 'NURSE'],
});
