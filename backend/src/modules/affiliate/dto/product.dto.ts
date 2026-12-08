import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CodeLabelDto, PageMetaDto } from '../../posts/dto/post.dto.js';
import { MERCHANTS, type Merchant } from '../affiliate.labels.js';

export class ProductLinkDto {
  id: string;
  merchant: string;
  merchantLabel: string;
  isPrimary: boolean;
}

/** A furniture product as the public sees it. Buy links go through /go/{link id} (BR-A1). */
export class ProductCardDto {
  id: string;
  name: string;
  brand: string | null;
  category: CodeLabelDto;
  imageUrl: string | null;
  /** Reference price in VND, may be out of date */
  refPrice: number | null;
  /** When the price was last checked */
  priceCheckedAt: string | null;
  /** Usable links, the primary one first */
  links: ProductLinkDto[];
}

export class ProductSearchQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsString() @MaxLength(40) category?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class ProductListResponseDto {
  data: ProductCardDto[];
  meta: PageMetaDto;
}

export class AdminProductLinkDto extends ProductLinkDto {
  affiliateUrl: string;
  originalUrl: string | null;
  status: string;
  lastCheckedAt: string | null;
}

export class AdminProductDto {
  id: string;
  name: string;
  brand: string | null;
  description: string | null;
  category: CodeLabelDto;
  imageUrl: string | null;
  refPrice: number | null;
  priceCheckedAt: string | null;
  /** ACTIVE or DISCONTINUED (hidden from new furniture points and from design pages) */
  status: string;
  links: AdminProductLinkDto[];
  /** Furniture points that use the product */
  hotspotCount: number;
  updatedAt: string;
}

export class AdminProductResponseDto {
  data: AdminProductDto;
}

export class AdminProductListResponseDto {
  data: AdminProductDto[];
  meta: PageMetaDto;
}

export class AdminProductQuery extends ProductSearchQuery {
  @IsOptional() @IsIn(['ACTIVE', 'DISCONTINUED']) status?: 'ACTIVE' | 'DISCONTINUED';
}

export class ProductLinkBody {
  @IsIn(MERCHANTS) merchant: Merchant;
  /** Link carrying the platform's affiliate code (Q24, option a) */
  @IsUrl({ protocols: ['https'], require_protocol: true }) @MaxLength(2000) affiliateUrl: string;
  @IsOptional() @IsUrl({ protocols: ['https', 'http'], require_protocol: true }) @MaxLength(2000) originalUrl?: string | null;
  @IsBoolean() isPrimary: boolean;
}

export class ProductBody {
  @IsString() @MinLength(3) @MaxLength(200) name: string;
  @IsString() @MaxLength(40) category: string;
  @IsOptional() @IsString() @MaxLength(100) brand?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
  /** Upload with purpose PRODUCT_IMAGE; omit to keep the current image */
  @IsOptional() @IsUUID() imageUploadId?: string;
  /** VND */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000_000) refPrice?: number | null;
  @IsOptional() @IsIn(['ACTIVE', 'DISCONTINUED']) status?: 'ACTIVE' | 'DISCONTINUED';
  /** Replaces every link; exactly one primary when there are links */
  @ValidateNested({ each: true }) @Type(() => ProductLinkBody) @ArrayMaxSize(10) links: ProductLinkBody[];
}

export class GoTargetQuery {
  /** Public ID of the design the click came from */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) design?: number;
  @IsOptional() @IsUUID() hotspot?: string;
}

export class GoTargetDto {
  /** Merchant URL with the affiliate code; the caller redirects there */
  url: string;
}

export class GoTargetResponseDto {
  data: GoTargetDto;
}
