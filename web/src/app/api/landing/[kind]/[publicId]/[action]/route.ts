import { NextResponse } from "next/server";
import { api } from "@/lib/api/client";
import type { LandingKind } from "@/lib/api/public";
import { clientIp } from "@/lib/auth/client-ip";
import { isSameOrigin } from "@/lib/auth/same-origin";

const KINDS: LandingKind[] = ["PROJECT", "AGENT_PAGE", "BUSINESS_PAGE"];

/*
 * Public writes of a landing page, without sign-in (T29: the browser calls the web server,
 * never the backend): the consultation form (leads) and the view counter (views). The
 * visitor's IP is forwarded so the API's rate limits apply per person.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/landing/[kind]/[publicId]/[action]">) {
  const { kind, publicId, action } = await params;
  const id = Number(publicId);
  if (!isSameOrigin(request.headers) || !KINDS.includes(kind as LandingKind) || !Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Không tìm thấy." } }, { status: 404 });
  }
  const ip = clientIp(request.headers);
  const headers = ip ? { "X-Forwarded-For": ip } : undefined;
  const path = { kind: kind as LandingKind, publicId: id };
  if (action === "views") {
    await api.POST("/api/v1/landing-pages/{kind}/{publicId}/views", { params: { path }, headers }).catch(() => null);
    return new NextResponse(null, { status: 204 });
  }
  if (action !== "leads") return NextResponse.json({ error: { code: "NOT_FOUND", message: "Không tìm thấy." } }, { status: 404 });
  const body = await request.json().catch(() => null);
  const result = await api.POST("/api/v1/landing-pages/{kind}/{publicId}/leads", { params: { path }, headers, body });
  if (result.response.ok) return new NextResponse(null, { status: 204 });
  return NextResponse.json(result.error ?? { error: { code: "ERROR", message: "Có lỗi xảy ra." } }, { status: result.response.status });
}
