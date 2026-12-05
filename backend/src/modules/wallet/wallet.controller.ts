import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import { LedgerService, usablePromo, type LedgerEntry } from '../billing/ledger.service.js';
import type { UserEntity } from '../users/user.entities.js';
import {
  PayosWebhookResponseDto,
  TopupBody,
  TopupListResponseDto,
  TopupResponseDto,
  WalletEntriesQuery,
  WalletEntryListResponseDto,
  WalletResponseDto,
  type WalletEntryDto,
} from './dto/wallet.dto.js';
import type { PayosWebhookBody } from './payos.client.js';
import { TopupsService } from './topups.service.js';

const SOURCE_LABELS: Record<string, string> = {
  PAYOS: 'Chuyển khoản PayOS',
  APPLE_IAP: 'App Store',
  GOOGLE_PLAY: 'Google Play',
  PROMO: 'Khuyến mãi',
  ADMIN: 'Quản trị viên',
  SYSTEM: 'Hệ thống',
  SPEND: 'Thanh toán dịch vụ',
};

const REASON_LABELS: Record<string, string> = {
  TOPUP: 'Nạp tiền',
  PROMO_GRANT: 'Tặng tiền khuyến mãi',
  PROMO_EXPIRE: 'Tiền khuyến mãi hết hạn',
  POST_PUBLISH: 'Đăng tin',
  POST_RENEW: 'Gia hạn tin',
  POST_BUMP: 'Đẩy tin',
  POST_UPGRADE: 'Nâng cấp VIP',
  LANDING_PUBLISH: 'Xuất bản landing page',
  LANDING_RENEW: 'Gia hạn landing page',
  PACKAGE_PURCHASE: 'Mua gói',
  SUBSCRIPTION_RENEWAL: 'Gia hạn gói tự động',
  STORE_REFUND_REVERSAL: 'Hoàn tiền từ store',
  CHARGEBACK_REVERSAL: 'Ngân hàng hoàn giao dịch',
  SYSTEM_COMPENSATION: 'Cộng bù lỗi hệ thống',
  ADMIN_ADJUST: 'Điều chỉnh',
};

const entryDto = (entry: LedgerEntry): WalletEntryDto => ({
  id: entry.id,
  balanceType: entry.balanceType,
  amount: entry.amount,
  balanceAfter: entry.balanceAfter,
  source: { code: entry.source, label: SOURCE_LABELS[entry.source] ?? entry.source },
  reason: { code: entry.reason, label: REASON_LABELS[entry.reason] ?? entry.reason },
  referenceType: entry.referenceType,
  referenceId: entry.referenceId,
  note: entry.note,
  createdAt: entry.createdAt.toISOString(),
});

@ApiTags('wallet')
@Controller()
export class WalletController {
  constructor(
    private readonly ledger: LedgerService,
    private readonly topups: TopupsService,
  ) {}

  @Get('me/wallet')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Số dư ví chính và khuyến mãi (UC-WALLET-01), chung cho web và app' })
  async wallet(@CurrentUser() user: UserEntity): Promise<WalletResponseDto> {
    const wallet = await this.ledger.balance(user.id);
    return {
      data: {
        mainBalance: wallet.mainBalance,
        promoBalance: wallet.promoBalance,
        promoExpiresAt: wallet.promoExpiresAt?.toISOString() ?? null,
        spendable: Math.max(wallet.mainBalance, 0) + usablePromo(wallet),
        isFrozen: wallet.isFrozen,
      },
    };
  }

  @Get('me/wallet/entries')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lịch sử giao dịch ví, mới nhất trước (UC-WALLET-05)' })
  async entries(@CurrentUser() user: UserEntity, @Query() query: WalletEntriesQuery): Promise<WalletEntryListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { rows, total } = await this.ledger.entries(user.id, page, pageSize);
    return { data: rows.map(entryDto), meta: { page, pageSize, total } };
  }

  @Get('me/wallet/topups')
  @ApiBearerAuth()
  @ApiOperation({ summary: '20 lệnh nạp tiền gần nhất' })
  async listTopups(@CurrentUser() user: UserEntity): Promise<TopupListResponseDto> {
    return { data: await this.topups.list(user.id) };
  }

  @Post('me/wallet/topups')
  @ApiBearerAuth()
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @ApiOperation({
    summary: 'Tạo lệnh nạp tiền PayOS (UC-WALLET-02, chỉ web). Trả checkoutUrl có mã VietQR, hết hạn sau 15 phút',
  })
  async createTopup(@CurrentUser() user: UserEntity, @Body() body: TopupBody): Promise<TopupResponseDto> {
    return { data: await this.topups.create(user.id, body.amount) };
  }

  @Get('me/wallet/topups/:orderCode')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Trạng thái lệnh nạp (trang quay về từ PayOS hỏi lại tới khi PAID)' })
  async topup(
    @CurrentUser() user: UserEntity,
    @Param('orderCode', ParseIntPipe) orderCode: number,
  ): Promise<TopupResponseDto> {
    return { data: await this.topups.status(user.id, orderCode) };
  }

  /** PayOS → web route /api/webhooks/payos → here. Signed; the body is never trusted otherwise. */
  @Public()
  @SkipThrottle()
  @Post('webhooks/payos')
  @HttpCode(200)
  @ApiExcludeEndpoint()
  async payosWebhook(@Body() body: PayosWebhookBody): Promise<PayosWebhookResponseDto> {
    await this.topups.handleWebhook(body);
    return { success: true };
  }
}
