// WHAT: Builds safe synthetic registration and patient records for tests.
// COVERS: deterministic in-memory service and API test setup
// USES: stable fixture values only
export function makeValidRegistration(overrides = {}) {
  return {
    firstName: 'Test', lastName: 'Patient', dateOfBirth: '1990-01-01', sex: 'OTHER',
    phoneNumber: '671234567', nextOfKinName: 'Test Kin', nextOfKinPhone: '221234567',
    villageNeighbourhood: 'Test Quarter', ...overrides
  };
}
export function makeStoredPatient(overrides = {}) {
  return {
    ...makeValidRegistration(), patientId: '00000000-0000-4000-8000-000000000001',
    clinicId: 'CC-2026-000001-7', status: 'ACTIVE', registrationChannel: 'CLINIC_DESK',
    registeredBy: '00000000-0000-4000-8000-000000000002', registeredAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z', photoUrl: null, deactivationReason: null, ...overrides
  };
}
