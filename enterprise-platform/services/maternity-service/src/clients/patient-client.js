export class PatientClientError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export class PatientClient {
  constructor({ baseUrl, fetchImpl = fetch, timeoutMs = 3000 }) {
    Object.assign(this, { baseUrl, fetchImpl, timeoutMs });
  }

  async getPatient(patientId, { token, correlationId } = {}) {
    if (!this.baseUrl) throw new PatientClientError(503, 'Patient Service is not configured');
    let response;
    try {
      response = await this.fetchImpl(new URL(`/api/v1/patients/${encodeURIComponent(patientId)}`, this.baseUrl), {
        headers: {
          authorization: `Bearer ${token}`,
          'x-correlation-id': correlationId,
          accept: 'application/json',
        },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new PatientClientError(503, 'Patient Service is unavailable');
    }
    if (response.status === 404) throw new PatientClientError(404, 'Patient does not exist');
    if (!response.ok) throw new PatientClientError(503, 'Patient Service could not validate the patient');
    let body;
    try {
      body = await response.json();
    } catch {
      throw new PatientClientError(503, 'Patient Service returned an invalid response');
    }
    const patient = body?.data ?? body?.patient ?? body;
    if (!patient || patient.patientId?.toLowerCase() !== patientId.toLowerCase()) {
      throw new PatientClientError(503, 'Patient Service returned an invalid patient reference');
    }
    if (String(patient.sex ?? '').toUpperCase() !== 'FEMALE') {
      throw new PatientClientError(422, 'Patient does not meet the maternity eligibility requirement');
    }
    return patient;
  }
}
