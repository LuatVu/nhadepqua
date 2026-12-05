import createClient from "openapi-fetch";
import type { paths } from "./schema";

/**
 * Typed API client for client components. Requests go to this site's /api/bff/*, which
 * adds the session from the httpOnly cookie (T29); paths stay the API's /api/v1/*.
 */
export const bff = createClient<paths>({
  baseUrl: typeof window === "undefined" ? "http://localhost" : window.location.origin,
  // Rebuilt from parts: copying a Request that has a stream body throws in browsers.
  fetch: async (request: Request) =>
    fetch(request.url.replace("/api/v1/", "/api/bff/"), {
      method: request.method,
      headers: request.headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : await request.text(),
      credentials: "same-origin",
    }),
});

export interface ApiErrorBody {
  error?: { code?: string; message?: string; details?: { fields?: { field: string; message: string }[] } };
}

/** The API's Vietnamese message, or a generic one. */
export function errorMessage(error: unknown, fallback = "Có lỗi xảy ra, vui lòng thử lại."): string {
  return (error as ApiErrorBody | undefined)?.error?.message ?? fallback;
}

export function errorCode(error: unknown): string | undefined {
  return (error as ApiErrorBody | undefined)?.error?.code;
}
