import { AppError } from '../domain/errors.js';

export function createIdentityTokenValidator({ identityServiceUrl, internalServiceToken, fetchImpl = fetch }) {
  const endpoint = `${identityServiceUrl.replace(/\/+$/, '')}/api/v1/internal/auth/validate`;
  return async (token) => {
    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-internal-token': internalServiceToken,
          'x-service-name': 'patient-service'
        },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(3000)
      });
    } catch {
      throw new AppError('ERR_SERVICE_UNAVAILABLE', 'Identity account status could not be verified.');
    }

    if (!response.ok) throw new AppError('ERR_SERVICE_UNAVAILABLE', 'Identity account status could not be verified.');

    let result;
    try {
      result = await response.json();
    } catch {
      throw new AppError('ERR_SERVICE_UNAVAILABLE', 'Identity account status could not be verified.');
    }
    if (typeof result?.data?.active !== 'boolean') {
      throw new AppError('ERR_SERVICE_UNAVAILABLE', 'Identity account status could not be verified.');
    }
    return result.data.active;
  };
}
