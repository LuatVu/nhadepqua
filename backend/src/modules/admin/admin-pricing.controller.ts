import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from '../../common/roles.guard.js';
import type { UserEntity } from '../users/user.entities.js';
import { AdminPricingService } from './admin-pricing.service.js';
import {
  AdminFeeHistoryResponseDto,
  AdminFeeListResponseDto,
  AdminPackageListResponseDto,
  AdminPackageResponseDto,
  CreatePackageBody,
  FeeChangeBody,
  FeeHistoryQuery,
  PackageBody,
  PricePreviewBody,
  PricePreviewResponseDto,
} from './dto/admin-pricing.dto.js';

/** UC-ADMIN-02: fees and packages. Administrators only (money, A7). */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(RolesGuard)
@Roles('ADMIN')
export class AdminPricingController {
  constructor(private readonly pricing: AdminPricingService) {}

  @Get('fees')
  @ApiOperation({ summary: 'Biểu phí đang áp dụng theo hành động và cấp tin' })
  async fees(): Promise<AdminFeeListResponseDto> {
    return { data: await this.pricing.listFees() };
  }

  @Get('fees/history')
  @ApiOperation({ summary: 'Lịch sử giá của một hành động / cấp tin, mới nhất trước' })
  async history(@Query() query: FeeHistoryQuery): Promise<AdminFeeHistoryResponseDto> {
    return { data: await this.pricing.feeHistory(query.action, query.vipLevel ?? null) };
  }

  @Post('fees')
  @HttpCode(200)
  @ApiOperation({ summary: 'Đổi phí: đóng mức đang áp dụng, thêm mức mới có hiệu lực ngay (giữ lịch sử giá)' })
  async changeFee(@CurrentUser() actor: UserEntity, @Body() body: FeeChangeBody): Promise<AdminFeeListResponseDto> {
    return { data: await this.pricing.changeFee(actor.id, body) };
  }

  @Get('packages')
  @ApiOperation({ summary: 'Mọi gói (cả gói đã tắt), lượt mỗi tháng, kỳ hạn và giá tính ra' })
  async packages(): Promise<AdminPackageListResponseDto> {
    return { data: await this.pricing.listPackages() };
  }

  @Post('packages')
  @ApiOperation({ summary: 'Thêm gói' })
  async createPackage(@CurrentUser() actor: UserEntity, @Body() body: CreatePackageBody): Promise<AdminPackageResponseDto> {
    return { data: await this.pricing.createPackage(actor.id, body) };
  }

  @Put('packages/:id')
  @ApiOperation({ summary: 'Sửa gói: tên, giá 1 tháng, lượt, kỳ hạn và trọng số, bật/tắt. Kỳ hạn bỏ đi thì tắt, không xoá' })
  async updatePackage(
    @CurrentUser() actor: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PackageBody,
  ): Promise<AdminPackageResponseDto> {
    return { data: await this.pricing.updatePackage(actor.id, id, body) };
  }

  @Post('packages/price-preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Giá từng kỳ hạn do server tính (giá 1 tháng × số tháng × trọng số, làm tròn 1.000đ)' })
  preview(@Body() body: PricePreviewBody): PricePreviewResponseDto {
    return { data: this.pricing.previewPrices(body) };
  }
}
