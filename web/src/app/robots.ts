import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo/json-ld";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/dang-nhap", "/tai-khoan", "/dang-tin", "/quan-ly-tin", "/tin-da-luu", "/vi-tien", "/goi-dang-tin", "/thiet-ke", "/admin", "/go/", "/khong-tim-thay", "/da-go", "/*?*utm_"],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
