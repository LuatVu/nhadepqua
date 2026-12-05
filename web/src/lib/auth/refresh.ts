import { api, type Schemas } from "@/lib/api/client";

/**
 * Exchanges a refresh token for a new pair (single use). Concurrent requests of one
 * browser may hold the same token: the second would look like a reuse and end the
 * session, so a refresh in flight is shared for a few seconds.
 */
const inflight = new Map<string, { promise: Promise<Schemas["TokenPairDto"] | null>; until: number }>();

export function refreshSession(refreshToken: string, clientIp?: string): Promise<Schemas["TokenPairDto"] | null> {
  const now = Date.now();
  for (const [key, entry] of inflight) if (entry.until < now) inflight.delete(key);
  const existing = inflight.get(refreshToken);
  if (existing) return existing.promise;
  const promise = api
    .POST("/api/v1/auth/refresh", {
      body: { refreshToken },
      headers: clientIp ? { "x-forwarded-for": clientIp } : undefined,
    })
    .then((result) => result.data?.data ?? null)
    .catch(() => null);
  inflight.set(refreshToken, { promise, until: now + 10_000 });
  return promise;
}
