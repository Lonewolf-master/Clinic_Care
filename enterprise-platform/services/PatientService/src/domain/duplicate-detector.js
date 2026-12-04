// WHAT: Finds possible duplicate patients by normalized name, birth date, or phone.
// COVERS: SRS-BRL-01, BR-PAT-03
// USES: normalize.js
import { normalizeNameText } from './normalize.js';

export function detectDuplicates(input, patients) {
  const nameKey = normalizeNameText(input.firstName, input.lastName);
  return patients.filter((patient) => {
    const reasons = [];
    if (normalizeNameText(patient.firstName, patient.lastName) === nameKey && patient.dateOfBirth === input.dateOfBirth) reasons.push('NAME_DOB');
    if (patient.phoneNumber === input.phoneNumber) reasons.push('PHONE');
    return reasons.length > 0;
  }).map((patient) => {
    const matchReasons = [];
    if (normalizeNameText(patient.firstName, patient.lastName) === nameKey && patient.dateOfBirth === input.dateOfBirth) matchReasons.push('NAME_DOB');
    if (patient.phoneNumber === input.phoneNumber) matchReasons.push('PHONE');
    return { ...patient, matchReasons };
  });
}
