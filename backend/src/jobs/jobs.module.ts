import { Module } from '@nestjs/common';
import { BillingModule } from '../modules/billing/billing.module.js';
import { CatalogModule } from '../modules/catalog/catalog.module.js';
import { PackagePurchasesService } from '../modules/packages/package-purchases.service.js';
import { PayosClient } from '../modules/wallet/payos.client.js';
import { TopupsService } from '../modules/wallet/topups.service.js';
import { BillingJobs } from './billing-jobs.service.js';
import { JobRunner } from './job-runner.service.js';

/**
 * Jobs for the worker process. Services are provided here rather than through the HTTP
 * feature modules, whose controllers need the API's guards (throttler, authentication).
 */
@Module({
  imports: [BillingModule, CatalogModule],
  providers: [PayosClient, TopupsService, PackagePurchasesService, JobRunner, BillingJobs],
  exports: [JobRunner, BillingJobs],
})
export class JobsModule {}
