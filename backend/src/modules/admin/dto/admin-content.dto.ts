import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PageMetaDto } from '../../posts/dto/post.dto.js';

// ---- Catalogs (UC-ADMIN-08) ----

export const CATALOG_KINDS = ['property-types', 'house-types', 'design-styles', 'furniture-categories'] as const;
export type CatalogKind = (typeof CATALOG_KINDS)[number];

export class CatalogItemDto {
  code: string;
  label: string;
  /** null for furniture categories (no public page) */
  slug: string | null;
  /** Public listing URL of this entry, null when it has none */
  path: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Posts, designs or products using it; used entries cannot be deleted */
  usage: number;
}

export class CatalogItemListResponseDto {
  @ApiProperty({ enum: CATALOG_KINDS }) kind: CatalogKind;
  data: CatalogItemDto[];
}

export class CreateCatalogItemBody {
  @IsString() @MinLength(2) @MaxLength(60) label: string;
  /** Default: from the label, e.g. "WABI_SABI" */
  @IsOptional() @Matches(/^[A-Z][A-Z0-9_]{1,39}$/) code?: string;
  /** Default: from the label, e.g. "wabi-sabi"; fixed once created */
  @IsOptional() @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/) @MaxLength(60) slug?: string;
}

export class UpdateCatalogItemBody {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(60) label?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CatalogOrderBody {
  /** Every code of the catalog, in the new order */
  @IsString({ each: true }) @ArrayMinSize(1) @ArrayMaxSize(500) codes: string[];
}

// ---- Hero slides (UC-ADMIN-09) ----

export class AdminHeroSlideDto {
  id: string;
  imageUrl: string;
  alt: string;
  caption: string | null;
  credit: string | null;
  linkUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Shown on the home page now (first 10 active) */
  isShown: boolean;
}

export class AdminHeroSlideListResponseDto {
  data: AdminHeroSlideDto[];
  /** How many active slides the home page uses */
  maxShown: number;
}

export class AdminHeroSlideResponseDto {
  data: AdminHeroSlideDto;
}

export class HeroSlideBody {
  /** An image uploaded for HERO_SLIDE, or */
  @IsOptional() @IsUUID() uploadId?: string;
  /** an https:// image address the platform may use commercially */
  @IsOptional() @IsString() @MaxLength(1000) @Matches(/^https:\/\/\S+$/) imageUrl?: string;
  @IsString() @MinLength(3) @MaxLength(200) alt: string;
  @IsOptional() @IsString() @MaxLength(200) caption?: string | null;
  @IsOptional() @IsString() @MaxLength(200) credit?: string | null;
  /** https:// link or a path on this site */
  @IsOptional() @IsString() @MaxLength(500) @Matches(/^(https:\/\/\S+|\/[^\s]*)$/) linkUrl?: string | null;
  @IsBoolean() isActive: boolean;
}

export class CreateHeroSlideBody extends HeroSlideBody {
  /** The person adding the image confirms commercial rights (T38) */
  @Equals(true) rightsConfirmed: boolean;
}

export class UpdateHeroSlideBody extends HeroSlideBody {}

export class HeroOrderBody {
  @IsUUID('all', { each: true }) @ArrayMinSize(1) @ArrayMaxSize(200) ids: string[];
}

// ---- SEO content and redirects (UC-ADMIN-06) ----

export class SeoPagesQuery {
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
}

export class SeoPageDto {
  path: string;
  /** Custom values; null = the automatic one */
  metaTitle: string | null;
  metaDescription: string | null;
  intro: string | null;
  /** Automatic title and description of the page, for preview */
  autoTitle: string;
  autoDescription: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

export class SeoPageListResponseDto {
  data: SeoPageDto[];
  meta: PageMetaDto;
}

export class SeoPageResponseDto {
  data: SeoPageDto;
}

export class SeoPathQuery {
  @IsString() @MaxLength(300) @Matches(/^\//) path: string;
}

export class SeoPageBody {
  @IsString() @MaxLength(300) @Matches(/^\//) path: string;
  @IsOptional() @IsString() @MaxLength(70) metaTitle?: string | null;
  @IsOptional() @IsString() @MaxLength(160) metaDescription?: string | null;
  /** Limited Markdown: paragraphs, ## / ### headings, lists, **bold**, *italic*, [links](/...) */
  @IsOptional() @IsString() @MaxLength(5000) intro?: string | null;
}

export const REDIRECT_CODES = [301, 308, 410] as const;

export class SeoRedirectDto {
  fromPath: string;
  toPath: string | null;
  @ApiProperty({ enum: REDIRECT_CODES }) statusCode: number;
  hits: number;
  createdAt: string;
}

export class SeoRedirectListResponseDto {
  data: SeoRedirectDto[];
  meta: PageMetaDto;
}

export class SeoRedirectResponseDto {
  data: SeoRedirectDto;
}

export class SeoRedirectBody {
  @IsString() @MaxLength(500) @Matches(/^\//) fromPath: string;
  /** Path on this site; empty for 410 */
  @IsOptional() @IsString() @MaxLength(500) @Matches(/^\//) toPath?: string | null;
  @IsIn(REDIRECT_CODES) statusCode: (typeof REDIRECT_CODES)[number];
}

export class SeoRedirectPathQuery {
  @IsString() @MaxLength(500) @Matches(/^\//) fromPath: string;
}
