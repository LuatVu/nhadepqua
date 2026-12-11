import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { VN_PHONE_PATTERN, normalizePhone } from '../../../common/phone.js';
import { CodeLabelDto, PageMetaDto, PlaceRefDto } from '../../posts/dto/post.dto.js';
import { MAX_POST_IMAGES } from '../../uploads/uploads.constants.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? value.trim() : value;

/** Create or replace a post's content (UC-POST-01/02). The server decides status and fees. */
export class PostBody {
  @IsIn(['SELL', 'RENT']) transactionType: 'SELL' | 'RENT';
  /** Property type code, e.g. CHCC */
  @IsString() @MaxLength(40) propertyType: string;
  @Transform(trim) @IsString() @MinLength(15) @MaxLength(150) title: string;
  @Transform(trim) @IsString() @MinLength(30) @MaxLength(5000) description: string;
  /** VND (per month when RENT); null = negotiable */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000_000_000_000) price?: number | null;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(10_000_000) areaM2: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) bedrooms?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) bathrooms?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(200) floors?: number | null;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(10_000) frontageM?: number | null;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(10_000) roadWidthM?: number | null;
  /** GET /catalog/post-options */
  @IsOptional() @IsIn(['DONG', 'TAY', 'NAM', 'BAC', 'DONG_BAC', 'TAY_BAC', 'DONG_NAM', 'TAY_NAM'])
  direction?: string | null;
  @IsOptional() @IsIn(['DAY_DU', 'CO_BAN', 'KHONG_NOI_THAT']) furniture?: string | null;
  @IsOptional() @IsIn(['SO_DO_SO_HONG', 'HOP_DONG_MUA_BAN', 'DANG_CHO_SO', 'KHAC'])
  legalStatus?: string | null;
  @IsString() @MaxLength(10) provinceCode: string;
  /** Must belong to provinceCode */
  @IsString() @MaxLength(10) wardCode: string;
  /** Street and house number, shown on the post */
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(200) address?: string | null;
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(100) contactName: string;
  @Transform(({ value }) => (typeof value === 'string' ? normalizePhone(value) : value))
  @Matches(VN_PHONE_PATTERN, { message: 'Số điện thoại không hợp lệ.' })
  contactPhone: string;
  /** Completed POST_IMAGE uploads, in display order; the first is the cover */
  @IsArray() @ArrayMaxSize(MAX_POST_IMAGES) @IsUUID('all', { each: true }) imageUploadIds?: string[];
  /** Public id of a live project in the same province (UC-POST-10); null = none */
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(1) projectPublicId?: number | null;
}

export class MyPostProjectDto {
  publicId: number;
  title: string;
  /** false: the project page is no longer live, the link is not shown on the post */
  live: boolean;
}

export const MY_POST_STATUSES = ['DRAFT', 'PUBLISHED', 'HIDDEN', 'EXPIRED'] as const;
export type MyPostStatus = (typeof MY_POST_STATUSES)[number];

export class MyPostsQuery {
  /** Effective status: a published post past expiresAt counts as EXPIRED */
  @IsOptional() @IsIn(MY_POST_STATUSES) status?: MyPostStatus;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) pageSize?: number;
}

export class MyPostSummaryDto {
  id: string;
  publicId: number;
  /** Public page (only reachable while PUBLISHED or EXPIRED) */
  path: string;
  title: string;
  /** Effective status: DRAFT, PUBLISHED, HIDDEN or EXPIRED */
  status: CodeLabelDto;
  transactionType: CodeLabelDto;
  propertyType: CodeLabelDto;
  price: number | null;
  areaM2: number;
  province: PlaceRefDto;
  ward: PlaceRefDto;
  vipLevel: CodeLabelDto;
  coverImageUrl: string | null;
  imageCount: number;
  favoriteCount: number;
  publishedAt: string | null;
  expiresAt: string | null;
  /** Last publish, renewal from expired, or bump (list order) */
  bumpedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export class MyPostListResponseDto {
  data: MyPostSummaryDto[];
  meta: PageMetaDto;
  /** Posts per effective status, for the tabs */
  counts: MyPostCountsDto;
}

export class MyPostCountsDto {
  DRAFT: number;
  PUBLISHED: number;
  HIDDEN: number;
  EXPIRED: number;
}

export class MyPostImageDto {
  /** null for images that did not come through /uploads: sending the form again drops them */
  uploadId: string | null;
  url: string;
  width: number | null;
  height: number | null;
}

/** Everything the edit form needs. */
export class MyPostDetailDto {
  id: string;
  publicId: number;
  path: string;
  status: CodeLabelDto;
  transactionType: string;
  propertyType: string;
  title: string;
  description: string;
  price: number | null;
  areaM2: number;
  bedrooms: number | null;
  bathrooms: number | null;
  floors: number | null;
  frontageM: number | null;
  roadWidthM: number | null;
  direction: string | null;
  furniture: string | null;
  legalStatus: string | null;
  provinceCode: string;
  wardCode: string;
  address: string | null;
  contactName: string;
  contactPhone: string;
  vipLevel: string;
  images: MyPostImageDto[];
  project: MyPostProjectDto | null;
  publishedAt: string | null;
  expiresAt: string | null;
  bumpedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export class MyPostDetailResponseDto {
  data: MyPostDetailDto;
}

export class QuotaBalanceDto {
  packageCode: string;
  packageName: string;
  isFree: boolean;
  vipLevel: CodeLabelDto;
  remaining: number;
  total: number;
  /** Free package: end of this calendar month (Vietnam time) */
  expiresAt: string;
}

export class QuotaResponseDto {
  data: QuotaBalanceDto[];
}

export const VIP_LEVEL_CODES = ['DIAMOND', 'GOLD', 'SILVER', 'NORMAL'] as const;

export class PublishBody {
  /** VIP level to publish at (default: the post's current level, NORMAL for a new post) */
  @IsOptional() @IsIn(VIP_LEVEL_CODES) vipLevel?: (typeof VIP_LEVEL_CODES)[number];
}

export class ChangeVipBody {
  /** Higher level: POST_UPGRADE fee of that level. Lower level: free, no refund. */
  @IsIn(VIP_LEVEL_CODES) vipLevel: (typeof VIP_LEVEL_CODES)[number];
}

/** How an action was paid (BR-01). */
export class PaymentInfoDto {
  /** QUOTA: one post of a package; WALLET: the fee from the wallet (0 = free action) */
  paidBy: 'QUOTA' | 'WALLET';
  /** VND taken from the wallet */
  amount: number;
  /** of which from the promotional balance */
  promo: number;
  /** of which from the main balance */
  main: number;
  /** true: this Idempotency-Key was already paid, nothing was taken again */
  replayed: boolean;
}

export class PostActionResponseDto {
  data: MyPostDetailDto;
  payment: PaymentInfoDto;
}
