import { Public } from '@nestjs/authentication';
import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import { PostListResponseDto } from '../posts/dto/post.dto.js';
import { CreateLeadBody } from './dto/lead.dto.js';
import {
  FeaturedProjectsQuery,
  FeaturedProjectsResponseDto,
  LandingListResponseDto,
  LandingParams,
  LandingPageResponseDto,
  LandingPostsQuery,
  LandingProvincesQuery,
  LandingProvincesResponseDto,
  LandingSearchQuery,
  ProjectOptionsQuery,
  ProjectOptionsResponseDto,
} from './dto/landing.dto.js';
import { LandingPagesService } from './landing-pages.service.js';
import { LeadsService } from './leads.service.js';

/** Public landing pages: project, agent and business pages (UC-PROJECT-01, 04, UC-PROFILE-03). */
@ApiTags('landing-pages')
@Public()
@Controller()
export class LandingPagesController {
  constructor(
    private readonly pages: LandingPagesService,
    private readonly leads: LeadsService,
  ) {}

  @Get('landing-pages')
  @ApiOperation({ summary: 'Trang đang hiển thị của một loại, lọc theo tỉnh, loại hình, tình trạng, tên; mới xuất bản trước (L6)' })
  search(@Query() query: LandingSearchQuery): Promise<LandingListResponseDto> {
    return this.pages.search(query);
  }

  @Get('landing-pages/provinces')
  @ApiOperation({ summary: 'Tỉnh có trang đang hiển thị của một loại, kèm số trang (link theo tỉnh trên trang danh sách, L6)' })
  async provinces(@Query() query: LandingProvincesQuery): Promise<LandingProvincesResponseDto> {
    return { data: await this.pages.provinces(query.kind) };
  }

  @Get('landing-pages/:kind/:publicId')
  @ApiOperation({ summary: 'Chi tiết trang (đang hiển thị hoặc đã hết hạn); nháp, bị gỡ, chủ bị khoá: 404' })
  async detail(@Param() params: LandingParams): Promise<LandingPageResponseDto> {
    return { data: await this.pages.detail(params.kind, params.publicId) };
  }

  @Get('landing-pages/:kind/:publicId/posts')
  @ApiOperation({ summary: 'Tin trên trang: tin gắn vào dự án (trừ tin chủ dự án ẩn), hoặc tin của chủ trang môi giới/doanh nghiệp' })
  posts(@Param() params: LandingParams, @Query() query: LandingPostsQuery): Promise<PostListResponseDto> {
    return this.pages.pagePosts(params.kind, params.publicId, query.page ?? 1, query.pageSize ?? 12);
  }

  @Post('landing-pages/:kind/:publicId/views')
  @HttpCode(204)
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Đếm một lượt xem trang đang hiển thị (web gọi sau khi trang tải xong)' })
  async view(@Param() params: LandingParams): Promise<void> {
    await this.pages.countView(params.kind, params.publicId);
  }

  @Post('landing-pages/:kind/:publicId/leads')
  @HttpCode(204)
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60 * 60_000 } })
  @ApiOperation({
    summary: 'Khách đăng ký tư vấn (UC-PROJECT-04), không cần đăng nhập',
    description:
      'Chỉ nhận khi trang đang hiển thị. Tối đa 5 lần/giờ mỗi IP; cùng SĐT trên cùng trang trong 24 giờ được gộp, quá 3 lần: 429. ' +
      'Khách mới: gửi email cho chủ trang.',
  })
  async lead(@Param() params: LandingParams, @Body() body: CreateLeadBody): Promise<void> {
    await this.leads.create(params.kind, params.publicId, body);
  }

  @Get('projects/options')
  @ApiOperation({ summary: 'Dự án đang hiển thị trong một tỉnh, cho ô "Thuộc dự án" của form đăng tin (UC-POST-10)' })
  async projectOptions(@Query() query: ProjectOptionsQuery): Promise<ProjectOptionsResponseDto> {
    return { data: await this.pages.projectOptions(query.provinceCode, query.q) };
  }

  @Get('projects/featured')
  @ApiOperation({ summary: 'Dự án mới xuất bản có ảnh bìa (khối "Dự án nổi bật" trang chủ)' })
  async featured(@Query() query: FeaturedProjectsQuery): Promise<FeaturedProjectsResponseDto> {
    const data = await this.pages.featuredProjects(query.limit ?? 6);
    return { data, meta: { page: 1, pageSize: data.length, total: data.length } };
  }
}
