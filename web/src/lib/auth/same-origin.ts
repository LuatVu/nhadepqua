/**
 * CSRF guard for cookie-authenticated writes: the request must come from our own pages.
 * SameSite=Lax already keeps cookies off cross-site POSTs; this is the second lock.
 */
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (!origin) return headers.get("sec-fetch-site") === "same-origin";
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
