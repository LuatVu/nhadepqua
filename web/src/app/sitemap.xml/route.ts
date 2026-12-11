import { connection } from "next/server";
import { api, unwrap } from "@/lib/api/client";
import { sitemapIndexXml, xmlResponse } from "@/lib/seo/sitemap-xml";

/** Sitemap index (seo.md): home + listing pages + designs, design listings and designers + landing pages and their listings + post chunks of 45,000 URLs. */
export async function GET() {
  await connection();
  const { data } = unwrap(await api.GET("/api/v1/seo/sitemap"));
  const files = ["/sitemaps/pages.xml", "/sitemaps/listings.xml", "/sitemaps/designs.xml", "/sitemaps/landing-pages.xml"];
  for (let i = 0; i < data.postChunks; i++) files.push(`/sitemaps/posts-${i}.xml`);
  return xmlResponse(sitemapIndexXml(files));
}
