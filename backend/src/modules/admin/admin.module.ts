import { Module } from '@nestjs/common';
import { MediaUrlService } from '../../common/media-url.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { BillingModule } from '../billing/billing.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { SeoModule } from '../seo/seo.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminAuditService } from './admin-audit.service.js';
import { AdminCatalogService } from './admin-catalog.service.js';
import { AdminContentController } from './admin-content.controller.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { AdminHeroService } from './admin-hero.service.js';
import { AdminPricingController } from './admin-pricing.controller.js';
import { AdminPricingService } from './admin-pricing.service.js';
import { AdminSeoService } from './admin-seo.service.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AdminUsersService } from './admin-users.service.js';
import { AuditLogService } from './audit-log.service.js';
import { StaffService } from './staff.service.js';

/** Admin API of phase 6 (docs/product/ADMIN_USE_CASES.md). Design review and reports stay in their modules. */
@Module({
  imports: [AuthModule, BillingModule, CatalogModule, SeoModule, UploadsModule, UsersModule],
  controllers: [AdminUsersController, AdminPricingController, AdminContentController],
  providers: [
    AdminAuditService,
    AuditLogService,
    AdminUsersService,
    StaffService,
    AdminPricingService,
    AdminCatalogService,
    AdminHeroService,
    AdminSeoService,
    AdminDashboardService,
    MediaUrlService,
  ],
})
export class AdminModule {}
