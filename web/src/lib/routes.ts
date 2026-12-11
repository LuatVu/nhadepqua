/**
 * First path segments served by fixed app routes. proxy.ts skips them; every other
 * single segment goes through the backend resolver (seo.md "Thứ tự xử lý").
 * A test checks this list against the folders in src/app.
 */
export const STATIC_SEGMENTS = [
  "api",
  "khong-tim-thay",
  "da-go",
  "sitemap.xml",
  "sitemaps",
  "robots.txt",
  "favicon.ico",
  "dang-nhap",
  "tai-khoan",
  "dang-tin",
  "quan-ly-tin",
  "tin-da-luu",
  "vi-tien",
  "goi-dang-tin",
  "thiet-ke",
  "landing-page",
  "khach-dang-ky",
  "admin",
  "go",
] as const;

/** Pages of the signed-in user: proxy.ts refreshes the session or sends to /dang-nhap. */
export const SIGNED_IN_SEGMENTS = [
  "tai-khoan",
  "dang-tin",
  "quan-ly-tin",
  "tin-da-luu",
  "vi-tien",
  "goi-dang-tin",
  "thiet-ke",
  "landing-page",
  "khach-dang-ky",
  "admin",
] as const;

export function isSignedInSegment(segment: string): boolean {
  return (SIGNED_IN_SEGMENTS as readonly string[]).includes(segment);
}

/** Prefixes owned by flat listing/object URLs (seo.md "Tiền tố dành riêng"). */
export const RESERVED_PREFIXES = [
  "mua-ban-",
  "cho-thue-",
  "mau-",
  "du-an",
  "moi-gioi",
  "doanh-nghiep",
  "nha-thiet-ke",
] as const;

export function isStaticSegment(segment: string): boolean {
  return (STATIC_SEGMENTS as readonly string[]).includes(segment);
}
