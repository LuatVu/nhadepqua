import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { VN_PHONE_PATTERN, normalizePhone } from '../../../common/phone.js';
import { CodeLabelDto, PageMetaDto } from '../../posts/dto/post.dto.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const phone = ({ value }: { value: unknown }) => (typeof value === 'string' ? normalizePhone(value) : value);

export class ProfilePhotoDto {
  id: string;
  url: string;
  width: number;
  height: number;
  caption: string | null;
}

export class DesignerProvinceDto {
  code: string;
  name: string;
}

export class HouseTypeCountDto extends CodeLabelDto {
  count: number;
}

/** Public designer page /{slug}-tk{id} (UC-DESIGN-07): introduction, contacts, team photos. */
export class DesignerProfileDto {
  publicId: number;
  path: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  verified: boolean;
  contactPhone: string | null;
  zaloPhone: string | null;
  contactEmail: string | null;
  website: string | null;
  offices: string[];
  workingHours: string | null;
  foundedYear: number | null;
  teamSize: number | null;
  serviceProvinces: DesignerProvinceDto[];
  gallery: ProfilePhotoDto[];
  designCount: number;
  downloadCount: number;
  /** Approved designs per house type, for the filter chips */
  houseTypeCounts: HouseTypeCountDto[];
  updatedAt: string;
}

export class DesignerProfileResponseDto {
  data: DesignerProfileDto;
}

/** PATCH /me/designer-profile. Send null to clear a field. */
export class UpdateDesignerProfileBody {
  @IsOptional() @Transform(trim) @IsString() @MinLength(2) @MaxLength(120) displayName?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Transform(trim) @IsString() @MaxLength(5000) bio?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Transform(phone) @Matches(VN_PHONE_PATTERN, { message: 'Số điện thoại không hợp lệ.' })
  contactPhone?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Transform(phone) @Matches(VN_PHONE_PATTERN, { message: 'Số Zalo không hợp lệ.' })
  zaloPhone?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Transform(trim) @IsEmail({}, { message: 'Email không hợp lệ.' }) @MaxLength(200)
  contactEmail?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Transform(trim) @IsUrl({ protocols: ['https', 'http'], require_protocol: true }) @MaxLength(300)
  website?: string | null;
  /** Office addresses, one per line on the form */
  @IsOptional() @Transform(({ value }) => (Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim() : v)).filter(Boolean) : value))
  @IsString({ each: true }) @MaxLength(300, { each: true }) @ArrayMaxSize(5)
  offices?: string[];
  @IsOptional() @ValidateIf((_, v) => v !== null) @Transform(trim) @IsString() @MaxLength(120) workingHours?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(1900) @Max(2100) foundedYear?: number | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(1) @Max(10000) teamSize?: number | null;
  @IsOptional() @IsString({ each: true }) @ArrayMaxSize(34) serviceProvinceCodes?: string[];
  /** Upload with purpose AVATAR; null removes the profile picture */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() avatarUploadId?: string | null;
  /** Upload with purpose PROFILE_COVER; null removes the cover */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() coverUploadId?: string | null;
}

export class AddProfilePhotoBody {
  /** Upload with purpose PROFILE_GALLERY */
  @IsUUID() uploadId: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) caption?: string | null;
}

export class ProfilePhotoResponseDto {
  data: ProfilePhotoDto;
}

export const DESIGNER_SORTS = ['designs', 'newest'] as const;
export type DesignerSort = (typeof DESIGNER_SORTS)[number];

export class DesignerSearchQuery {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(100) q?: string;
  /** designs (most designs, default) or newest (joined most recently) */
  @IsOptional() @IsIn(DESIGNER_SORTS) sort?: DesignerSort;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) pageSize?: number;
}

export class DesignerCardDto {
  publicId: number;
  path: string;
  displayName: string;
  avatarUrl: string | null;
  verified: boolean;
  /** First service province, if any */
  provinceName: string | null;
  designCount: number;
  /** Up to two house types with the most designs */
  houseTypes: string[];
  /** Cover images of up to three newest designs */
  previewUrls: string[];
}

export class DesignerListResponseDto {
  data: DesignerCardDto[];
  meta: PageMetaDto;
}
