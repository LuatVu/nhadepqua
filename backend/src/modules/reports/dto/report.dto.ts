import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength, Max } from 'class-validator';
import { CodeLabelDto, PageMetaDto } from '../../posts/dto/post.dto.js';

export const DESIGN_REPORT_REASONS = ['COPYRIGHT', 'INAPPROPRIATE', 'WRONG_INFO', 'OTHER'] as const;
export type DesignReportReason = (typeof DESIGN_REPORT_REASONS)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateReportBody {
  /** Only designs for now (UC-DESIGN-13) */
  @IsIn(['DESIGN']) targetType: 'DESIGN';
  @Type(() => Number) @IsInt() @Min(1) targetPublicId: number;
  @IsIn(DESIGN_REPORT_REASONS) reason: DesignReportReason;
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
  /** Current status of the design (APPROVED, REJECTED...) */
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
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class ResolveReportBody {
  /** TAKE_DOWN rejects the design with the note as the reason; DISMISS closes the report */
  @IsIn(['TAKE_DOWN', 'DISMISS']) action: 'TAKE_DOWN' | 'DISMISS';
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(1000) note: string;
}
