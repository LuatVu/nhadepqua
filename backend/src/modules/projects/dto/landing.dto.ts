import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { VN_PHONE_PATTERN, normalizePhone } from '../../../common/phone.js';
import { PaymentInfoDto } from '../../my-posts/dto/my-post.dto.js';
import { CodeLabelDto, PageMetaDto, PlaceRefDto } from '../../posts/dto/post.dto.js';
import {
  AMENITY_ICONS,
  type AmenityIcon,
  LANDING_KINDS,
  type LandingKind,
  MAX_AMENITIES,
  MAX_GALLERY_IMAGES,
  MAX_SECTIONS,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  PROJECT_STATUSES,
  type ProjectStatus,
  SECTION_BACKGROUNDS,
  SECTION_TYPES,
  type SectionBackground,
  type SectionType,
} from '../landing-rules.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? value.trim() : value;
const phone = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  return value.trim() === '' ? null : normalizePhone(value);
};

// ---------------------------------------------------------------- editor input

export class GalleryImageBody {
  @IsUUID() uploadId: string;
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(200) caption?: string | null;
}

export class AmenityBody {
  @IsIn(AMENITY_ICONS) icon: AmenityIcon;
  @Transform(trim) @IsString() @MaxLength(80) label: string;
}

/** One block. Only the fields of its type are read (UC-PROJECT-02, L3). */
export class LandingSectionBody {
  @IsIn(SECTION_TYPES) type: SectionType;
  @IsOptional() @IsIn(SECTION_BACKGROUNDS) background?: SectionBackground;
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(150) title?: string | null;
  /** TEXT, TEXT_IMAGE: limited Markdown (## heading, - list, **bold**, [text](/path or https://)) */
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(5000) body?: string | null;
  /** IMAGE, TEXT_IMAGE: a LANDING_IMAGE upload */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() imageUploadId?: string | null;
  /** TEXT_IMAGE: image on the right (default) or left */
  @IsOptional() @IsBoolean() imageRight?: boolean;
  /** IMAGE */
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(200) caption?: string | null;
  /** GALLERY: 2-12 images */
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_GALLERY_IMAGES) @ValidateNested({ each: true }) @Type(() => GalleryImageBody)
  images?: GalleryImageBody[];
  /** AMENITIES */
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_AMENITIES) @ValidateNested({ each: true }) @Type(() => AmenityBody)
  items?: AmenityBody[];
  /** PRICE_TABLE: up to 6 columns */
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_TABLE_COLUMNS) @IsString({ each: true }) @MaxLength(60, { each: true })
  columns?: string[];
  /** PRICE_TABLE: up to 30 rows, as many cells as columns */
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_TABLE_ROWS) @IsArray({ each: true })
  @IsString({ each: true }) @MaxLength(200, { each: true })
  rows?: string[][];
  /** VIDEO: youtube.com or youtu.be link */
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(300) videoUrl?: string | null;
}

/**
 * Create or save a landing page (draft or live; editing is free). Fields needed to publish
 * are checked at publish time (LANDING_INCOMPLETE), so a draft can be saved half done.
 */
export class LandingPageBody {
  /** Cannot change after the first publish */
  @IsIn(LANDING_KINDS) kind: LandingKind;
  /** Project, agent or business name */
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(150) title: string;
  /** Up to 300 characters, used as meta description and on cards */
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(300) summary?: string | null;
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(10) provinceCode?: string | null;
  /** Must belong to provinceCode */
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(10) wardCode?: string | null;
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(200) address?: string | null;
  @IsOptional() @Transform(phone) @ValidateIf((_, v) => v !== null) @Matches(VN_PHONE_PATTERN, { message: 'Số điện thoại không hợp lệ.' })
  contactPhone?: string | null;
  @IsOptional() @Transform(phone) @ValidateIf((_, v) => v !== null) @Matches(VN_PHONE_PATTERN, { message: 'Số Zalo không hợp lệ.' })
  zaloPhone?: string | null;
  /** Map point (pin dragged in the editor); send both or neither */
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsLatitude() latitude?: number | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsLongitude() longitude?: number | null;
  /** A Google Maps link instead of the point: the server reads the point from it */
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(2000) mapLink?: string | null;
  /** LANDING_IMAGE upload; required to publish */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() coverUploadId?: string | null;
  /** Agent photo or business logo (LANDING_IMAGE) */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() avatarUploadId?: string | null;
  /** PROJECT only */
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(150) investor?: string | null;
  /** PROJECT only: property type codes (GET /catalog) */
  @IsOptional() @IsArray() @ArrayMaxSize(6) @IsString({ each: true }) @MaxLength(40, { each: true }) propertyTypes?: string[];
  /** PROJECT only, e.g. "12 ha · 1.200 căn" */
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(100) scale?: string | null;
  /** PROJECT only, VND */
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000_000_000_000) priceFrom?: number | null;
  /** PROJECT only */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn(PROJECT_STATUSES) projectStatus?: ProjectStatus | null;
  @IsArray() @ArrayMaxSize(MAX_SECTIONS) @ValidateNested({ each: true }) @Type(() => LandingSectionBody)
  sections: LandingSectionBody[];
}

// ---------------------------------------------------------------- output

export class SectionImageDto {
  url: string;
  width: number | null;
  height: number | null;
  caption: string | null;
  /** Owner views only: the upload to send back when saving */
  uploadId: string | null;
}

export class AmenityDto {
  icon: string;
  label: string;
}

export class LandingSectionDto {
  type: SectionType;
  background: SectionBackground;
  title: string | null;
  body: string | null;
  image: SectionImageDto | null;
  imageRight: boolean;
  images: SectionImageDto[];
  items: AmenityDto[];
  columns: string[];
  rows: string[][];
  /** YouTube video id (embed at youtube-nocookie.com/embed/{id}) */
  videoId: string | null;
}

export class MapPointDto {
  latitude: number;
  longitude: number;
}

export class ProjectFactsDto {
  investor: string | null;
  propertyTypes: CodeLabelDto[];
  scale: string | null;
  /** VND */
  priceFrom: number | null;
  status: CodeLabelDto | null;
}

/** A landing page on lists and cards */
export class LandingCardDto {
  publicId: number;
  kind: CodeLabelDto;
  path: string;
  title: string;
  summary: string | null;
  coverUrl: string | null;
  avatarUrl: string | null;
  province: PlaceRefDto | null;
  ward: PlaceRefDto | null;
  /** PROJECT only */
  project: ProjectFactsDto | null;
  publishedAt: string | null;
}

/** Public page /{slug}-da|mg|dn{id} (UC-PROJECT-01, UC-PROFILE-03) */
export class LandingPageDto extends LandingCardDto {
  /** PUBLISHED, or EXPIRED (still shown with a notice, noindex, L8) */
  status: string;
  address: string | null;
  contactPhone: string | null;
  zaloPhone: string | null;
  point: MapPointDto | null;
  sections: LandingSectionDto[];
  /** Visible posts shown on the page: attached to the project, or the owner's posts for agent/business pages */
  postCount: number;
  /** BUSINESS_PAGE: the owner's live projects */
  projects: LandingCardDto[];
  updatedAt: string;
}

export class LandingPageResponseDto {
  data: LandingPageDto;
}

export class LandingListResponseDto {
  data: LandingCardDto[];
  meta: PageMetaDto;
}

export class LandingSearchQuery {
  @IsIn(LANDING_KINDS) kind: LandingKind;
  @IsOptional() @IsString() @MaxLength(10) provinceCode?: string;
  /** PROJECT: property type code */
  @IsOptional() @IsString() @MaxLength(40) propertyType?: string;
  /** PROJECT */
  @IsOptional() @IsIn(PROJECT_STATUSES) projectStatus?: ProjectStatus;
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(48) pageSize?: number;
}

export class LandingParams {
  @IsIn(LANDING_KINDS) kind: LandingKind;
  @Type(() => Number) @IsInt() @Min(1) publicId: number;
}

export class FeaturedProjectsQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) limit?: number;
}

export class FeaturedProjectsResponseDto extends LandingListResponseDto {}

export class LandingPostsQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(48) pageSize?: number;
}

/** "Thuộc dự án" field of the post form (UC-POST-10) */
export class ProjectOptionsQuery {
  @IsString() @MaxLength(10) provinceCode: string;
  @IsOptional() @IsString() @MaxLength(200) q?: string;
}

export class ProjectOptionDto {
  publicId: number;
  title: string;
  /** "Hồng Hà, Hà Nội · Chủ đầu tư" */
  place: string;
  coverUrl: string | null;
}

export class ProjectOptionsResponseDto {
  data: ProjectOptionDto[];
}

export class LandingProvincesQuery {
  @IsIn(LANDING_KINDS) kind: LandingKind;
}

export class LandingProvinceDto {
  code: string;
  name: string;
  slug: string;
  /** Live pages of the kind in this province */
  total: number;
}

export class LandingProvincesResponseDto {
  /** Only provinces with at least one live page, in catalog order */
  data: LandingProvinceDto[];
}

/** Counts per listing page for the sitemap and the noindex threshold (L6) */
export class LandingListingCountDto {
  kind: LandingKind;
  provinceCode: string | null;
  total: number;
  lastPublishedAt: string;
}

// ---------------------------------------------------------------- owner

export class LandingStatusDto extends CodeLabelDto {}

export class LandingImageRefDto {
  uploadId: string | null;
  url: string;
}

export class MyLandingSummaryDto {
  id: string;
  publicId: number;
  kind: CodeLabelDto;
  path: string;
  title: string;
  /** DRAFT, PUBLISHED, EXPIRED (time ran out) or REMOVED (taken down for a violation) */
  status: LandingStatusDto;
  coverUrl: string | null;
  viewCount: number;
  leadCount: number;
  newLeadCount: number;
  /** Set when REMOVED */
  removalNote: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  updatedAt: string;
}

export class MyLandingListResponseDto {
  data: MyLandingSummaryDto[];
}

export class MyLandingDetailDto {
  id: string;
  publicId: number;
  path: string;
  kind: LandingKind;
  /** false once published: the kind is fixed */
  kindEditable: boolean;
  status: LandingStatusDto;
  title: string;
  summary: string | null;
  provinceCode: string | null;
  wardCode: string | null;
  address: string | null;
  contactPhone: string | null;
  zaloPhone: string | null;
  point: MapPointDto | null;
  cover: LandingImageRefDto | null;
  avatar: LandingImageRefDto | null;
  investor: string | null;
  propertyTypes: string[];
  scale: string | null;
  priceFrom: number | null;
  projectStatus: ProjectStatus | null;
  sections: LandingSectionDto[];
  /** Fields still missing to publish */
  missingToPublish: string[];
  removalNote: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  updatedAt: string;
}

export class MyLandingDetailResponseDto {
  data: MyLandingDetailDto;
}

export class LandingActionResponseDto {
  data: MyLandingDetailDto;
  payment: PaymentInfoDto;
}

export class LandingFeeDto {
  kind: CodeLabelDto;
  /** VND */
  publishAmount: number | null;
  publishDays: number | null;
  renewAmount: number | null;
  renewDays: number | null;
}

export class LandingFeesResponseDto {
  data: LandingFeeDto[];
}

export class MyProjectPostDto {
  publicId: number;
  path: string;
  title: string;
  ownerName: string;
  /** true: hidden from this project's page by its owner */
  hidden: boolean;
  publishedAt: string | null;
}

export class MyProjectPostsResponseDto {
  data: MyProjectPostDto[];
  meta: PageMetaDto;
}

export class ProjectPostVisibilityBody {
  @IsBoolean() hidden: boolean;
}
