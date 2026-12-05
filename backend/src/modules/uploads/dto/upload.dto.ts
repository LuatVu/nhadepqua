import { Type } from 'class-transformer';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import { IMAGE_MIME_TYPES, type ImageMimeType } from '../image-check.js';
import { MAX_IMAGE_BYTES } from '../uploads.constants.js';

export class CreateUploadBody {
  @IsIn(['POST_IMAGE', 'AVATAR']) purpose: 'POST_IMAGE' | 'AVATAR';
  /** image/jpeg, image/png or image/webp (SVG is never accepted) */
  @IsIn(IMAGE_MIME_TYPES) mimeType: ImageMimeType;
  /** Bytes, at most 10 MB */
  @Type(() => Number) @IsInt() @Min(1) @Max(MAX_IMAGE_BYTES) sizeBytes: number;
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
  url: string;
  width: number;
  height: number;
}

export class UploadResponseDto {
  data: UploadDto;
}
