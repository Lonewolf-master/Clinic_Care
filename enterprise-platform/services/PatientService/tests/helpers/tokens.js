// WHAT: Supplies staff and patient realm JWTs for HTTP tests.
// COVERS: realm separation tests
// USES: app token service
export const staffToken = (tokens, role = 'NURSE', sub = '00000000-0000-4000-8000-000000000002') => tokens.signStaff({ sub, role });
export const patientToken = (tokens, id) => tokens.signPatient(id);
