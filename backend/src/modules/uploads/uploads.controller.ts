import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import type { UserEntity } from '../users/user.entities.js';
import { CreateUploadBody, CreatedUploadResponseDto, UploadResponseDto } from './dto/upload.dto.js';
import { UploadsService } from './uploads.service.js';

@ApiTags('uploads')
@ApiBearerAuth()
@Controller('uploads')
@UseGuards(AppThrottlerGuard)
@Throttle({ default: { limit: 60, ttl: 60_000 } })
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post()
  @ApiOperation({ summary: 'Xin URL tải ảnh lên (PUT trực tiếp lên kho ảnh, hạn 10 phút)' })
  async create(@CurrentUser() user: UserEntity, @Body() body: CreateUploadBody): Promise<CreatedUploadResponseDto> {
    return { data: await this.uploads.create(user.id, body) };
  }

  @Post(':id/complete')
  @HttpCode(200)
  @ApiOperation({ summary: 'Báo đã tải xong: server kiểm tra dung lượng, định dạng thật và kích thước ảnh' })
  async complete(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UploadResponseDto> {
    return { data: await this.uploads.complete(user.id, id) };
  }
}
