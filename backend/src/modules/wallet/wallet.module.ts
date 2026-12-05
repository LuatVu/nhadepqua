import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { PayosClient } from './payos.client.js';
import { TopupsService } from './topups.service.js';
import { WalletController } from './wallet.controller.js';

@Module({
  imports: [BillingModule],
  controllers: [WalletController],
  providers: [PayosClient, TopupsService],
  exports: [TopupsService],
})
export class WalletModule {}
