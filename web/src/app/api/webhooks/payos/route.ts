import { NextResponse, type NextRequest } from "next/server";
import { apiOrigin } from "@/lib/api/client";

/*
 * PayOS webhook (UC-WALLET-02). The API is internal (T29), so PayOS calls this public URL
 * and the body goes through unchanged: the API checks the signature with the checksum key.
 * Register https://<domain>/api/webhooks/payos in the PayOS dashboard.
 */
export async function POST(request: NextRequest) {
  const body = await request.text();
  if (body.length > 64 * 1024) return NextResponse.json({ success: false }, { status: 413 });
  try {
    const response = await fetch(`${apiOrigin()}/api/v1/webhooks/payos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      cache: "no-store",
    });
    return new NextResponse(response.body, {
      status: response.status,
      headers: { "Content-Type": response.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    // PayOS retries on errors.
    return NextResponse.json({ success: false }, { status: 502 });
  }
}
