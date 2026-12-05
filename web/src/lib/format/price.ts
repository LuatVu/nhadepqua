export type PriceUnit = "total" | "month" | "m2";

const STEPS = [
  { value: 1e9, label: "tỷ" },
  { value: 1e6, label: "triệu" },
  { value: 1e3, label: "nghìn" },
] as const;

/**
 * VND to short Vietnamese text: "4,2 tỷ", "850 triệu", "15 triệu/tháng", "≈ 62,3 triệu/m²".
 * Shared cases: docs/conventions/test-cases/price-format.json (mobile uses the same file).
 */
export function formatPrice(price: number | null, unit: PriceUnit = "total"): string {
  if (price === null) return "Thoả thuận";
  const digits = unit === "m2" ? 1 : 2;
  const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits });
  let text = `${number.format(price)} đ`;
  for (const step of STEPS) {
    // Round first so 999.999.999 shows as "1 tỷ", not "1.000 triệu".
    const rounded = Number((price / step.value).toFixed(digits));
    if (rounded >= 1) {
      text = `${number.format(rounded)} ${step.label}`;
      break;
    }
  }
  if (unit === "month") return `${text}/tháng`;
  if (unit === "m2") return `≈ ${text}/m²`;
  return text;
}

export function formatArea(areaM2: number): string {
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(areaM2)} m²`;
}

/** Calendar date in Vietnam time, e.g. 05/12/2026. */
export function formatDate(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(iso));
}
