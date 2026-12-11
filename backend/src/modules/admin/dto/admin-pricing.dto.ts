import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CodeLabelDto } from '../../posts/dto/post.dto.js';
import { ReasonBody } from './admin-users.dto.js';

export const FEE_ACTIONS = [
  'POST_PUBLISH',
  'POST_RENEW',
  'POST_BUMP',
  'POST_UPGRADE',
  'PROJECT_PUBLISH',
  'PROJECT_RENEW',
  'AGENT_PAGE_PUBLISH',
  'AGENT_PAGE_RENEW',
  'BUSINESS_PAGE_PUBLISH',
  'BUSINESS_PAGE_RENEW',
] as const;
export type FeeActionCode = (typeof FEE_ACTIONS)[number];

export class AdminFeeDto {
  /** fee_schedules row in force */
  id: string;
  action: CodeLabelDto;
  /** null: landing page fees (no VIP level) */
  vipLevel: CodeLabelDto | null;
  /** Fixed amount (VND), or null when weighted */
  amount: number | null;
  /** Weighted on another fee of the same VIP level */
  baseAction: CodeLabelDto | null;
  pricePercent: number | null;
  /** What users pay now, VND (weighted fees computed and rounded, D8) */
  effectiveAmount: number | null;
  durationDays: number | null;
  activeFrom: string;
}

export class AdminFeeListResponseDto {
  data: AdminFeeDto[];
}

export class FeeHistoryQuery {
  @IsIn(FEE_ACTIONS) action: FeeActionCode;
  @IsOptional() @IsString() @MaxLength(20) vipLevel?: string;
}

export class AdminFeeHistoryDto {
  id: string;
  amount: number | null;
  baseAction: string | null;
  pricePercent: number | null;
  durationDays: number | null;
  activeFrom: string;
  activeTo: string | null;
  createdBy: string | null;
}

export class AdminFeeHistoryResponseDto {
  data: AdminFeeHistoryDto[];
}

/** A new fee replacing the one in force at once (A4): fixed amount, or a percentage of another fee. */
export class FeeChangeBody extends ReasonBody {
  @IsIn(FEE_ACTIONS) action: FeeActionCode;
  /** Required for post fees, absent for landing page fees */
  @IsOptional() @IsString() @MaxLength(20) vipLevel?: string | null;
  /** VND, a multiple of 1.000đ */
  @IsOptional() @IsInt() @Min(0) @Max(100_000_000) amount?: number | null;
  @IsOptional() @IsIn(FEE_ACTIONS) baseAction?: FeeActionCode | null;
  /** 0 < percent ≤ 100, at most two decimals */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100) pricePercent?: number | null;
  /** Days shown, for publish and renew fees */
  @IsOptional() @IsInt() @Min(1) @Max(365) durationDays?: number | null;
}

export class AdminPackageQuotaDto {
  vipLevel: CodeLabelDto;
  quantity: number;
}

export class AdminPackagePriceDto {
  id: string;
  months: number;
  isSubscription: boolean;
  pricePercent: number;
  isActive: boolean;
  /** VND, computed by the server (D6, D8) */
  amount: number;
}

export class AdminPackageDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthlyPrice: number;
  isFree: boolean;
  isActive: boolean;
  sortOrder: number;
  /** Every VIP level, 0 when the package gives none */
  quotas: AdminPackageQuotaDto[];
  prices: AdminPackagePriceDto[];
  /** Wallet subscriptions still renewing */
  activeSubscriptions: number;
}

export class AdminPackageListResponseDto {
  data: AdminPackageDto[];
}

export class AdminPackageResponseDto {
  data: AdminPackageDto;
}

export class PackageQuotaInput {
  @IsString() @MaxLength(20) vipLevel: string;
  @IsInt() @Min(0) @Max(1000) quantity: number;
}

export class PackagePriceInput {
  @IsInt() @Min(1) @Max(12) months: number;
  @IsBoolean() isSubscription: boolean;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100) pricePercent: number;
  @IsBoolean() isActive: boolean;
}

export class PackageBody extends ReasonBody {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string | null;
  /** VND for one month, a multiple of 1.000đ; 0 for the free package */
  @IsInt() @Min(0) @Max(1_000_000_000) monthlyPrice: number;
  @IsBoolean() isActive: boolean;
  @IsInt() @Min(0) @Max(1000) sortOrder: number;
  @ValidateNested({ each: true }) @Type(() => PackageQuotaInput) @ArrayMaxSize(10) quotas: PackageQuotaInput[];
  /** Terms on sale; a term left out is turned off (never deleted: old purchases point to it) */
  @ValidateNested({ each: true }) @Type(() => PackagePriceInput) @ArrayMaxSize(20) prices: PackagePriceInput[];
}

export class CreatePackageBody extends PackageBody {
  /** Fixed once created, e.g. "PLATINUM" */
  @Matches(/^[A-Z][A-Z0-9_]{1,29}$/) code: string;
}

export class PreviewTermInput {
  @IsInt() @Min(1) @Max(12) months: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100) pricePercent: number;
}

export class PricePreviewBody {
  @IsInt() @Min(0) @Max(1_000_000_000) monthlyPrice: number;
  @ValidateNested({ each: true }) @Type(() => PreviewTermInput) @ArrayMaxSize(20) prices: PreviewTermInput[];
}

export class PricePreviewDto {
  months: number;
  pricePercent: number;
  @ApiProperty({ description: 'VND' }) amount: number;
}

export class PricePreviewResponseDto {
  data: PricePreviewDto[];
}
