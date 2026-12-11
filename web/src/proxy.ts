import { NextResponse, type NextRequest } from "next/server";
import { api, apiOrigin } from "@/lib/api/client";
import { clientIp } from "@/lib/auth/client-ip";
import { ACCESS_COOKIE, REFRESH_COOKIE, clearSession, writeSession } from "@/lib/auth/cookies";
import { refreshSession } from "@/lib/auth/refresh";
import { isSiteEntry, isStaff } from "@/lib/auth/staff";
import { isSignedInSegment, isStaticSegment } from "@/lib/routes";
import { sharedResolveCache, type Resolution } from "@/lib/seo/resolve-cache";

/*
 * Decides the HTTP status of public root paths before rendering (seo.md "Thứ tự xử lý").
 * With Cache Components the page streams with status 200 before its data is known, so
 * 301 / 404 / 410 must be chosen here from the backend resolver.
 */
const cache = sharedResolveCache();

/** This server itself, without going back out through Cloudflare/Caddy. */
const selfOrigin = () => `http://127.0.0.1:${process.env.PORT ?? "3000"}`;

const STATUS_PAGES = {
  404: { path: "/khong-tim-thay", title: "Không tìm thấy trang" },
  410: { path: "/da-go", title: "Nội dung này không còn" },
} as const;
const statusHtml = new Map<number, { html: string; expires: number }>();

/**
 * 404 / 410 answers. Neither a rewrite nor notFound() gives a prerendered page with full
 * HTML and the right status in production, so the static page is fetched from this
 * server (cached 10 minutes) and sent with the status.
 */
async function statusPage(status: 404 | 410): Promise<Response> {
  const page = STATUS_PAGES[status];
  let cached = statusHtml.get(status);
  if (!cached || cached.expires < Date.now()) {
    try {
      const response = await fetch(`${selfOrigin()}${page.path}`, { signal: AbortSignal.timeout(3000) });
      if (!response.ok) throw new Error(`${page.path} ${response.status}`);
      cached = { html: await response.text(), expires: Date.now() + 10 * 60_000 };
      statusHtml.set(status, cached);
    } catch (error) {
      console.error("proxy could not load", page.path, error);
      cached = {
        html: `<!doctype html><html lang="vi"><title>${page.title}</title><h1>${page.title}</h1><a href="/">Về trang chủ</a></html>`,
        expires: 0,
      };
    }
  }
  return new Response(cached.html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" },
  });
}

async function load(path: string): Promise<Resolution> {
  const url = new URL("/api/v1/seo/resolve", apiOrigin());
  url.searchParams.set("path", path);
  const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error(`resolve ${response.status}`);
  return ((await response.json()) as { data: Resolution }).data;
}

/**
 * Signed-in pages: renew an expired access token with the refresh cookie before the page
 * renders (a page cannot set cookies once it streams), else go to the sign-in page.
 */
async function signedIn(request: NextRequest): Promise<NextResponse> {
  if (request.cookies.has(ACCESS_COOKIE)) return NextResponse.next();
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const tokens = refreshToken ? await refreshSession(refreshToken, clientIp(request.headers)) : null;
  if (!tokens) {
    const login = new URL("/dang-nhap", request.url);
    login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    const response = NextResponse.redirect(login);
    clearSession(response.cookies);
    return response;
  }
  // The page reads the new token from the request; the browser stores it from the response.
  request.cookies.set(ACCESS_COOKIE, tokens.accessToken);
  request.cookies.set(REFRESH_COOKIE, tokens.refreshToken);
  const response = NextResponse.next({ request: { headers: request.headers } });
  writeSession(response.cookies, tokens);
  return response;
}

/**
 * Opening the home page with a staff session lands in /admin. Only for page loads that
 * enter the site, so the logo and "Trang chủ" still show the home page. Anything that
 * fails (API down, expired session) just shows the home page.
 */
async function staffEntry(request: NextRequest): Promise<NextResponse> {
  let accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  let tokens: Awaited<ReturnType<typeof refreshSession>> = null;
  if (!accessToken) {
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
    if (!refreshToken) return NextResponse.next();
    tokens = await refreshSession(refreshToken, clientIp(request.headers));
    // A refused refresh token is spent: drop the cookies, as signed-in pages do.
    if (!tokens) {
      const response = NextResponse.next();
      clearSession(response.cookies);
      return response;
    }
    accessToken = tokens.accessToken;
  }
  const me = await api
    .GET("/api/v1/me", { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(3000) })
    .catch(() => null);
  const response = me?.data && isStaff(me.data.data.roles) ? NextResponse.redirect(new URL("/admin", request.url)) : NextResponse.next();
  // The refresh token was rotated: the browser must keep the new pair.
  if (tokens) writeSession(response.cookies, tokens);
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const first = pathname.split("/")[1] ?? "";
  if (isSignedInSegment(first)) return signedIn(request);
  if (pathname === "/") {
    const hasSession = request.cookies.has(ACCESS_COOKIE) || request.cookies.has(REFRESH_COOKIE);
    return hasSession && isSiteEntry(request.headers) ? staffEntry(request) : NextResponse.next();
  }
  if (isStaticSegment(first)) return NextResponse.next();

  let result: Resolution;
  try {
    result = await cache.get(pathname, load);
  } catch (error) {
    // Backend unreachable: let the page render (it shows its own error) rather than 404 good URLs.
    console.error("proxy resolve failed", pathname, error);
    return NextResponse.next();
  }

  switch (result.kind) {
    case "listing":
    case "post":
    case "design-listing":
    case "design":
    case "designer":
    case "designer-listing":
    case "landing-listing":
    case "landing":
      return NextResponse.next();
    case "redirect":
      return NextResponse.redirect(new URL(`${result.location}${search}`, request.url), result.statusCode);
    case "gone":
      return statusPage(410);
    default:
      return statusPage(404);
  }
}

export const config = {
  // Pages only: skip Next internals, the API and files with an extension (images, icons).
  matcher: ["/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)"],
};
