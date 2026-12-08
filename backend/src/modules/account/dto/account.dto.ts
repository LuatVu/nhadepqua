import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { VN_PHONE_PATTERN, normalizePhone } from '../../../common/phone.js';

/** The signed-in user (UC-PROFILE-01). */
export class MeDto {
  id: string;
  displayName: string;
  /** null when no provider gave a verified email */
  email: string | null;
  /** Contact phone shown on new posts by default */
  phone: string | null;
  avatarUrl: string | null;
  createdAt: string;
  /** ADMIN, MODERATOR, DESIGNER: decides which menus the client shows; the API checks again */
  roles: string[];
}

export class MeResponseDto {
  data: MeDto;
}

export class IdentityDto {
  /** GOOGLE | FACEBOOK | APPLE | DEV */
  provider: string;
  /** Email the provider gave (may be an Apple relay address) */
  email: string | null;
  createdAt: string;
  lastUsedAt: string | null;
}

export class IdentityListResponseDto {
  data: IdentityDto[];
}

/** PATCH /me. Send null to clear phone or avatar. */
export class UpdateMeBody {
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  @MaxLength(100)
  displayName?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Transform(({ value }) => (typeof value === 'string' ? normalizePhone(value) : value))
  @Matches(VN_PHONE_PATTERN, { message: 'Số điện thoại không hợp lệ.' })
  phone?: string | null;

  /** Upload id (purpose AVATAR) completed with POST /uploads/:id/complete */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  avatarUploadId?: string | null;
}
