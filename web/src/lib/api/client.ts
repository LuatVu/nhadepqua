import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

export type Schemas = components["schemas"];

/** Backend base URL for server-side calls (docs/architecture.md, T29). Paths already include /api/v1. */
export function apiOrigin(): string {
  const url = process.env.API_INTERNAL_URL ?? "http://localhost:4000/api/v1";
  return url.replace(/\/api\/v1\/?$/, "");
}

export const api = createClient<paths>({ baseUrl: apiOrigin() });

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Throws ApiError on a non-2xx response; returns the parsed body otherwise. */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.data !== undefined) return result.data;
  const error = (result.error as { error?: { code?: string; message?: string } } | undefined)?.error;
  throw new ApiError(
    result.response.status,
    error?.code ?? "UNKNOWN",
    error?.message ?? `API ${result.response.status}`,
  );
}
