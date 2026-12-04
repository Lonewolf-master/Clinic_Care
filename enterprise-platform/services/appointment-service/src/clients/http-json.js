import { dependencyUnavailable } from '../http/errors.js';

/**
 * GETs JSON from a sibling service. Returns `{ status, body }` for any HTTP
 * response (including 404s, so callers can map them to spec error codes) and
 * throws 503 DEPENDENCY_UNAVAILABLE only when the service cannot be reached.
 */
export async function getJson({ fetchImpl, baseUrl, path, token, headers = {}, timeoutMs, serviceName }) {
  if (!baseUrl) throw dependencyUnavailable(serviceName);
  let res;
  try {
    res = await fetchImpl(new URL(path, baseUrl), {
      headers: {
        accept: 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw dependencyUnavailable(serviceName);
  }
  if (res.status >= 500) throw dependencyUnavailable(serviceName);
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

/** Sibling services may or may not use the standard envelope; accept both. */
export function unwrap(body) {
  if (body && typeof body === 'object' && 'data' in body && 'status' in body) return body.data;
  return body;
}
