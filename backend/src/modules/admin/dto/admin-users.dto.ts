import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { CodeLabelDto, PageMetaDto } from '../../posts/dto/post.dto.js';
import { ROLES, type Role } from '../../users/roles.service.js';
import { WalletEntryDto } from '../../wallet/dto/wallet.dto.js';

export const USER_STATUSES = ['ACTIVE', 'LOCKED', 'DELETED'] as const;
export const BALANCE_TYPES = ['MAIN', 'PROMO'] as const;

/** Every admin change carries a reason, kept in the audit log (T55). */
export class ReasonBody {
  @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class AdminUsersQuery {
  /** Name, email (account or sign-in method), phone, or user ID */
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsIn(USER_STATUSES) status?: (typeof USER_STATUSES)[number];
  @IsOptional() @IsIn(ROLES) role?: Role;
  /** Only users whose wallet is frozen (chargeback) */
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() frozen?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class AdminUserSummaryDto {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  @ApiProperty({ enum: USER_STATUSES }) status: string;
  /** Sign-in methods: GOOGLE, FACEBOOK, APPLE, DEV */
  providers: string[];
  @ApiProperty({ enum: ROLES, isArray: true }) roles: Role[];
  mainBalance: number;
  promoBalance: number;
  walletFrozen: boolean;
  visiblePosts: number;
  createdAt: string;
  lastLoginAt: string | null;
}

export class AdminUserListResponseDto {
  data: AdminUserSummaryDto[];
  meta: PageMetaDto;
}

export class AdminIdentityDto {
  provider: string;
  email: string | null;
  lastUsedAt: string | null;
}

export class AdminWalletDto {
  mainBalance: number;
  promoBalance: number;
  promoExpiresAt: string | null;
  isFrozen: boolean;
}

export class AdminQuotaDto {
  vipLevel: CodeLabelDto;
  remaining: number;
  total: number;
}

export class AdminUserPackageDto {
  packageName: string;
  isFree: boolean;
  startsAt: string;
  expiresAt: string;
  quotas: AdminQuotaDto[];
}

export class AdminSubscriptionDto {
  packageName: string;
  months: number;
  channel: string;
  status: string;
  autoRenew: boolean;
  currentPeriodEnd: string;
}

export class StatusCountDto {
  status: string;
  total: number;
}

export class AuditLogDto {
  id: number;
  actor: { id: string; displayName: string };
  action: string;
  targetType: string;
  targetId: string;
  reason: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
}

export class UserRefDto {
  id: string;
  displayName: string;
  status: string;
}

export class AdminUserDetailDto extends AdminUserSummaryDto {
  avatarUrl: string | null;
  identities: AdminIdentityDto[];
  wallet: AdminWalletDto;
  packages: AdminUserPackageDto[];
  subscriptions: AdminSubscriptionDto[];
  posts: StatusCountDto[];
  designs: StatusCountDto[];
  /** Other accounts with the same email (merging is handled later, A3) */
  sameEmailUsers: UserRefDto[];
  recentEntries: WalletEntryDto[];
  recentAudit: AuditLogDto[];
}

export class AdminUserResponseDto {
  data: AdminUserDetailDto;
}

export class WalletAdjustBody extends ReasonBody {
  @IsIn(BALANCE_TYPES) balanceType: (typeof BALANCE_TYPES)[number];
  @IsIn(['CREDIT', 'DEBIT']) direction: 'CREDIT' | 'DEBIT';
  /** VND, whole number */
  @IsInt() @Min(1) @Max(1_000_000_000) amount: number;
  /** PROMO credit: new expiry of the whole promotional balance (D2) */
  @IsOptional() @IsDateString() promoExpiresAt?: string;
}

export class AdminWalletResponseDto {
  data: AdminWalletDto;
}

export class AdminWalletEntriesQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class AdminWalletEntriesResponseDto {
  data: WalletEntryDto[];
  meta: PageMetaDto;
}

export class RoleBody extends ReasonBody {
  @IsIn(ROLES) role: Role;
}

export class StaffMemberDto {
  userId: string;
  displayName: string;
  email: string | null;
  @ApiProperty({ enum: ROLES }) role: Role;
  grantedAt: string;
  grantedBy: string | null;
}

export class StaffListResponseDto {
  data: StaffMemberDto[];
}

export class AuditLogQuery {
  @IsOptional() @IsString() @MaxLength(60) action?: string;
  @IsOptional() @IsString() @MaxLength(40) targetType?: string;
  @IsOptional() @IsString() @MaxLength(100) targetId?: string;
  /** Actor user ID */
  @IsOptional() @IsString() @MaxLength(40) actor?: string;
  /** YYYY-MM-DD, Vietnam time */
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class AuditLogListResponseDto {
  data: AuditLogDto[];
  meta: PageMetaDto;
}

export class AuditActionsResponseDto {
  data: string[];
}
