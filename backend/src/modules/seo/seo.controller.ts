import { Public } from '@nestjs/authentication';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ResolveQuery,
  ResolveResponseDto,
  SitemapEntriesResponseDto,
  SitemapIndexResponseDto,
  SitemapPostsQuery,
} from './seo.dto.js';
import { SeoService } from './seo.service.js';

@ApiTags('seo')
@Public()
@Controller('seo')
export class SeoController {
  constructor(private readonly seo: SeoService) {}

  @Get('resolve')
  @ApiOperation({
    summary: 'Xác định một đường dẫn công khai: trang danh sách, tin, chuyển hướng, 410 hay 404',
  })
  async resolve(@Query() query: ResolveQuery): Promise<ResolveResponseDto> {
    return { data: await this.seo.resolve(query.path) };
  }

  @Get('sitemap')
  @ApiOperation({ summary: 'Số chunk sitemap tin đăng' })
  async sitemapIndex(): Promise<SitemapIndexResponseDto> {
    return { data: { postChunks: await this.seo.sitemapPostChunks() } };
  }

  @Get('sitemap/listings')
  @ApiOperation({ summary: 'Trang danh sách đủ số tin để index' })
  async sitemapListings(): Promise<SitemapEntriesResponseDto> {
    return { data: await this.seo.sitemapListings() };
  }

  @Get('sitemap/designs')
  @ApiOperation({ summary: 'Trang danh sách mẫu nhà có mẫu, mọi mẫu đã duyệt và trang nhà thiết kế' })
  async sitemapDesigns(): Promise<SitemapEntriesResponseDto> {
    return { data: await this.seo.sitemapDesigns() };
  }

  @Get('sitemap/landing-pages')
  @ApiOperation({ summary: 'Trang danh sách dự án, môi giới, doanh nghiệp có trang, và mọi trang đang hiển thị' })
  async sitemapLandings(): Promise<SitemapEntriesResponseDto> {
    return { data: await this.seo.sitemapLandings() };
  }

  @Get('sitemap/posts')
  @ApiOperation({ summary: 'Một chunk (45.000 URL) tin đang hiển thị' })
  async sitemapPosts(@Query() query: SitemapPostsQuery): Promise<SitemapEntriesResponseDto> {
    return { data: await this.seo.sitemapPosts(query.chunk ?? 0) };
  }
}
