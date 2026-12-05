import { NextResponse, type NextRequest } from "next/server";
import { apiOrigin } from "@/lib/api/client";
import { isStaticSegment } from "@/lib/routes";
import { ResolveCache, type Resolution } from "@/lib/seo/resolve-cache";

/*
 * Decides the HTTP status of public root paths before rendering (seo.md "Thứ tự xử lý").
 * With Cache Components the page streams with status 200 before its data is known, so
 * 301 / 404 / 410 must be chosen here from the backend resolver.
 */
const cache = new ResolveCache();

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

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const first = pathname.split("/")[1] ?? "";
  if (pathname === "/" || isStaticSegment(first)) return NextResponse.next();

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
