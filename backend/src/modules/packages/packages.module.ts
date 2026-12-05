import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PackagePurchasesService } from './package-purchases.service.js';
import { PackagesController } from './packages.controller.js';

@Module({
  imports: [BillingModule, CatalogModule],
  controllers: [PackagesController],
  providers: [PackagePurchasesService],
  exports: [PackagePurchasesService],
})
export class PackagesModule {}
