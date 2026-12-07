/**
 * Maternity action codes and the roles that may hold them. Must match identity-service's catalogue
 * (services/identity-service/src/permissions/catalog.js, portal `maternity`). identity's default profiles grant them
 * to Doctor and Nurse only: an account with only the default Admin or Reception profile is refused here. An Admin
 * account explicitly given a Doctor or Nurse profile holds that profile's codes, and ADMIN may then use
 * VIEW_PREGNANCY by role. Tokens without a `permissions` claim (local HS256 mode) are checked by role alone.
 */
export const PERMISSIONS = Object.freeze({
  VIEW_PREGNANCY: ['DOCTOR', 'NURSE', 'ADMIN'],
  ENROL_PREGNANCY: ['DOCTOR', 'NURSE'],
  RECORD_ANC_VISIT: ['DOCTOR', 'NURSE'],
  RECORD_LABOUR: ['DOCTOR', 'NURSE'],
});
