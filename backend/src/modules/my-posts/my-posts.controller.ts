import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { PackagesService } from '../packages/packages.service.js';
import type { UserEntity } from '../users/user.entities.js';
import { ApiIdempotencyKey, IdempotencyKey } from '../../common/idempotency-key.js';
import {
  ChangeVipBody,
  MyPostDetailResponseDto,
  MyPostListResponseDto,
  MyPostsQuery,
  PostActionResponseDto,
  PostBody,
  PublishBody,
  QuotaResponseDto,
} from './dto/my-post.dto.js';
import { MyPostsService } from './my-posts.service.js';

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class MyPostsController {
  constructor(
    private readonly posts: MyPostsService,
    private readonly packages: PackagesService,
    private readonly catalog: CatalogService,
  ) {}

  @Get('posts')
  @ApiOperation({ summary: 'Tin của tôi, lọc theo trạng thái (UC-POST-03)' })
  list(@CurrentUser() user: UserEntity, @Query() query: MyPostsQuery): Promise<MyPostListResponseDto> {
    return this.posts.list(user.id, query);
  }

  @Post('posts')
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Tạo tin nháp (UC-POST-01). Đăng bằng POST /me/posts/{id}/publish' })
  async create(@CurrentUser() user: UserEntity, @Body() body: PostBody): Promise<MyPostDetailResponseDto> {
    return { data: await this.posts.create(user.id, body) };
  }

  @Get('posts/:id')
  @ApiOperation({ summary: 'Tin của tôi để sửa' })
  async detail(@CurrentUser() user: UserEntity, @Param('id', ParseUUIDPipe) id: string): Promise<MyPostDetailResponseDto> {
    return { data: await this.posts.detail(user.id, id) };
  }

  @Put('posts/:id')
  @ApiOperation({ summary: 'Sửa nội dung tin (UC-POST-02), không đổi trạng thái, không mất phí' })
  async update(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PostBody,
  ): Promise<MyPostDetailResponseDto> {
    return { data: await this.posts.update(user.id, id, body) };
  }

  @Post('posts/:id/publish')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Đăng tin nháp ở cấp VIP đã chọn (BR-01): lượt gói miễn phí → lượt gói trả phí cùng cấp → ví (khuyến mãi trước). ' +
      'Không đủ: 402 INSUFFICIENT_BALANCE, tin vẫn là nháp',
  })
  publish(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PublishBody,
  ): Promise<PostActionResponseDto> {
    return this.posts.publish(user.id, id, body.vipLevel);
  }

  @Post('posts/:id/renew')
  @HttpCode(200)
  @ApiIdempotencyKey()
  @ApiOperation({
    summary: 'Gia hạn tin (UC-POST-06): cộng thêm số ngày của phí gia hạn; lượt gói cùng cấp trước, rồi tới ví',
  })
  renew(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @IdempotencyKey() key: string,
  ): Promise<PostActionResponseDto> {
    return this.posts.renew(user.id, id, key);
  }

  @Post('posts/:id/bump')
  @HttpCode(200)
  @ApiIdempotencyKey()
  @ApiOperation({ summary: 'Đẩy tin lên đầu danh sách (UC-POST-05), trừ phí đẩy tin từ ví' })
  bump(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @IdempotencyKey() key: string,
  ): Promise<PostActionResponseDto> {
    return this.posts.bump(user.id, id, key);
  }

  @Post('posts/:id/vip')
  @HttpCode(200)
  @ApiIdempotencyKey()
  @ApiOperation({
    summary: 'Đổi cấp VIP tới hết hạn tin (UC-POST-07): nâng trả phí nâng cấp của cấp mới từ ví, hạ miễn phí, không hoàn tiền',
  })
  changeVip(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeVipBody,
    @IdempotencyKey() key: string,
  ): Promise<PostActionResponseDto> {
    return this.posts.changeVip(user.id, id, body.vipLevel, key);
  }

  @Post('posts/:id/hide')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ẩn tin đang hiển thị (UC-POST-04), thời hạn vẫn tính' })
  async hide(@CurrentUser() user: UserEntity, @Param('id', ParseUUIDPipe) id: string): Promise<MyPostDetailResponseDto> {
    return { data: await this.posts.hide(user.id, id) };
  }

  @Post('posts/:id/show')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hiện lại tin đã ẩn (hết hạn trong lúc ẩn thì thành tin hết hạn)' })
  async show(@CurrentUser() user: UserEntity, @Param('id', ParseUUIDPipe) id: string): Promise<MyPostDetailResponseDto> {
    return { data: await this.posts.show(user.id, id) };
  }

  @Delete('posts/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá tin (xoá mềm, trang tin trả 410)' })
  async remove(@CurrentUser() user: UserEntity, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.posts.remove(user.id, id);
  }

  @Get('quota')
  @ApiOperation({ summary: 'Lượt đăng tin còn lại theo gói (gói miễn phí: 5 tin thường mỗi tháng)' })
  async quota(@CurrentUser() user: UserEntity): Promise<QuotaResponseDto> {
    const [balances, snapshot] = await Promise.all([this.packages.balances(user.id), this.catalog.get()]);
    return {
      data: balances.map((b) => ({
        packageCode: b.packageCode,
        packageName: b.packageName,
        isFree: b.isFree,
        vipLevel: { code: b.vipLevel, label: snapshot.vipLevels.find((v) => v.code === b.vipLevel)?.label ?? b.vipLevel },
        remaining: b.remaining,
        total: b.total,
        expiresAt: b.expiresAt.toISOString(),
      })),
    };
  }
}
