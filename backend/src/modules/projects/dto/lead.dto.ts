import { Transform, Type } from 'class-transformer';
import { Equals, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { VN_PHONE_PATTERN, normalizePhone } from '../../../common/phone.js';
import { CodeLabelDto, PageMetaDto } from '../../posts/dto/post.dto.js';
import type { LeadNeed, LeadStatus } from '../landing.entities.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? value.trim() : value;

export const LEAD_NEEDS = ['BUY', 'RENT', 'ADVICE'] as const;
/** Statuses the owner sets: NEW, CONTACTED, CLOSED ("Bỏ qua") */
export const OWNER_LEAD_STATUSES = ['NEW', 'CONTACTED', 'CLOSED'] as const;

/** Consultation request on a live landing page (UC-PROJECT-04). No sign-in needed. */
export class CreateLeadBody {
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(100) fullName: string;
  @Transform(({ value }) => (typeof value === 'string' ? normalizePhone(value) : value))
  @Matches(VN_PHONE_PATTERN, { message: 'Số điện thoại không hợp lệ.' })
  phone: string;
  @IsIn(LEAD_NEEDS) need: LeadNeed;
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(500) message?: string | null;
  /** "Chủ trang được liên hệ lại với tôi" must be ticked */
  @Equals(true, { message: 'Cần đồng ý để chủ trang liên hệ lại.' }) consent: boolean;
  /** Hidden field: people leave it empty, bots fill it in */
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}

export class LeadsQuery {
  /** One landing page of mine; omit for all */
  @IsOptional() @IsUUID() landingPageId?: string;
  @IsOptional() @IsIn(OWNER_LEAD_STATUSES) status?: LeadStatus;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class LeadsExportQuery {
  @IsOptional() @IsUUID() landingPageId?: string;
}

/** Owner updates a lead: status and/or private note */
export class UpdateLeadBody {
  @IsOptional() @IsIn(OWNER_LEAD_STATUSES) status?: LeadStatus;
  @IsOptional() @Transform(emptyToNull) @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(1000) ownerNote?: string | null;
}

export class LeadPageRefDto {
  id: string;
  title: string;
  path: string;
}

export class LeadDto {
  id: string;
  fullName: string;
  phone: string;
  need: CodeLabelDto | null;
  message: string | null;
  status: CodeLabelDto;
  ownerNote: string | null;
  /** Times this person sent the form within 24 hours (merged) */
  submitCount: number;
  landingPage: LeadPageRefDto;
  createdAt: string;
  lastSubmittedAt: string;
}

export class LeadListResponseDto {
  data: LeadDto[];
  meta: PageMetaDto;
}

export class LeadResponseDto {
  data: LeadDto;
}

export class LeadSummaryDto {
  /** NEW leads on all my pages (account menu badge) */
  newCount: number;
}

export class LeadSummaryResponseDto {
  data: LeadSummaryDto;
}
