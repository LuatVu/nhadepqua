import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength, Max } from 'class-validator';
import { CodeLabelDto, PageMetaDto } from '../../posts/dto/post.dto.js';

export const REPORT_REASONS = ['COPYRIGHT', 'INAPPROPRIATE', 'WRONG_INFO', 'SCAM', 'OTHER'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_TARGET_TYPES = ['DESIGN', 'LANDING_PAGE'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];
/** Reasons offered per target (UC-DESIGN-13, landing pages: UC-PROJECT-01) */
export const REASONS_BY_TARGET: Record<ReportTargetType, readonly ReportReason[]> = {
  DESIGN: ['COPYRIGHT', 'INAPPROPRIATE', 'WRONG_INFO', 'OTHER'],
  LANDING_PAGE: ['WRONG_INFO', 'SCAM', 'COPYRIGHT', 'INAPPROPRIATE', 'OTHER'],
};

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class ReportReasonsQuery {
  @IsOptional() @IsIn(REPORT_TARGET_TYPES) targetType?: ReportTargetType;
}

export class CreateReportBody {
  /** DESIGN (UC-DESIGN-13) or LANDING_PAGE (project, agent, business page) */
  @IsIn(REPORT_TARGET_TYPES) targetType: ReportTargetType;
  @Type(() => Number) @IsInt() @Min(1) targetPublicId: number;
  /** One of GET /reports/reasons?targetType= */
  @IsIn(REPORT_REASONS) reason: ReportReason;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) detail?: string | null;
}

export class ReportReasonsResponseDto {
  data: CodeLabelDto[];
}

export class ReportTargetDto {
  type: string;
  id: string;
  publicId: number;
  title: string;
  path: string;
  /** Current status: design APPROVED, REJECTED...; landing page PUBLISHED, EXPIRED, REMOVED... */
  status: string;
}

export class AdminReportDto {
  id: string;
  target: ReportTargetDto;
  reason: CodeLabelDto;
  detail: string | null;
  reporterName: string | null;
  /** OPEN, RESOLVED, DISMISSED */
  status: string;
  resolutionNote: string | null;
  createdAt: string;
  handledAt: string | null;
  /** Other open reports on the same target */
  openReportsOnTarget: number;
}

export class AdminReportListResponseDto {
  data: AdminReportDto[];
  meta: PageMetaDto;
}

export class AdminReportsQuery {
  @IsOptional() @IsIn(['OPEN', 'RESOLVED', 'DISMISSED']) status?: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  /** Omit for every target */
  @IsOptional() @IsIn(REPORT_TARGET_TYPES) targetType?: ReportTargetType;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class ResolveReportBody {
  /**
   * TAKE_DOWN: a design is rejected with the note as the reason; a landing page is removed
   * (the owner sees the note, nothing is refunded, L11). DISMISS closes the report.
   */
  @IsIn(['TAKE_DOWN', 'DISMISS']) action: 'TAKE_DOWN' | 'DISMISS';
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(1000) note: string;
}
