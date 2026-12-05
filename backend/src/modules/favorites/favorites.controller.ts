import { Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { PostListResponseDto } from '../posts/dto/post.dto.js';
import type { UserEntity } from '../users/user.entities.js';
import { FavoritesService } from './favorites.service.js';

export class FavoritesQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) pageSize?: number;
}

export class FavoriteIdsResponseDto {
  /** Public IDs of saved posts */
  data: number[];
}

const publicIdPipe = new ParseIntPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });

@ApiTags('me')
@ApiBearerAuth()
@Controller('me/favorites')
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  @Get()
  @ApiOperation({ summary: 'Tin đã lưu còn hiển thị, mới lưu trước (UC-LISTING-04)' })
  list(@CurrentUser() user: UserEntity, @Query() query: FavoritesQuery): Promise<PostListResponseDto> {
    return this.favorites.list(user.id, query.page ?? 1, query.pageSize ?? 20);
  }

  @Get('ids')
  @ApiOperation({ summary: 'ID công khai của mọi tin đã lưu (đánh dấu trái tim trên danh sách)' })
  async ids(@CurrentUser() user: UserEntity): Promise<FavoriteIdsResponseDto> {
    return { data: await this.favorites.ids(user.id) };
  }

  @Put(':publicId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Lưu tin (gọi lại không sao)' })
  async add(@CurrentUser() user: UserEntity, @Param('publicId', publicIdPipe) publicId: number): Promise<void> {
    await this.favorites.add(user.id, publicId);
  }

  @Delete(':publicId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Bỏ lưu tin' })
  async remove(@CurrentUser() user: UserEntity, @Param('publicId', publicIdPipe) publicId: number): Promise<void> {
    await this.favorites.remove(user.id, publicId);
  }
}
