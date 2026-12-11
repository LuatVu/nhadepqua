import { Public } from '@nestjs/authentication';
import { CurrentUser } from '@nestjs/authentication';
import { Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import { FavoritesQuery } from '../favorites/dto/favorites.dto.js';
import type { UserEntity } from '../users/user.entities.js';
import { DesignersService } from './designers.service.js';
import { DesignsService } from './designs.service.js';
import {
  DesignDetailResponseDto,
  DesignDownloadsResponseDto,
  DesignFavoriteIdsResponseDto,
  DesignListResponseDto,
  DesignSearchQuery,
} from './dto/design.dto.js';
import { DesignerListResponseDto, DesignerProfileResponseDto, DesignerSearchQuery } from './dto/designer.dto.js';

const publicIdPipe = new ParseIntPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });

@ApiTags('designs')
@Controller()
export class DesignsController {
  constructor(
    private readonly designs: DesignsService,
    private readonly designers: DesignersService,
  ) {}

  @Public()
  @Get('designs')
  @ApiOperation({ summary: 'Mẫu nhà đang hiển thị, lọc theo kiểu nhà, phong cách, số tầng, kích thước đất, phòng ngủ, chi phí (UC-DESIGN-01)' })
  search(@Query() query: DesignSearchQuery): Promise<DesignListResponseDto> {
    return this.designs.search(query);
  }

  @Public()
  @Get('designs/:publicId')
  @ApiOperation({ summary: 'Chi tiết mẫu nhà: ảnh render kèm điểm nội thất, bản vẽ xem trước có watermark, nội thất (UC-DESIGN-02)' })
  async detail(@Param('publicId', publicIdPipe) publicId: number): Promise<DesignDetailResponseDto> {
    return { data: await this.designs.detail(publicId) };
  }

  @Post('designs/:publicId/downloads')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60 * 60_000 } })
  @ApiOperation({
    summary: 'Tải bộ bản vẽ miễn phí (UC-DESIGN-11): link có hạn 15 phút cho từng file, bắt buộc đăng nhập',
    description: 'Mỗi lần gọi ghi lịch sử tải. Giới hạn 30 lần/giờ mỗi người.',
  })
  async downloads(@CurrentUser() user: UserEntity, @Param('publicId', publicIdPipe) publicId: number): Promise<DesignDownloadsResponseDto> {
    return { data: await this.designs.downloads(user.id, publicId) };
  }

  @Public()
  @Get('designers')
  @ApiOperation({ summary: 'Nhà thiết kế có mẫu nhà đang hiển thị (/nha-thiet-ke), tìm theo tên, xếp theo số mẫu hoặc mới tham gia' })
  designerList(@Query() query: DesignerSearchQuery): Promise<DesignerListResponseDto> {
    return this.designers.search(query);
  }

  @Public()
  @Get('designers/:publicId')
  @ApiOperation({ summary: 'Hồ sơ công khai nhà thiết kế: giới thiệu, liên hệ, ảnh đội ngũ (UC-DESIGN-07)' })
  async designer(@Param('publicId', publicIdPipe) publicId: number): Promise<DesignerProfileResponseDto> {
    return { data: await this.designers.publicProfile(publicId) };
  }

  @Get('me/design-favorites')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mẫu nhà đã lưu còn hiển thị, mới lưu trước (UC-DESIGN-09)' })
  favorites(@CurrentUser() user: UserEntity, @Query() query: FavoritesQuery): Promise<DesignListResponseDto> {
    return this.designs.favorites(user.id, query.page ?? 1, query.pageSize ?? 20);
  }

  @Get('me/design-favorites/ids')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'ID công khai của mọi mẫu đã lưu' })
  async favoriteIds(@CurrentUser() user: UserEntity): Promise<DesignFavoriteIdsResponseDto> {
    return { data: await this.designs.favoriteIds(user.id) };
  }

  @Put('me/design-favorites/:publicId')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lưu mẫu nhà (gọi lại không sao)' })
  async addFavorite(@CurrentUser() user: UserEntity, @Param('publicId', publicIdPipe) publicId: number): Promise<void> {
    await this.designs.addFavorite(user.id, publicId);
  }

  @Delete('me/design-favorites/:publicId')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Bỏ lưu mẫu nhà' })
  async removeFavorite(@CurrentUser() user: UserEntity, @Param('publicId', publicIdPipe) publicId: number): Promise<void> {
    await this.designs.removeFavorite(user.id, publicId);
  }
}
