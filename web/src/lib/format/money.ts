const VND = new Intl.NumberFormat("vi-VN");

/** Exact VND for wallet and fees: "50.000đ", "-20.000đ". Prices of properties use formatPrice. */
export function formatVnd(amount: number): string {
  return `${VND.format(amount)}đ`;
}

/** Signed, for ledger lines: "+50.000đ", "-20.000đ". */
export function formatVndSigned(amount: number): string {
  return amount > 0 ? `+${formatVnd(amount)}` : formatVnd(amount);
}

/** Date and time in Vietnam time, e.g. 05/12/2026 14:30. */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(iso));
}
