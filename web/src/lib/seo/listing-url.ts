/**
 * Flat listing URL (T19, docs/conventions/seo.md): /{tx}-{type|nha-dat}[-{province}[-{ward}]].
 * The backend lookup table is the source of truth for reading URLs; this only builds them
 * from catalog slugs for the search form.
 */
export const TX_PREFIX = { SELL: "mua-ban", RENT: "cho-thue" } as const;
export type Tx = keyof typeof TX_PREFIX;

export function listingPath(opts: {
  tx: Tx;
  typeSlug?: string | null;
  provinceSlug?: string | null;
  wardSlug?: string | null;
}): string {
  const parts: string[] = [TX_PREFIX[opts.tx], opts.typeSlug || "nha-dat"];
  if (opts.provinceSlug) {
    parts.push(opts.provinceSlug);
    if (opts.wardSlug) parts.push(opts.wardSlug);
  }
  return `/${parts.join("-")}`;
}

/** Query parameters that only filter or sort: pages using them are noindex (seo.md). */
export const FILTER_PARAMS = ["q", "gia-tu", "gia-den", "dien-tich-tu", "dien-tich-den", "phong-ngu", "sap-xep"] as const;
export const PAGE_PARAM = "trang";

/** Landing page listings (L6): /du-an, /moi-gioi, /doanh-nghiep, each with -{province}. */
export const LANDING_LISTING = {
  PROJECT: { root: "du-an", label: "Dự án" },
  AGENT_PAGE: { root: "moi-gioi", label: "Môi giới" },
  BUSINESS_PAGE: { root: "doanh-nghiep", label: "Doanh nghiệp" },
} as const;

export function landingListingPath(kind: keyof typeof LANDING_LISTING, provinceSlug?: string | null): string {
  const root = LANDING_LISTING[kind].root;
  return provinceSlug ? `/${root}-${provinceSlug}` : `/${root}`;
}
