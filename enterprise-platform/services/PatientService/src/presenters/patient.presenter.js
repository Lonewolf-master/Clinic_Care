// WHAT: Filters patient records to the fields each audience may see.
// COVERS: role-based patient projections
// USES: role-policy.js
import { projectionFor } from '../config/role-policy.js';

const fullFields = ['patientId', 'clinicId', 'firstName', 'lastName', 'dateOfBirth', 'sex', 'phoneNumber',
  'alternatePhone', 'address', 'villageNeighbourhood', 'nextOfKinName', 'nextOfKinPhone',
  'emergencyContactName', 'emergencyContactPhone', 'email', 'nationalIdNumber', 'insuranceNumber',
  'bloodGroup', 'preferredLanguage', 'status', 'photoUrl', 'registrationChannel', 'registeredBy',
  'registeredAt', 'updatedAt', 'clinicIdAssignedAt'];
const limitedFields = ['patientId', 'clinicId', 'firstName', 'lastName', 'dateOfBirth', 'status'];
const portalFields = ['clinicId', 'firstName', 'lastName', 'dateOfBirth', 'sex', 'phoneNumber',
  'alternatePhone', 'address', 'villageNeighbourhood', 'nextOfKinName', 'nextOfKinPhone',
  'emergencyContactName', 'emergencyContactPhone', 'email', 'bloodGroup', 'photoUrl',
  'preferredLanguage', 'status', 'registeredAt'];
function pick(patient, keys) {
  return Object.fromEntries([...keys, 'isActive'].filter((key) => key in patient || key === 'isActive')
    .map((key) => [key, key === 'isActive' ? patient.status === 'ACTIVE' : patient[key]]));
}
export function presentPatient(patient, role) {
  const keys = projectionFor(role) === 'full' ? fullFields : limitedFields;
  const result = pick(patient, keys);
  if (role !== 'ADMIN') delete result.deactivationReason;
  else if ('deactivationReason' in patient) result.deactivationReason = patient.deactivationReason;
  return result;
}
export function presentPortalPatient(patient, card = undefined) {
  const result = pick(patient, portalFields);
  delete result.isActive;
  return { ...result, ...(card ? { card } : {}) };
}
export function presentSearchPatient(patient, role) {
  const fields = projectionFor(role) === 'full'
    ? ['clinicId', 'patientId', 'firstName', 'lastName', 'dateOfBirth', 'phoneNumber', 'photoUrl', 'status']
    : ['patientId', 'clinicId', 'firstName', 'lastName', 'dateOfBirth', 'status'];
  return pick(patient, fields);
}
