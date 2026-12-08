import "server-only";
import { ApiError } from "@/lib/api/client";
import { withSession } from "./session";

/**
 * Like withSession, for pages of one role (designer, admin). The API checks the role; a 403
 * becomes "forbidden" so the page can explain instead of failing.
 */
export async function withRole<T>(nextPath: string, call: (token: string) => Promise<T>): Promise<T | "forbidden"> {
  try {
    return await withSession(nextPath, call);
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return "forbidden";
    throw error;
  }
}
