/**
 * Staff (ADMIN, MODERATOR) work in /admin: it is where they land when they sign in or
 * open the site. Roles come from the API; the admin pages check them again (T54).
 */
export const STAFF_ROLES = ["ADMIN", "MODERATOR"] as const;

export function isStaff(roles: readonly string[]): boolean {
  return roles.some((role) => (STAFF_ROLES as readonly string[]).includes(role));
}

/**
 * Where to go after signing in. A page that sent the user to sign in ("next") wins;
 * otherwise staff go to /admin and everyone else back to the home page.
 */
export function afterSignIn(next: string, roles: readonly string[]): string {
  return next === "/" && isStaff(roles) ? "/admin" : next;
}

/**
 * A page load that opens the site (typed address, bookmark, new tab, link from another
 * site), as opposed to a navigation inside it such as clicking the logo. Client-side
 * navigations (RSC requests, prefetches) never count.
 */
export function isSiteEntry(headers: Headers): boolean {
  if (headers.has("rsc") || headers.has("next-router-prefetch")) return false;
  const site = headers.get("sec-fetch-site");
  if (site) return site !== "same-origin";
  const referer = headers.get("referer");
  if (!referer) return true;
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  try {
    return new URL(referer).host !== host;
  } catch {
    return true;
  }
}
