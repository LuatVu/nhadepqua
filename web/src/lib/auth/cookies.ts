/**
 * Session cookies (security.md): tokens only in httpOnly cookies; the browser script
 * never sees them. `ndq_user` is a non-secret hint (display name) so client components
 * can show the signed-in state without a request.
 */
export const ACCESS_COOKIE = "ndq_at";
export const REFRESH_COOKIE = "ndq_rt";
export const USER_HINT_COOKIE = "ndq_user";

/** Refresh tokens live 30 days (backend JWT_REFRESH_TTL); the cookie a little less. */
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60 - 60;

export interface CookieWriter {
  set(name: string, value: string, options: Record<string, unknown>): unknown;
  delete(name: string): unknown;
}

export interface Tokens {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
}

const secure = () => process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "true";

export function writeSession(cookies: CookieWriter, tokens: Tokens, displayName?: string): void {
  const base = { httpOnly: true, secure: secure(), sameSite: "lax", path: "/" };
  // Expire the access cookie a little before the token, so it is refreshed in time.
  cookies.set(ACCESS_COOKIE, tokens.accessToken, { ...base, maxAge: Math.max(tokens.expiresIn - 30, 30) });
  cookies.set(REFRESH_COOKIE, tokens.refreshToken, { ...base, maxAge: REFRESH_MAX_AGE });
  if (displayName !== undefined) {
    cookies.set(USER_HINT_COOKIE, displayName, {
      httpOnly: false,
      secure: secure(),
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_MAX_AGE,
    });
  }
}

export function clearSession(cookies: CookieWriter): void {
  cookies.delete(ACCESS_COOKIE);
  cookies.delete(REFRESH_COOKIE);
  cookies.delete(USER_HINT_COOKIE);
}
