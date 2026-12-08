/*
 * Query parameters of design listing pages (/mau-nha, /mau-{house type}, /mau-nha-{style})
 * and the designer page. Vietnamese names, like post listings; any filter makes the page
 * noindex with the plain listing as canonical (seo.md).
 */
type RawParams = Record<string, string | string[] | undefined>;

export const DESIGN_PAGE_SIZE = 24;

export const DESIGN_SORTS = [
  { value: "moi-nhat", label: "Mới nhất", api: "newest" },
  { value: "xem-nhieu", label: "Xem nhiều", api: "popular" },
] as const;

export interface DesignListingParams {
  floors?: number;
  lot?: string;
  style?: string;
  bedrooms?: number;
  costMax?: number;
  houseType?: string;
  sort: (typeof DESIGN_SORTS)[number]["value"];
  page: number;
  hasFilters: boolean;
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const positiveInt = (value: string | string[] | undefined) => {
  const n = Number(one(value));
  return Number.isInteger(n) && n > 0 ? n : undefined;
};
const code = (value: string | string[] | undefined) => {
  const v = one(value);
  return v && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : undefined;
};

export function parseDesignParams(raw: RawParams): DesignListingParams {
  const lot = one(raw.dat);
  const sort = DESIGN_SORTS.find((s) => s.value === one(raw["sap-xep"]))?.value ?? "moi-nhat";
  const params = {
    floors: positiveInt(raw.tang),
    lot: lot && /^\d{1,3}x\d{1,3}$/.test(lot) ? lot : undefined,
    style: code(raw["phong-cach"]),
    bedrooms: positiveInt(raw["phong-ngu"]),
    costMax: positiveInt(raw["chi-phi"]),
    houseType: code(raw.kieu),
  };
  return {
    ...params,
    sort,
    page: Math.min(positiveInt(raw.trang) ?? 1, 500),
    hasFilters: Object.values(params).some((v) => v !== undefined) || sort !== "moi-nhat",
  };
}

/** "?tang=3&dat=5x20" for links; page 1 and the default sort are left out. */
export function designQuery(params: Partial<DesignListingParams>): string {
  const search = new URLSearchParams();
  if (params.floors) search.set("tang", String(params.floors));
  if (params.lot) search.set("dat", params.lot);
  if (params.style) search.set("phong-cach", params.style);
  if (params.bedrooms) search.set("phong-ngu", String(params.bedrooms));
  if (params.costMax) search.set("chi-phi", String(params.costMax));
  if (params.houseType) search.set("kieu", params.houseType);
  if (params.sort && params.sort !== "moi-nhat") search.set("sap-xep", params.sort);
  if (params.page && params.page > 1) search.set("trang", String(params.page));
  const text = search.toString();
  return text ? `?${text}` : "";
}

export function apiDesignSort(sort: DesignListingParams["sort"]) {
  return DESIGN_SORTS.find((s) => s.value === sort)?.api ?? "newest";
}
