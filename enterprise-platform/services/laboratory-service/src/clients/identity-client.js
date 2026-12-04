/**
 * Display names for the printed report (FR-LAB-05 "validating user name"). Reads identity-svc
 * GET /api/v1/users/{id} with the internal token. Best effort: any failure returns null and the
 * report shows the user id instead — a report must never fail because identity is slow.
 */
export function createIdentityClient({ baseUrl, internalToken, fetchImpl = fetch, timeoutMs = 2000 }) {
  return {
    async displayName(userId) {
      if (!baseUrl || !internalToken || !userId) return null;
      try {
        const res = await fetchImpl(new URL(`/api/v1/users/${userId}`, baseUrl), {
          headers: { 'x-internal-token': internalToken, 'x-service-name': 'laboratory-svc' },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) return null;
        const { data } = await res.json();
        return data?.fullName || data?.username || null;
      } catch {
        return null;
      }
    },
  };
}
