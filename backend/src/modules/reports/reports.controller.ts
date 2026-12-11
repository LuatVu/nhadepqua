import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { Roles, RolesGuard } from '../../common/roles.guard.js';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import type { UserEntity } from '../users/user.entities.js';
import {
  AdminReportListResponseDto,
  AdminReportsQuery,
  CreateReportBody,
  DESIGN_REPORT_REASONS,
  ReportReasonsResponseDto,
  ResolveReportBody,
} from './dto/report.dto.js';
import { REPORT_REASON_LABELS, ReportsService } from './reports.service.js';

@ApiTags('reports')
@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Public()
  @Get('reports/reasons')
  @ApiOperation({ summary: 'Lý do báo cáo vi phạm mẫu nhà' })
  reasons(): ReportReasonsResponseDto {
    return { data: DESIGN_REPORT_REASONS.map((code) => ({ code, label: REPORT_REASON_LABELS[code] })) };
  }

  @Post('reports')
  @HttpCode(204)
  @ApiBearerAuth()
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  @ApiOperation({ summary: 'Báo cáo vi phạm bản quyền / nội dung của mẫu nhà (UC-DESIGN-13). Cần đăng nhập' })
  async create(@CurrentUser() user: UserEntity, @Body() body: CreateReportBody): Promise<void> {
    await this.reports.create(user.id, body);
  }

  @Get('admin/reports')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @ApiTags('admin')
  @ApiOperation({ summary: 'Báo cáo vi phạm mẫu nhà, đang mở cũ trước' })
  list(@Query() query: AdminReportsQuery): Promise<AdminReportListResponseDto> {
    return this.reports.list(query);
  }

  @Post('admin/reports/:id/resolve')
  @HttpCode(204)
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'MODERATOR')
  @ApiTags('admin')
  @ApiOperation({ summary: 'Xử lý báo cáo: gỡ mẫu (từ chối kèm ghi chú, đóng mọi báo cáo của mẫu) hoặc bỏ qua' })
  async resolve(@CurrentUser() user: UserEntity, @Param('id', ParseUUIDPipe) id: string, @Body() body: ResolveReportBody): Promise<void> {
    await this.reports.resolve(user.id, id, body);
  }
}
