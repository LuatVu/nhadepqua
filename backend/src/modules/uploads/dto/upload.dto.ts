import { Type } from 'class-transformer';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import { IMAGE_MIME_TYPES } from '../image-check.js';
import { PDF_MIME_TYPE, UPLOAD_PURPOSES, type UploadPurpose } from '../upload-purposes.js';

export class CreateUploadBody {
  /** DESIGN_* and PROFILE_* need the DESIGNER role, PRODUCT_IMAGE the ADMIN role */
  @IsIn(UPLOAD_PURPOSES) purpose: UploadPurpose;
  /** image/jpeg, image/png or image/webp; application/pdf only for DESIGN_DRAWING (SVG is never accepted) */
  @IsIn([...IMAGE_MIME_TYPES, PDF_MIME_TYPE]) mimeType: string;
  /** Bytes: 10 MB for images, 25 MB for renders, 50 MB for drawings */
  @Type(() => Number) @IsInt() @Min(1) @Max(50 * 1024 * 1024) sizeBytes: number;
}

export class CreatedUploadDto {
  id: string;
  /** PUT the file here, with the Content-Type header below, before expiresAt */
  uploadUrl: string;
  headers: Record<string, string>;
  expiresAt: string;
}

export class CreatedUploadResponseDto {
  data: CreatedUploadDto;
}

export class UploadDto {
  id: string;
  /** Public URL; null for files kept private (drawings) */
  url: string | null;
  mimeType: string;
  sizeBytes: number;
  /** null for PDF */
  width: number | null;
  height: number | null;
}

export class UploadResponseDto {
  data: UploadDto;
}
