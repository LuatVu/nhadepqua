/** Vietnamese mobile or landline after normalisation: 0 + 9-10 digits. */
export const VN_PHONE_PATTERN = /^0\d{9,10}$/;

/** "+84 912 345 678", "84912345678", "0912.345.678" -> "0912345678". */
export function normalizePhone(input: string): string {
  const digits = input.replace(/[\s.\-()]/g, '');
  if (digits.startsWith('+84')) return `0${digits.slice(3)}`;
  if (/^84\d{9,10}$/.test(digits)) return `0${digits.slice(2)}`;
  return digits;
}
