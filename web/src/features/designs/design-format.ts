import { formatPrice } from "@/lib/format/price";

const meters = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

/** "5 × 20 m", or null when the designer left the lot size out. */
export function formatLot(width: number | null, length: number | null): string | null {
  if (!width || !length) return null;
  return `${meters.format(width)} × ${meters.format(length)} m`;
}

/** Filter value "5x20" as shown to people: "5 × 20 m". */
export function lotLabel(value: string): string {
  const [width, length] = value.split("x").map(Number);
  return formatLot(width ?? null, length ?? null) ?? value;
}

/** Estimated building cost: "≈ 2,1 tỷ" or "1,9 – 2,3 tỷ"; null when not given. */
export function formatCost(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  if (min === null || max === null || min === max) return `≈ ${formatPrice(min ?? max)}`;
  const [low, high] = [formatPrice(min), formatPrice(max)];
  const lowParts = low.split(" ");
  const highParts = high.split(" ");
  // Same unit: "1,9 – 2,3 tỷ" rather than "1,9 tỷ – 2,3 tỷ".
  if (lowParts[1] && lowParts[1] === highParts[1]) return `${lowParts[0]} – ${high}`;
  return `${low} – ${high}`;
}

/** One line of the main facts: "5 × 20 m · 3 tầng · 4 phòng ngủ". */
export function designSpecs(design: {
  lotWidthM: number | null;
  lotLengthM: number | null;
  floors: number;
  bedrooms: number | null;
}): string {
  return [
    formatLot(design.lotWidthM, design.lotLengthM),
    `${design.floors} tầng`,
    design.bedrooms ? `${design.bedrooms} phòng ngủ` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** File size for download hints: "8,2 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)} MB`;
}

/** Buy link of a furniture product: through /go so the click is counted (BR-A1). */
export function goHref(linkId: string): string {
  return `/go/${linkId}`;
}
