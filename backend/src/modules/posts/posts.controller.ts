import { Public } from '@nestjs/authentication';
import { Controller, Get, HttpStatus, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppException } from '../../common/exceptions/app.exception.js';
import {
  PostDetailResponseDto,
  PostFeaturedResponseDto,
  PostListResponseDto,
  WardCountListResponseDto,
} from './dto/post.dto.js';
import { FeaturedPostsQuery, PostSearchQuery, WardCountsQuery } from './dto/post-search.dto.js';
import { PostsService } from './posts.service.js';

@ApiTags('posts')
@Public()
@Controller('posts')
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get()
  @ApiOperation({ summary: 'Tìm kiếm tin đăng đang hiển thị (UC-SEARCH-01)' })
  search(@Query() query: PostSearchQuery): Promise<PostListResponseDto> {
    return this.posts.search(query);
  }

  @Get('featured')
  @ApiOperation({ summary: 'Tin nổi bật cho trang chủ: VIP trước, mới đẩy trước' })
  async featured(@Query() query: FeaturedPostsQuery): Promise<PostFeaturedResponseDto> {
    return { data: await this.posts.featured(query.transactionType, query.limit) };
  }

  // Declared before ':publicId' so "ward-counts" is not read as an ID.
  @Get('ward-counts')
  @ApiOperation({ summary: 'Số tin đang hiển thị theo từng phường/xã của một tỉnh' })
  async wardCounts(@Query() query: WardCountsQuery): Promise<WardCountListResponseDto> {
    return {
      data: await this.posts.wardCounts(query.transactionType, query.provinceCode, query.propertyType),
    };
  }

  @Get(':publicId')
  @ApiOperation({ summary: 'Chi tiết tin theo ID công khai (tin đang hiển thị hoặc đã hết hạn)' })
  @ApiNotFoundResponse({ description: 'POST_NOT_FOUND' })
  async detail(
    @Param('publicId', new ParseIntPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }))
    publicId: number,
  ): Promise<PostDetailResponseDto> {
    const post = await this.posts.findPublic(publicId);
    if (!post) {
      throw new AppException('POST_NOT_FOUND', 'Không tìm thấy tin đăng.', HttpStatus.NOT_FOUND);
    }
    return { data: post };
  }
}
