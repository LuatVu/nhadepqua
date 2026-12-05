/**
 * Vietnamese labels for fixed enum values stored as text + CHECK in the database.
 * The API returns { code, label } so clients never map codes themselves (CLAUDE.md rule 3).
 */
export const DIRECTION_LABELS: Record<string, string> = {
  DONG: 'Đông',
  TAY: 'Tây',
  NAM: 'Nam',
  BAC: 'Bắc',
  DONG_BAC: 'Đông Bắc',
  TAY_BAC: 'Tây Bắc',
  DONG_NAM: 'Đông Nam',
  TAY_NAM: 'Tây Nam',
};

export const FURNITURE_LABELS: Record<string, string> = {
  DAY_DU: 'Đầy đủ nội thất',
  CO_BAN: 'Nội thất cơ bản',
  KHONG_NOI_THAT: 'Không nội thất',
};

export const LEGAL_STATUS_LABELS: Record<string, string> = {
  SO_DO_SO_HONG: 'Sổ đỏ / Sổ hồng',
  HOP_DONG_MUA_BAN: 'Hợp đồng mua bán',
  DANG_CHO_SO: 'Đang chờ sổ',
  KHAC: 'Giấy tờ khác',
};

export const TRANSACTION_TYPES = {
  SELL: { label: 'Mua bán', urlPrefix: 'mua-ban' },
  RENT: { label: 'Cho thuê', urlPrefix: 'cho-thue' },
} as const;

export type TransactionType = keyof typeof TRANSACTION_TYPES;

export function labelled(
  labels: Record<string, string>,
  code: string | null,
): { code: string; label: string } | null {
  return code ? { code, label: labels[code] ?? code } : null;
}
