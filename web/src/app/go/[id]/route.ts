import { NextResponse, type NextRequest } from "next/server";
import { api } from "@/lib/api/client";
import { clientIp } from "@/lib/auth/client-ip";

/*
 * Furniture buy links (UC-AFF-04, BR-A1): the page links to /go/{linkId}; the API records
 * the click and answers with the affiliate URL, which this route redirects to (302, never
 * cached, so every click is counted). The browser's IP and user agent are forwarded so the
 * API can count one click per visitor session.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/go/[id]">) {
  const { id } = await params;
  const home = new URL("/", request.url);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(home, 302);

  const ip = clientIp(request.headers);
  const userAgent = request.headers.get("user-agent");
  const result = await api
    .GET("/api/v1/affiliate/links/{id}/target", {
      params: { path: { id } },
      headers: { ...(ip ? { "x-forwarded-for": ip } : {}), ...(userAgent ? { "user-agent": userAgent } : {}) },
      cache: "no-store",
    })
    .catch(() => null);
  const target = result?.data?.data.url;
  const response = NextResponse.redirect(target ?? home, 302);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}
