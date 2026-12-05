import { IsUUID } from 'class-validator';
import { CodeLabelDto } from '../../posts/dto/post.dto.js';

export class PackageQuotaDto {
  vipLevel: CodeLabelDto;
  /** Posts granted each month (D5), lost at the end of that month (D7) */
  quantity: number;
}

export class PackagePriceDto {
  /** Send as priceId to buy */
  id: string;
  months: number;
  /** true: renews itself every `months` from the wallet until cancelled */
  isSubscription: boolean;
  /** Weight applied to monthly price × months (D6), e.g. 87.5 */
  pricePercent: number;
  /** VND to pay, rounded to 1.000đ (D8) */
  amount: number;
}

export class PackageDto {
  code: string;
  name: string;
  description: string | null;
  isFree: boolean;
  /** VND for one month before weighting */
  monthlyPrice: number;
  quotas: PackageQuotaDto[];
  prices: PackagePriceDto[];
}

export class PackageListResponseDto {
  data: PackageDto[];
}

export class PackagePurchaseBody {
  /** PackagePriceDto.id */
  @IsUUID() priceId: string;
}

export class PackagePurchaseDto {
  id: string;
  packageCode: string;
  packageName: string;
  months: number;
  isSubscription: boolean;
  /** VND taken from the wallet */
  amount: number;
  purchasedAt: string;
  /** Start of the first month granted */
  startsAt: string;
  /** End of the last month granted */
  expiresAt: string;
}

export class PackagePurchaseResponseDto {
  data: PackagePurchaseDto;
}

export class SubscriptionDto {
  id: string;
  packageCode: string;
  packageName: string;
  /** ACTIVE, CANCELED (user stopped renewal and the period ended) or EXPIRED (not enough balance) */
  status: string;
  autoRenew: boolean;
  /** VND per period at today's price */
  amount: number;
  months: number;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  canceledAt: string | null;
}

export class SubscriptionResponseDto {
  data: SubscriptionDto;
}

export class MyPackagesResponseDto {
  subscriptions: SubscriptionDto[];
  /** Latest 50 purchases */
  purchases: PackagePurchaseDto[];
}

export class FeeDto {
  /** POST_PUBLISH, POST_RENEW, POST_BUMP, POST_UPGRADE */
  action: CodeLabelDto;
  vipLevel: CodeLabelDto;
  /** VND */
  amount: number;
  /** Days of display bought (publish, renew) */
  durationDays: number | null;
}

export class FeeListResponseDto {
  data: FeeDto[];
}
