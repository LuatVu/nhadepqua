import { Module } from '@nestjs/common';
import { AdminAuditService } from '../admin/admin-audit.service.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminProductsController } from './admin-products.controller.js';
import { AffiliateController } from './affiliate.controller.js';
import { ClicksService } from './clicks.service.js';
import { ProductsService } from './products.service.js';

@Module({
  imports: [UploadsModule, UsersModule],
  controllers: [AffiliateController, AdminProductsController],
  providers: [ProductsService, ClicksService, AdminAuditService],
  exports: [ProductsService],
})
export class AffiliateModule {}
