import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ProductCardDto } from '../../affiliate/dto/product.dto.js';
import { DESIGNER_ACTIONS, type DesignerAction } from '../design-rules.js';
import { CodeLabelDto, PageMetaDto } from '../../posts/dto/post.dto.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

// ---------- Public ----------

export class DesignSearchQuery {
  @IsOptional() @IsString() @MaxLength(40) houseType?: string;
  @IsOptional() @IsString() @MaxLength(40) style?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(20) floors?: number;
  /** Lot size "5x20" (metres); near sizes match too */
  @IsOptional() @IsString() @Matches(/^\d{1,3}([.,]\d{1,2})?[x×]\d{1,3}([.,]\d{1,2})?$/i) lot?: string;
  /** At least this many bedrooms */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(20) bedrooms?: number;
  /** Estimated building cost at most this (VND) */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) costMax?: number;
  /** Designs of one designer (public ID) */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) designer?: number;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  /** newest (default) or popular (most downloads) */
  @IsOptional() @IsIn(['newest', 'popular']) sort?: 'newest' | 'popular';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) pageSize?: number;
}

export class DesignerSummaryDto {
  publicId: number;
  path: string;
  displayName: string;
  avatarUrl: string | null;
}

export class DesignSummaryDto {
  publicId: number;
  path: string;
  title: string;
  coverUrl: string | null;
  houseType: CodeLabelDto;
  style: CodeLabelDto | null;
  floors: number;
  lotWidthM: number | null;
  lotLengthM: number | null;
  floorAreaM2: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  /** VND */
  estCostMin: number | null;
  estCostMax: number | null;
  designer: DesignerSummaryDto;
  publishedAt: string;
}

export class DesignListResponseDto {
  data: DesignSummaryDto[];
  meta: PageMetaDto;
}

export class HotspotDto {
  id: string;
  /** 0..1 from the left edge */
  x: number;
  /** 0..1 from the top edge */
  y: number;
  label: string | null;
  product: ProductCardDto;
}

export class RenderDto {
  id: string;
  title: string | null;
  url: string;
  width: number | null;
  height: number | null;
  hotspots: HotspotDto[];
}

export class DrawingPreviewDto {
  id: string;
  title: string | null;
  pageCount: number | null;
  /** Watermarked page images (first pages only) */
  previewUrls: string[];
}

export class DesignDetailDto extends DesignSummaryDto {
  summary: string | null;
  description: string;
  renders: RenderDto[];
  drawings: DrawingPreviewDto[];
  /** What "Tải bộ bản vẽ" gives */
  drawingFileCount: number;
  drawingTotalBytes: number;
  /** Every product shown on the renders, once */
  products: ProductCardDto[];
  updatedAt: string;
}

export class DesignDetailResponseDto {
  data: DesignDetailDto;
}

export class DesignDownloadDto {
  title: string;
  fileName: string;
  /** Signed link, valid until expiresAt */
  url: string;
  sizeBytes: number | null;
  expiresAt: string;
}

export class DesignDownloadsResponseDto {
  data: DesignDownloadDto[];
}

export class DesignFavoriteIdsResponseDto {
  /** Public IDs of the saved designs */
  data: number[];
}

// ---------- Designer: own designs ----------

export class DesignBody {
  @Transform(trim) @IsString() @MinLength(10) @MaxLength(150) title: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) summary?: string | null;
  @Transform(trim) @IsString() @MaxLength(10_000) description: string;
  @IsString() @MaxLength(40) houseType: string;
  @IsOptional() @IsString() @MaxLength(40) style?: string | null;
  @Type(() => Number) @IsInt() @Min(1) @Max(20) floors: number;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(500) lotWidthM?: number | null;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(500) lotLengthM?: number | null;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(100_000) floorAreaM2?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(50) bedrooms?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(50) bathrooms?: number | null;
  /** VND */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000_000_000) estCostMin?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000_000_000) estCostMax?: number | null;
  /** A render of this design */
  @IsOptional() @IsUUID() coverMediaId?: string | null;
}

export class MyDesignsQuery {
  @IsOptional() @IsIn(['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'HIDDEN']) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class MyDesignSummaryDto {
  id: string;
  publicId: number;
  path: string;
  title: string;
  coverUrl: string | null;
  /** DRAFT, PENDING_REVIEW, APPROVED, REJECTED, HIDDEN */
  status: string;
  statusLabel: string;
  reviewNote: string | null;
  renderCount: number;
  drawingCount: number;
  downloadCount: number;
  updatedAt: string;
}

export class MyDesignListResponseDto {
  data: MyDesignSummaryDto[];
  meta: PageMetaDto;
}

export class EditHotspotDto {
  id: string;
  x: number;
  y: number;
  label: string | null;
  /** null when the product was removed from the catalogue */
  product: ProductCardDto | null;
}

export class EditMediaDto {
  id: string;
  /** RENDER or DRAWING */
  kind: string;
  title: string | null;
  mimeType: string;
  sizeBytes: number | null;
  /** RENDER: the uploaded image; DRAWING: null (the original is private) */
  url: string | null;
  width: number | null;
  height: number | null;
  pageCount: number | null;
  previewUrls: string[];
  /** PENDING (worker busy), READY, FAILED */
  processingStatus: string;
  processingLabel: string;
  hotspots: EditHotspotDto[];
}

export class SubmitProblemDto {
  field: string;
  message: string;
}

export class MyDesignDetailDto extends MyDesignSummaryDto {
  summary: string | null;
  description: string;
  houseType: string;
  style: string | null;
  floors: number;
  lotWidthM: number | null;
  lotLengthM: number | null;
  floorAreaM2: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  estCostMin: number | null;
  estCostMax: number | null;
  coverMediaId: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  media: EditMediaDto[];
  /** Why it cannot be sent for review yet (empty: it can) */
  submitProblems: SubmitProblemDto[];
  /** Editing will take the design off the public site until approved again */
  editUnpublishes: boolean;
  /** What the designer may do now (send for review, hide, show again, delete) */
  @ApiProperty({ enum: DESIGNER_ACTIONS, isArray: true })
  actions: DesignerAction[];
  designer: DesignerSummaryDto;
}

export class MyDesignResponseDto {
  data: MyDesignDetailDto;
}

export class AddMediaBody {
  /** Upload with purpose DESIGN_RENDER or DESIGN_DRAWING */
  @IsUUID() uploadId: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) title?: string | null;
}

export class UpdateMediaBody {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) title?: string | null;
}

export class MediaOrderBody {
  /** Every render (or every drawing) of the design, in the new order */
  @IsUUID('all', { each: true }) @ArrayMaxSize(50) ids: string[];
}

export class HotspotBody {
  @Type(() => Number) @IsNumber() @Min(0) @Max(1) x: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(1) y: number;
  @IsUUID() productId: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) label?: string | null;
}

export class HotspotsBody {
  /** Replaces every furniture point of the render */
  @ValidateNested({ each: true }) @Type(() => HotspotBody) @ArrayMaxSize(30) hotspots: HotspotBody[];
}

// ---------- Admin review ----------

export class ReviewQueueQuery {
  @IsOptional() @IsIn(['PENDING_REVIEW', 'APPROVED', 'REJECTED']) status?: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class ReviewItemDto extends MyDesignSummaryDto {
  designer: DesignerSummaryDto;
  submittedAt: string | null;
  /** Sent again after a rejection */
  resubmitted: boolean;
}

export class ReviewQueueResponseDto {
  data: ReviewItemDto[];
  meta: PageMetaDto;
}

export class RejectBody {
  /** Shown to the designer */
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(1000) reason: string;
}
