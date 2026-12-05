import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const POST_SORTS = ['default', 'newest', 'price', '-price', 'area', '-area'] as const;
export type PostSort = (typeof POST_SORTS)[number];

/** GET /posts query. Only published, unexpired posts are returned. */
export class PostSearchQuery {
  @IsOptional() @IsIn(['SELL', 'RENT']) transactionType?: 'SELL' | 'RENT';
  /** Property type code, e.g. CHCC */
  @IsOptional() @IsString() @MaxLength(40) propertyType?: string;
  @IsOptional() @IsString() @MaxLength(10) provinceCode?: string;
  @IsOptional() @IsString() @MaxLength(10) wardCode?: string;
  /** VND */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) priceMin?: number;
  /** VND */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) priceMax?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) areaMin?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) areaMax?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(20) bedroomsMin?: number;
  /** Free text, accents optional */
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  /** default = VIP level then most recently bumped */
  @IsOptional() @IsIn(POST_SORTS) sort?: PostSort;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class FeaturedPostsQuery {
  @IsOptional() @IsIn(['SELL', 'RENT']) transactionType?: 'SELL' | 'RENT';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(24) limit?: number;
}

/** GET /posts/ward-counts: visible posts per ward of one province. */
export class WardCountsQuery {
  @IsIn(['SELL', 'RENT']) transactionType: 'SELL' | 'RENT';
  @IsString() @MaxLength(10) provinceCode: string;
  /** Property type code; omit for all types */
  @IsOptional() @IsString() @MaxLength(40) propertyType?: string;
}
