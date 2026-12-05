import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo/json-ld";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/tai-khoan", "/dang-tin", "/quan-ly-tin", "/admin", "/khong-tim-thay", "/da-go", "/*?*utm_"],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
