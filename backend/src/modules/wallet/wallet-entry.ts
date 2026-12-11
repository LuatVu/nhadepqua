import type { LedgerEntry } from '../billing/ledger.service.js';
import type { WalletEntryDto } from './dto/wallet.dto.js';

export const SOURCE_LABELS: Record<string, string> = {
  PAYOS: 'Chuyển khoản PayOS',
  APPLE_IAP: 'App Store',
  GOOGLE_PLAY: 'Google Play',
  PROMO: 'Khuyến mãi',
  ADMIN: 'Quản trị viên',
  SYSTEM: 'Hệ thống',
  SPEND: 'Thanh toán dịch vụ',
};

export const REASON_LABELS: Record<string, string> = {
  TOPUP: 'Nạp tiền',
  PROMO_GRANT: 'Tặng tiền khuyến mãi',
  PROMO_EXPIRE: 'Tiền khuyến mãi hết hạn',
  POST_PUBLISH: 'Đăng tin',
  POST_RENEW: 'Gia hạn tin',
  POST_BUMP: 'Đẩy tin',
  POST_UPGRADE: 'Nâng cấp VIP',
  LANDING_PUBLISH: 'Xuất bản landing page',
  LANDING_RENEW: 'Gia hạn landing page',
  PROJECT_PUBLISH: 'Xuất bản trang dự án',
  PROJECT_RENEW: 'Gia hạn trang dự án',
  AGENT_PAGE_PUBLISH: 'Xuất bản trang môi giới',
  AGENT_PAGE_RENEW: 'Gia hạn trang môi giới',
  BUSINESS_PAGE_PUBLISH: 'Xuất bản trang doanh nghiệp',
  BUSINESS_PAGE_RENEW: 'Gia hạn trang doanh nghiệp',
  PACKAGE_PURCHASE: 'Mua gói',
  SUBSCRIPTION_RENEWAL: 'Gia hạn gói tự động',
  STORE_REFUND_REVERSAL: 'Hoàn tiền từ store',
  CHARGEBACK_REVERSAL: 'Ngân hàng hoàn giao dịch',
  SYSTEM_COMPENSATION: 'Cộng bù lỗi hệ thống',
  ADMIN_ADJUST: 'Điều chỉnh',
};

/** One ledger row as the owner and administrators see it (UC-WALLET-05, UC-ADMIN-01). */
export const entryDto = (entry: LedgerEntry): WalletEntryDto => ({
  id: entry.id,
  balanceType: entry.balanceType,
  amount: entry.amount,
  balanceAfter: entry.balanceAfter,
  source: { code: entry.source, label: SOURCE_LABELS[entry.source] ?? entry.source },
  reason: { code: entry.reason, label: REASON_LABELS[entry.reason] ?? entry.reason },
  referenceType: entry.referenceType,
  referenceId: entry.referenceId,
  note: entry.note,
  createdAt: entry.createdAt.toISOString(),
});
