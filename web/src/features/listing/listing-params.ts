import type { PostSearchParams } from "@/lib/api/public";

type RawParams = Record<string, string | string[] | undefined>;
type ApiSort = NonNullable<PostSearchParams["sort"]>;

/** Vietnamese URL values for sorting (?sap-xep=...). */
export const SORTS: { value: string; label: string; api: ApiSort }[] = [
  { value: "", label: "Phù hợp nhất", api: "default" },
  { value: "moi-nhat", label: "Mới nhất", api: "newest" },
  { value: "gia-tang", label: "Giá thấp đến cao", api: "price" },
  { value: "gia-giam", label: "Giá cao đến thấp", api: "-price" },
  { value: "dien-tich-giam", label: "Diện tích lớn nhất", api: "-area" },
];

/** Price chips per transaction type, VND. */
export const PRICE_RANGES = {
  SELL: [
    { label: "Dưới 1 tỷ", max: 1e9 },
    { label: "1 - 3 tỷ", min: 1e9, max: 3e9 },
    { label: "3 - 5 tỷ", min: 3e9, max: 5e9 },
    { label: "5 - 10 tỷ", min: 5e9, max: 10e9 },
    { label: "Trên 10 tỷ", min: 10e9 },
  ],
  RENT: [
    { label: "Dưới 5 triệu", max: 5e6 },
    { label: "5 - 10 triệu", min: 5e6, max: 10e6 },
    { label: "10 - 20 triệu", min: 10e6, max: 20e6 },
    { label: "Trên 20 triệu", min: 20e6 },
  ],
} as const;

export const PAGE_SIZE = 20;
const MAX_PAGE = 500;

export interface ListingParams {
  page: number;
  sort: string;
  q: string;
  priceMin?: number;
  priceMax?: number;
  /** Any filter or sort present: page is noindex, canonical points to the plain listing (seo.md). */
  hasFilters: boolean;
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function positiveInt(value: string): number | undefined {
  if (!/^\d{1,15}$/.test(value)) return undefined;
  return Number(value);
}

export function parseListingParams(raw: RawParams): ListingParams {
  const page = Math.min(MAX_PAGE, Math.max(1, positiveInt(first(raw.trang)) ?? 1));
  const sortValue = first(raw["sap-xep"]);
  const sort = SORTS.some((s) => s.value === sortValue) ? sortValue : "";
  const q = first(raw.q).slice(0, 200);
  const priceMin = positiveInt(first(raw["gia-tu"]));
  const priceMax = positiveInt(first(raw["gia-den"]));
  return {
    page,
    sort,
    q,
    priceMin,
    priceMax,
    hasFilters: Boolean(sort || q || priceMin !== undefined || priceMax !== undefined),
  };
}

/** Query string for links on a listing page; page 1 and empty values are left out. */
export function listingQuery(params: Partial<ListingParams>): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.priceMin !== undefined) search.set("gia-tu", String(params.priceMin));
  if (params.priceMax !== undefined) search.set("gia-den", String(params.priceMax));
  if (params.sort) search.set("sap-xep", params.sort);
  if (params.page && params.page > 1) search.set("trang", String(params.page));
  const text = search.toString();
  return text ? `?${text}` : "";
}

export function apiSort(sort: string): ApiSort {
  return SORTS.find((s) => s.value === sort)?.api ?? "default";
}
