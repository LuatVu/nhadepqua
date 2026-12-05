import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { api } from "@/lib/api/client";
import { clientIp } from "@/lib/auth/client-ip";
import { ACCESS_COOKIE, REFRESH_COOKIE, clearSession, writeSession } from "@/lib/auth/cookies";
import { isSameOrigin } from "@/lib/auth/same-origin";

/*
 * Sign-in and sign-out for the browser (T29: browser -> this route -> API). The API
 * answers with tokens; they are only ever put in httpOnly cookies here.
 */
type Body = Record<string, unknown>;

const forbidden = () =>
  NextResponse.json({ error: { code: "FORBIDDEN", message: "Yêu cầu không hợp lệ." } }, { status: 403 });

export async function POST(request: NextRequest, { params }: RouteContext<"/api/auth/[action]">) {
  if (!isSameOrigin(request.headers)) return forbidden();
  const { action } = await params;
  const jar = await cookies();
  const headers = { "x-forwarded-for": clientIp(request.headers) ?? "" };
  const body = (await request.json().catch(() => ({}))) as Body;

  switch (action) {
    case "social":
    case "dev": {
      const result =
        action === "social"
          ? await api.POST("/api/v1/auth/social", { body: body as never, headers })
          : await api.POST("/api/v1/auth/dev", { body: body as never, headers });
      if (!result.data) return NextResponse.json(result.error, { status: result.response.status });
      const { user, isNewUser, ...tokens } = result.data.data;
      writeSession(jar, tokens, user.displayName);
      return NextResponse.json({ data: { user, isNewUser } });
    }
    case "logout": {
      const refreshToken = jar.get(REFRESH_COOKIE)?.value;
      if (refreshToken) await api.POST("/api/v1/auth/logout", { body: { refreshToken }, headers });
      clearSession(jar);
      return new NextResponse(null, { status: 204 });
    }
    case "logout-all": {
      const accessToken = jar.get(ACCESS_COOKIE)?.value;
      if (accessToken) {
        await api.POST("/api/v1/auth/logout-all", { headers: { ...headers, Authorization: `Bearer ${accessToken}` } });
      }
      clearSession(jar);
      return new NextResponse(null, { status: 204 });
    }
    default:
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "Không tìm thấy." } }, { status: 404 });
  }
}
