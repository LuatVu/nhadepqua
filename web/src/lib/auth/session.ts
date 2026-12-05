import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { ACCESS_COOKIE } from "./cookies";

/**
 * Access token of the current request, for server components of signed-in pages.
 * proxy.ts refreshes it before the page renders; without one the user signs in again.
 */
export async function requireAccessToken(nextPath: string): Promise<string> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) redirect(loginPath(nextPath));
  return token;
}

export function loginPath(nextPath: string): string {
  return `/dang-nhap?next=${encodeURIComponent(nextPath)}`;
}

/** Runs an API call for a signed-in page; a 401 sends the user to the sign-in page. */
export async function withSession<T>(nextPath: string, call: (token: string) => Promise<T>): Promise<T> {
  const token = await requireAccessToken(nextPath);
  try {
    return await call(token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect(loginPath(nextPath));
    throw error;
  }
}
