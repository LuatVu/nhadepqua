import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { CodeLabelDto, PageMetaDto } from '../../posts/dto/post.dto.js';

export const TOPUP_MIN = 10_000;
export const TOPUP_MAX = 50_000_000;

export class WalletDto {
  /** VND; negative after a store refund of money already spent (UC-WALLET-06) */
  mainBalance: number;
  /** VND of promotional credit, spent before the main balance */
  promoBalance: number;
  /** Promotional credit after this time is no longer usable */
  promoExpiresAt: string | null;
  /** Main + promotional credit usable now */
  spendable: number;
  /** Chargeback under review: no spending */
  isFrozen: boolean;
}

export class WalletResponseDto {
  data: WalletDto;
}

export class WalletEntryDto {
  id: string;
  /** MAIN or PROMO */
  balanceType: string;
  /** VND, positive = money in */
  amount: number;
  balanceAfter: number;
  /** Where the money came from or went: PAYOS, APPLE_IAP, GOOGLE_PLAY, PROMO, ADMIN, SYSTEM, SPEND */
  source: CodeLabelDto;
  reason: CodeLabelDto;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  createdAt: string;
}

export class WalletEntriesQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) pageSize?: number;
}

export class WalletEntryListResponseDto {
  data: WalletEntryDto[];
  meta: PageMetaDto;
}

export class TopupBody {
  /** VND, 10.000 – 50.000.000, multiple of 1.000 */
  @Type(() => Number) @IsInt() @Min(TOPUP_MIN) @Max(TOPUP_MAX) amount: number;
}

export class TopupDto {
  orderCode: number;
  amount: number;
  /** PENDING, PAID, CANCELLED, EXPIRED or FAILED */
  status: string;
  /** PayOS page with the VietQR code; null once the order is closed */
  checkoutUrl: string | null;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
}

export class TopupResponseDto {
  data: TopupDto;
}

export class TopupListResponseDto {
  data: TopupDto[];
}

export class PayosWebhookResponseDto {
  success: boolean;
}
