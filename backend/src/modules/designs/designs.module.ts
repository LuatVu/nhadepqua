import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminAuditService } from '../admin/admin-audit.service.js';
import { AffiliateModule } from '../affiliate/affiliate.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminDesignsController } from './admin-designs.controller.js';
import { DesignEntity, DesignHotspotEntity, DesignMediaEntity } from './design.entities.js';
import { DesignersService } from './designers.service.js';
import { DesignsController } from './designs.controller.js';
import { DesignsService } from './designs.service.js';
import { MyDesignsController } from './my-designs.controller.js';
import { MyDesignsService } from './my-designs.service.js';
import { ReviewService } from './review.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([DesignEntity, DesignMediaEntity, DesignHotspotEntity]),
    CatalogModule,
    UploadsModule,
    UsersModule,
    AffiliateModule,
  ],
  controllers: [DesignsController, MyDesignsController, AdminDesignsController],
  providers: [DesignsService, DesignersService, MyDesignsService, ReviewService, AdminAuditService],
  exports: [DesignsService, DesignersService, ReviewService],
})
export class DesignsModule {}
