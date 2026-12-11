import { connection } from "next/server";
import { api, unwrap } from "@/lib/api/client";
import { urlsetXml, xmlResponse } from "@/lib/seo/sitemap-xml";

export async function GET(_request: Request, { params }: RouteContext<"/sitemaps/[name]">) {
  await connection();
  const { name } = await params;
  if (name === "pages.xml") return xmlResponse(urlsetXml([{ path: "/" }]));
  if (name === "listings.xml") {
    return xmlResponse(urlsetXml(unwrap(await api.GET("/api/v1/seo/sitemap/listings")).data));
  }
  if (name === "landing-pages.xml") {
    return xmlResponse(urlsetXml(unwrap(await api.GET("/api/v1/seo/sitemap/landing-pages")).data));
  }
  if (name === "designs.xml") {
    return xmlResponse(urlsetXml(unwrap(await api.GET("/api/v1/seo/sitemap/designs")).data));
  }
  const chunk = /^posts-(\d{1,4})\.xml$/.exec(name);
  if (chunk) {
    const { data } = unwrap(
      await api.GET("/api/v1/seo/sitemap/posts", { params: { query: { chunk: Number(chunk[1]) } } }),
    );
    if (data.length > 0) return xmlResponse(urlsetXml(data));
  }
  return new Response("Not found", { status: 404 });
}
