import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AppException } from '../../common/exceptions/app.exception.js';
import { Roles, RolesGuard } from '../../common/roles.guard.js';
import { RolesService } from '../users/roles.service.js';
import type { UserEntity } from '../users/user.entities.js';
import { AdminCatalogService } from './admin-catalog.service.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { AdminHeroService, HERO_MAX_SHOWN } from './admin-hero.service.js';
import { AdminSeoService } from './admin-seo.service.js';
import {
  AdminHeroSlideListResponseDto,
  AdminHeroSlideResponseDto,
  CATALOG_KINDS,
  type CatalogKind,
  CatalogItemListResponseDto,
  CatalogOrderBody,
  CreateCatalogItemBody,
  CreateHeroSlideBody,
  HeroOrderBody,
  SeoPageBody,
  SeoPageListResponseDto,
  SeoPageResponseDto,
  SeoPagesQuery,
  SeoPathQuery,
  SeoRedirectBody,
  SeoRedirectListResponseDto,
  SeoRedirectPathQuery,
  SeoRedirectResponseDto,
  UpdateCatalogItemBody,
  UpdateHeroSlideBody,
} from './dto/admin-content.dto.js';
import { DashboardQuery, DashboardResponseDto } from './dto/admin-dashboard.dto.js';

const kindOf = (value: string): CatalogKind => {
  if (!(CATALOG_KINDS as readonly string[]).includes(value)) {
    throw new AppException('CATALOG_NOT_FOUND', 'Không có danh mục này.', 404);
  }
  return value as CatalogKind;
};

/**
 * Content screens open to administrators and moderators (A7): dashboard (money for
 * administrators only), catalogs (UC-ADMIN-08), hero slides (UC-ADMIN-09), SEO (UC-ADMIN-06).
 */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(RolesGuard)
@Roles('ADMIN', 'MODERATOR')
export class AdminContentController {
  constructor(
    private readonly dashboard: AdminDashboardService,
    private readonly catalogs: AdminCatalogService,
    private readonly hero: AdminHeroService,
    private readonly seo: AdminSeoService,
    private readonly roles: RolesService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Số liệu theo khoảng ngày, so với kỳ trước; số tiền chỉ trả cho quản trị viên' })
  async getDashboard(@CurrentUser() actor: UserEntity, @Query() query: DashboardQuery): Promise<DashboardResponseDto> {
    const includeMoney = await this.roles.hasAny(actor.id, ['ADMIN']);
    return { data: await this.dashboard.get(query.from, query.to, includeMoney) };
  }

  @Get('catalogs/:kind')
  @ApiParam({ name: 'kind', enum: CATALOG_KINDS })
  @ApiOperation({ summary: 'Mục của một danh mục, kể cả mục đã tắt, kèm số đối tượng đang dùng' })
  async catalog(@Param('kind') kind: string): Promise<CatalogItemListResponseDto> {
    const k = kindOf(kind);
    return { kind: k, data: await this.catalogs.list(k) };
  }

  @Post('catalogs/:kind')
  @ApiParam({ name: 'kind', enum: CATALOG_KINDS })
  @ApiOperation({ summary: 'Thêm mục; đường dẫn kiểm tra trùng với mọi trang danh sách, cố định sau khi tạo' })
  async createItem(@CurrentUser() actor: UserEntity, @Param('kind') kind: string, @Body() body: CreateCatalogItemBody): Promise<CatalogItemListResponseDto> {
    const k = kindOf(kind);
    return { kind: k, data: await this.catalogs.create(actor.id, k, body) };
  }

  @Patch('catalogs/:kind/:code')
  @ApiParam({ name: 'kind', enum: CATALOG_KINDS })
  @ApiOperation({ summary: 'Sửa nhãn, bật/tắt một mục' })
  async updateItem(
    @CurrentUser() actor: UserEntity,
    @Param('kind') kind: string,
    @Param('code') code: string,
    @Body() body: UpdateCatalogItemBody,
  ): Promise<CatalogItemListResponseDto> {
    const k = kindOf(kind);
    return { kind: k, data: await this.catalogs.update(actor.id, k, code, body) };
  }

  @Put('catalogs/:kind/order')
  @ApiParam({ name: 'kind', enum: CATALOG_KINDS })
  @ApiOperation({ summary: 'Sắp xếp lại cả danh mục' })
  async reorderItems(@CurrentUser() actor: UserEntity, @Param('kind') kind: string, @Body() body: CatalogOrderBody): Promise<CatalogItemListResponseDto> {
    const k = kindOf(kind);
    return { kind: k, data: await this.catalogs.reorder(actor.id, k, body.codes) };
  }

  @Delete('catalogs/:kind/:code')
  @ApiParam({ name: 'kind', enum: CATALOG_KINDS })
  @ApiOperation({ summary: 'Xoá mục chưa từng được dùng; mục đang dùng chỉ tắt được' })
  async deleteItem(@CurrentUser() actor: UserEntity, @Param('kind') kind: string, @Param('code') code: string): Promise<CatalogItemListResponseDto> {
    const k = kindOf(kind);
    return { kind: k, data: await this.catalogs.remove(actor.id, k, code) };
  }

  @Get('hero-slides')
  @ApiOperation({ summary: 'Mọi ảnh nền trang chủ theo thứ tự, kể cả ảnh đã tắt' })
  async heroSlides(): Promise<AdminHeroSlideListResponseDto> {
    return { data: await this.hero.list(), maxShown: HERO_MAX_SHOWN };
  }

  @Post('hero-slides')
  @ApiOperation({ summary: 'Thêm ảnh nền (ảnh tải lên rộng từ 1280 px, hoặc đường dẫn https), xác nhận quyền sử dụng' })
  async createSlide(@CurrentUser() actor: UserEntity, @Body() body: CreateHeroSlideBody): Promise<AdminHeroSlideResponseDto> {
    return { data: await this.hero.create(actor.id, body) };
  }

  @Put('hero-slides/order')
  @ApiOperation({ summary: 'Sắp xếp lại ảnh nền' })
  async reorderSlides(@CurrentUser() actor: UserEntity, @Body() body: HeroOrderBody): Promise<AdminHeroSlideListResponseDto> {
    return { data: await this.hero.reorder(actor.id, body.ids), maxShown: HERO_MAX_SHOWN };
  }

  @Put('hero-slides/:id')
  @ApiOperation({ summary: 'Sửa ảnh nền' })
  async updateSlide(
    @CurrentUser() actor: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateHeroSlideBody,
  ): Promise<AdminHeroSlideResponseDto> {
    return { data: await this.hero.update(actor.id, id, body) };
  }

  @Delete('hero-slides/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá ảnh nền' })
  async deleteSlide(@CurrentUser() actor: UserEntity, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.hero.remove(actor.id, id);
  }

  @Get('seo/pages')
  @ApiOperation({ summary: 'Trang danh sách đã có tiêu đề, mô tả hoặc đoạn giới thiệu riêng' })
  seoPages(@Query() query: SeoPagesQuery): Promise<SeoPageListResponseDto> {
    return this.seo.listPages(query.q, query.page ?? 1);
  }

  @Get('seo/page')
  @ApiOperation({ summary: 'Nội dung SEO của một trang danh sách (tự động và riêng); 422 nếu không phải trang danh sách' })
  async seoPage(@Query() query: SeoPathQuery): Promise<SeoPageResponseDto> {
    return { data: await this.seo.getPage(query.path) };
  }

  @Put('seo/page')
  @ApiOperation({ summary: 'Lưu nội dung riêng; để trống tất cả thì trang quay về nội dung tự động' })
  async saveSeoPage(@CurrentUser() actor: UserEntity, @Body() body: SeoPageBody): Promise<SeoPageResponseDto> {
    return { data: await this.seo.savePage(actor.id, body) };
  }

  @Delete('seo/page')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá nội dung riêng của một trang' })
  async deleteSeoPage(@CurrentUser() actor: UserEntity, @Query() query: SeoPathQuery): Promise<void> {
    await this.seo.deletePage(actor.id, query.path);
  }

  @Get('seo/redirects')
  @ApiOperation({ summary: 'Chuyển hướng 301/308 và đường dẫn đã gỡ (410), kèm số lượt' })
  redirects(@Query() query: SeoPagesQuery): Promise<SeoRedirectListResponseDto> {
    return this.seo.listRedirects(query.q, query.page ?? 1);
  }

  @Put('seo/redirects')
  @ApiOperation({ summary: 'Thêm hoặc sửa chuyển hướng; đường dẫn cũ không được là trang đang hoạt động, không tạo vòng lặp' })
  async saveRedirect(@CurrentUser() actor: UserEntity, @Body() body: SeoRedirectBody): Promise<SeoRedirectResponseDto> {
    return { data: await this.seo.saveRedirect(actor.id, body) };
  }

  @Delete('seo/redirects')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá chuyển hướng' })
  async deleteRedirect(@CurrentUser() actor: UserEntity, @Query() query: SeoRedirectPathQuery): Promise<void> {
    await this.seo.deleteRedirect(actor.id, query.fromPath);
  }
}
