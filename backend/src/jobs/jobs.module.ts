import { Module } from '@nestjs/common';
import { BillingModule } from '../modules/billing/billing.module.js';
import { CatalogModule } from '../modules/catalog/catalog.module.js';
import { PackagePurchasesService } from '../modules/packages/package-purchases.service.js';
import { PayosClient } from '../modules/wallet/payos.client.js';
import { TopupsService } from '../modules/wallet/topups.service.js';
import { MediaUrlService } from '../common/media-url.service.js';
import { ObjectStorageService } from '../modules/uploads/object-storage.service.js';
import { BillingJobs } from './billing-jobs.service.js';
import { DesignMediaJobs } from './design-media-jobs.service.js';
import { MailService } from '../modules/notifications/mail.service.js';
import { LeadsService } from '../modules/projects/leads.service.js';
import { JobRunner } from './job-runner.service.js';
import { NotificationJobs } from './notification-jobs.service.js';

/**
 * Jobs for the worker process. Services are provided here rather than through the HTTP
 * feature modules, whose controllers need the API's guards (throttler, authentication).
 */
@Module({
  imports: [BillingModule, CatalogModule],
  providers: [
    PayosClient,
    TopupsService,
    PackagePurchasesService,
    JobRunner,
    BillingJobs,
    ObjectStorageService,
    MediaUrlService,
    DesignMediaJobs,
    MailService,
    LeadsService,
    NotificationJobs,
  ],
  exports: [JobRunner, BillingJobs, DesignMediaJobs, NotificationJobs],
})
export class JobsModule {}
