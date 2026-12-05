import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ApiIdempotencyKey, IdempotencyKey } from '../../common/idempotency-key.js';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import type { UserEntity } from '../users/user.entities.js';
import { FeesService, POST_FEE_ACTIONS } from '../billing/fees.service.js';
import { CatalogService } from '../catalog/catalog.service.js';
import {
  FeeListResponseDto,
  MyPackagesResponseDto,
  PackageListResponseDto,
  PackagePurchaseBody,
  PackagePurchaseResponseDto,
  SubscriptionResponseDto,
} from './dto/packages.dto.js';
import { PackagePurchasesService } from './package-purchases.service.js';

const ACTION_LABELS: Record<string, string> = {
  POST_PUBLISH: 'Đăng tin',
  POST_RENEW: 'Gia hạn tin',
  POST_BUMP: 'Đẩy tin',
  POST_UPGRADE: 'Nâng cấp VIP',
};

@ApiTags('packages')
@Controller()
export class PackagesController {
  constructor(
    private readonly purchases: PackagePurchasesService,
    private readonly fees: FeesService,
    private readonly catalog: CatalogService,
  ) {}

  @Public()
  @Get('packages')
  @ApiOperation({ summary: 'Danh sách gói, lượt mỗi tháng và giá từng kỳ hạn (UC-PACKAGE-01)' })
  async list(): Promise<PackageListResponseDto> {
    return { data: await this.purchases.list() };
  }

  @Public()
  @Get('fees/posts')
  @ApiOperation({ summary: 'Biểu phí đăng tin, gia hạn, đẩy tin, nâng VIP theo cấp tin (đang áp dụng)' })
  async postFees(): Promise<FeeListResponseDto> {
    const [fees, snapshot] = await Promise.all([this.fees.list(POST_FEE_ACTIONS), this.catalog.get()]);
    const vips = snapshot.vipLevels;
    const actionOrder = POST_FEE_ACTIONS as readonly string[];
    return {
      data: fees
        .filter((fee) => fee.vipLevel)
        .sort(
          (a, b) =>
            actionOrder.indexOf(a.action) - actionOrder.indexOf(b.action) ||
            (vips.find((v) => v.code === b.vipLevel)?.rank ?? 0) - (vips.find((v) => v.code === a.vipLevel)?.rank ?? 0),
        )
        .map((fee) => ({
          action: { code: fee.action, label: ACTION_LABELS[fee.action] ?? fee.action },
          vipLevel: { code: fee.vipLevel!, label: vips.find((v) => v.code === fee.vipLevel)?.label ?? fee.vipLevel! },
          amount: fee.amount,
          durationDays: fee.durationDays,
        })),
    };
  }

  @Get('me/packages')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Gói đã mua và gói tự gia hạn của tôi' })
  mine(@CurrentUser() user: UserEntity): Promise<MyPackagesResponseDto> {
    return this.purchases.mine(user.id);
  }

  @Post('me/packages/purchases')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiIdempotencyKey()
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Mua gói bằng số dư ví (UC-PACKAGE-02/03). Giá do server tính; thiếu tiền: 402 INSUFFICIENT_BALANCE',
  })
  async purchase(
    @CurrentUser() user: UserEntity,
    @Body() body: PackagePurchaseBody,
    @IdempotencyKey() key: string,
  ): Promise<PackagePurchaseResponseDto> {
    return { data: await this.purchases.purchase(user.id, body.priceId, key) };
  }

  @Post('me/subscriptions/:id/cancel')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Tắt tự gia hạn; gói vẫn dùng được tới hết kỳ' })
  async cancel(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SubscriptionResponseDto> {
    return { data: await this.purchases.setAutoRenew(user.id, id, false) };
  }

  @Post('me/subscriptions/:id/resume')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Bật lại tự gia hạn khi kỳ hiện tại chưa hết' })
  async resume(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SubscriptionResponseDto> {
    return { data: await this.purchases.setAutoRenew(user.id, id, true) };
  }
}
