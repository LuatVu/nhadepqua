import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from '../../common/roles.guard.js';
import type { UserEntity } from '../users/user.entities.js';
import { MyDesignResponseDto, RejectBody, ReviewQueueQuery, ReviewQueueResponseDto } from './dto/design.dto.js';
import { ReviewService } from './review.service.js';

const uuid = new ParseUUIDPipe();

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/designs')
@UseGuards(RolesGuard)
@Roles('ADMIN', 'MODERATOR')
export class AdminDesignsController {
  constructor(private readonly review: ReviewService) {}

  @Get()
  @ApiOperation({ summary: 'Hàng chờ duyệt mẫu nhà (UC-DESIGN-06): chờ duyệt cũ trước; hoặc đã duyệt / từ chối' })
  queue(@Query() query: ReviewQueueQuery): Promise<ReviewQueueResponseDto> {
    return this.review.queue(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Một mẫu để duyệt, đầy đủ ảnh, bản vẽ, điểm nội thất' })
  async get(@Param('id', uuid) id: string): Promise<MyDesignResponseDto> {
    return { data: await this.review.get(id) };
  }

  @Post(':id/approve')
  @HttpCode(200)
  @ApiOperation({ summary: 'Duyệt và hiển thị mẫu' })
  async approve(@CurrentUser() user: UserEntity, @Param('id', uuid) id: string): Promise<MyDesignResponseDto> {
    return { data: await this.review.approve(user.id, id) };
  }

  @Post(':id/reject')
  @HttpCode(200)
  @ApiOperation({ summary: 'Từ chối mẫu chờ duyệt hoặc gỡ mẫu đang hiển thị, kèm lý do nhà thiết kế thấy' })
  async reject(@CurrentUser() user: UserEntity, @Param('id', uuid) id: string, @Body() body: RejectBody): Promise<MyDesignResponseDto> {
    return { data: await this.review.reject(user.id, id, body.reason) };
  }
}
