import { revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { apiOrigin } from "@/lib/api/client";
import { clientIp } from "@/lib/auth/client-ip";
import { ACCESS_COOKIE, REFRESH_COOKIE, clearSession, writeSession } from "@/lib/auth/cookies";
import { refreshSession } from "@/lib/auth/refresh";
import { isSameOrigin } from "@/lib/auth/same-origin";
import { sharedResolveCache } from "@/lib/seo/resolve-cache";

/*
 * Signed-in calls from client components (T29): the browser calls /api/bff/<path>, this
 * route adds the access token from the httpOnly cookie and forwards to /api/v1/<path>.
 * An expired token is refreshed once. Only the user's own resources are reachable.
 * A generic pass-through, so it forwards with fetch rather than the typed client.
 */
const ALLOWED =
  /^((me|uploads|admin|furniture-products)(\/[A-Za-z0-9_-]+)*|reports|designs\/\d+\/downloads)$/;

/** Writes that change what public design pages show (designs, designer pages, products). */
const DESIGN_WRITES = /^(me\/designs|me\/designer-profile|admin\/designs|admin\/reports|admin\/furniture-products)(\/|$)/;

function error(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

async function forward(request: NextRequest, { params }: RouteContext<"/api/bff/[...path]">) {
  if (request.method !== "GET" && !isSameOrigin(request.headers)) {
    return error(403, "FORBIDDEN", "Yêu cầu không hợp lệ.");
  }
  const path = (await params).path.join("/");
  if (!ALLOWED.test(path)) return error(404, "NOT_FOUND", "Không tìm thấy.");

  const jar = await cookies();
  let accessToken = jar.get(ACCESS_COOKIE)?.value;
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;
  if (!accessToken && !refreshToken) return error(401, "UNAUTHORIZED", "Vui lòng đăng nhập.");

  const ip = clientIp(request.headers);
  // Lets the API charge a paid action once however often it is sent (payments.md).
  const idempotencyKey = request.headers.get("idempotency-key");
  const body = ["GET", "HEAD"].includes(request.method) ? undefined : await request.text();
  const url = `${apiOrigin()}/api/v1/${path}${request.nextUrl.search}`;
  const send = (token: string | undefined) =>
    fetch(url, {
      method: request.method,
      headers: {
        ...(body ? { "Content-Type": request.headers.get("content-type") ?? "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(ip ? { "x-forwarded-for": ip } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body,
      cache: "no-store",
    });

  let response = accessToken ? await send(accessToken) : null;
  if ((!response || response.status === 401) && refreshToken) {
    const tokens = await refreshSession(refreshToken, ip);
    if (!tokens) {
      clearSession(jar);
      return error(401, "UNAUTHORIZED", "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
    }
    writeSession(jar, tokens);
    accessToken = tokens.accessToken;
    response = await send(accessToken);
  }
  if (!response) return error(401, "UNAUTHORIZED", "Vui lòng đăng nhập.");

  // Account deleted: the cookies are useless now.
  if (response.ok && request.method === "DELETE" && path === "me") clearSession(jar);
  // A post was published, edited, hidden or deleted (or the account with all its posts):
  // public pages must not keep showing the old state.
  if (response.ok && request.method !== "GET" && (path.startsWith("me/posts") || path === "me")) {
    revalidateTag("posts", { expire: 0 });
    revalidateTag("seo-resolve", { expire: 0 });
    sharedResolveCache().clear();
  }
  if (response.ok && request.method !== "GET" && DESIGN_WRITES.test(path)) {
    revalidateTag("designs", { expire: 0 });
    revalidateTag("seo-resolve", { expire: 0 });
    sharedResolveCache().clear();
  }
  return new NextResponse(response.status === 204 ? null : response.body, {
    status: response.status,
    headers: { "Content-Type": response.headers.get("content-type") ?? "application/json", "Cache-Control": "no-store" },
  });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
