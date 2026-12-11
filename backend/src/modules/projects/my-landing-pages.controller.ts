import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ApiIdempotencyKey, IdempotencyKey } from '../../common/idempotency-key.js';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import type { UserEntity } from '../users/user.entities.js';
import { LeadListResponseDto, LeadResponseDto, LeadSummaryResponseDto, LeadsExportQuery, LeadsQuery, UpdateLeadBody } from './dto/lead.dto.js';
import {
  LandingActionResponseDto,
  LandingFeesResponseDto,
  LandingPageBody,
  LandingPostsQuery,
  MyLandingDetailResponseDto,
  MyLandingListResponseDto,
  MyProjectPostsResponseDto,
  ProjectPostVisibilityBody,
} from './dto/landing.dto.js';
import { LeadsService } from './leads.service.js';
import { MyLandingPagesService } from './my-landing-pages.service.js';

/** The signed-in user's landing pages and consultation requests (UC-PROJECT-02..04, UC-PROFILE-03). */
@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class MyLandingPagesController {
  constructor(
    private readonly pages: MyLandingPagesService,
    private readonly leads: LeadsService,
  ) {}

  @Get('landing-pages')
  @ApiOperation({ summary: 'Landing page của tôi, kèm lượt xem và số khách đăng ký' })
  async list(@CurrentUser() user: UserEntity): Promise<MyLandingListResponseDto> {
    return { data: await this.pages.list(user.id) };
  }

  @Get('landing-pages/fees')
  @ApiOperation({ summary: 'Phí xuất bản và gia hạn đang áp dụng cho từng loại trang (L10)' })
  async fees(): Promise<LandingFeesResponseDto> {
    return { data: await this.pages.feeList() };
  }

  @Post('landing-pages')
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Tạo trang nháp; tối đa 1 trang môi giới và 1 trang doanh nghiệp mỗi tài khoản (409 LANDING_KIND_LIMIT)' })
  async create(@CurrentUser() user: UserEntity, @Body() body: LandingPageBody): Promise<MyLandingDetailResponseDto> {
    return { data: await this.pages.create(user.id, body) };
  }

  @Get('landing-pages/:id')
  @ApiOperation({ summary: 'Trang của tôi để sửa' })
  async detail(@CurrentUser() user: UserEntity, @Param('id', ParseUUIDPipe) id: string): Promise<MyLandingDetailResponseDto> {
    return { data: await this.pages.detail(user.id, id) };
  }

  @Put('landing-pages/:id')
  @ApiOperation({ summary: 'Lưu nội dung (nháp hoặc đang hiển thị), không mất phí; trang đang hiển thị đổi ngay' })
  async update(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: LandingPageBody,
  ): Promise<MyLandingDetailResponseDto> {
    return { data: await this.pages.update(user.id, id, body) };
  }

  @Post('landing-pages/:id/publish')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Xuất bản trang nháp: trừ phí xuất bản của loại trang từ ví (khuyến mãi trước). Thiếu thông tin: 400 LANDING_INCOMPLETE; ' +
      'không đủ tiền: 402, trang vẫn là nháp. Gọi lại không trừ lần hai',
  })
  publish(@CurrentUser() user: UserEntity, @Param('id', ParseUUIDPipe) id: string): Promise<LandingActionResponseDto> {
    return this.pages.publish(user.id, id);
  }

  @Post('landing-pages/:id/renew')
  @HttpCode(200)
  @ApiIdempotencyKey()
  @ApiOperation({ summary: 'Gia hạn trang đang hiển thị hoặc đã hết hạn: cộng số ngày của phí gia hạn, trừ từ ví' })
  renew(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @IdempotencyKey() key: string,
  ): Promise<LandingActionResponseDto> {
    return this.pages.renew(user.id, id, key);
  }

  @Delete('landing-pages/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá trang (xoá mềm, trang công khai trả 410, không hoàn phí)' })
  async remove(@CurrentUser() user: UserEntity, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.pages.remove(user.id, id);
  }

  @Get('landing-pages/:id/posts')
  @ApiOperation({ summary: 'Tin người khác gắn vào dự án của tôi, kèm trạng thái ẩn khỏi trang dự án' })
  projectPosts(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: LandingPostsQuery,
  ): Promise<MyProjectPostsResponseDto> {
    return this.pages.projectPosts(user.id, id, query.page ?? 1, query.pageSize ?? 20);
  }

  @Put('landing-pages/:id/posts/:postPublicId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Ẩn hoặc hiện lại một tin trên trang dự án của tôi' })
  async setPostHidden(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('postPublicId', ParseIntPipe) postPublicId: number,
    @Body() body: ProjectPostVisibilityBody,
  ): Promise<void> {
    await this.pages.setProjectPostHidden(user.id, id, postPublicId, body.hidden);
  }

  @Get('leads')
  @ApiOperation({ summary: 'Khách đăng ký tư vấn trên các trang của tôi, mới gửi trước' })
  leadList(@CurrentUser() user: UserEntity, @Query() query: LeadsQuery): Promise<LeadListResponseDto> {
    return this.leads.list(user.id, query);
  }

  @Get('leads/summary')
  @ApiOperation({ summary: 'Số khách mới (hiện trên menu tài khoản)' })
  async leadSummary(@CurrentUser() user: UserEntity): Promise<LeadSummaryResponseDto> {
    return { data: { newCount: await this.leads.newCount(user.id) } };
  }

  @Get('leads/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="khach-dang-ky.csv"')
  @Header('Cache-Control', 'no-store')
  @ApiProduces('text/csv')
  @ApiOperation({ summary: 'Xuất CSV khách đăng ký (tối đa 10.000 dòng)' })
  exportCsv(@CurrentUser() user: UserEntity, @Query() query: LeadsExportQuery): Promise<string> {
    return this.leads.exportCsv(user.id, query.landingPageId);
  }

  @Patch('leads/:id')
  @ApiOperation({ summary: 'Đổi trạng thái xử lý (mới, đã liên hệ, bỏ qua) hoặc ghi chú riêng' })
  async updateLead(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateLeadBody,
  ): Promise<LeadResponseDto> {
    return { data: await this.leads.update(user.id, id, body) };
  }
}
