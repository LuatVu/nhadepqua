/**
 * The one price formula of the backend (docs/conventions/payments.md, D6 + D8):
 * base × months × percent, rounded to the nearest 1.000đ (500đ and up rounds up).
 * Integer arithmetic only: `percent` comes from numeric(5,2) as a string such as "87.50".
 */
export function weightedPrice(base: number | bigint | string, months: number, percent: string | number): number {
  const basisPoints = percentToBasisPoints(percent);
  // value in VND = base × months × bp / 10 000; rounded to thousands = (value + 500) / 1000
  const scaled = BigInt(base) * BigInt(months) * basisPoints; // VND × 10 000
  const thousands = (scaled + 5_000_000n) / 10_000_000n;
  return Number(thousands * 1000n);
}

/** "87.5" → 8750n. At most two decimals (numeric(5,2)), 0 < percent ≤ 100. */
export function percentToBasisPoints(percent: string | number): bigint {
  const text = typeof percent === 'number' ? percent.toFixed(2) : percent.trim();
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new Error(`Invalid percent: ${text}`);
  const bp = BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
  if (bp <= 0n || bp > 10_000n) throw new Error(`Percent out of range: ${text}`);
  return bp;
}
