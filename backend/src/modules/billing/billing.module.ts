import { Module } from '@nestjs/common';
import { PackagesService } from '../packages/packages.service.js';
import { ChargeService } from './charge.service.js';
import { FeesService } from './fees.service.js';
import { LedgerService } from './ledger.service.js';

/** Money and quota primitives shared by posts, packages and top-ups (docs/conventions/payments.md). */
@Module({
  providers: [LedgerService, FeesService, ChargeService, PackagesService],
  exports: [LedgerService, FeesService, ChargeService, PackagesService],
})
export class BillingModule {}
