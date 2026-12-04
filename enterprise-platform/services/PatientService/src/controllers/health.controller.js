// WHAT: Returns minimal service liveness information.
// COVERS: public health endpoint
// USES: Express response envelope
export function healthController(req, res) {
  res.success({ service: 'PatientService', status: 'ok' });
}
