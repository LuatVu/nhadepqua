import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MediaUrlService } from '../../common/media-url.service.js';
import { BillingModule } from '../billing/billing.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { LandingPagesController } from './landing-pages.controller.js';
import { LandingPagesService } from './landing-pages.service.js';
import { LandingPageEntity } from './landing.entities.js';
import { LandingMapper } from './landing.mapper.js';
import { LeadsService } from './leads.service.js';
import { MyLandingPagesController } from './my-landing-pages.controller.js';
import { MyLandingPagesService } from './my-landing-pages.service.js';

/** Project, agent and business pages, their consultation requests (UC-PROJECT-*, UC-PROFILE-03). */
@Module({
  imports: [TypeOrmModule.forFeature([LandingPageEntity]), BillingModule, CatalogModule, PostsModule, UploadsModule, NotificationsModule],
  controllers: [LandingPagesController, MyLandingPagesController],
  providers: [LandingPagesService, MyLandingPagesService, LeadsService, LandingMapper, MediaUrlService],
  exports: [LandingPagesService, LeadsService],
})
export class ProjectsModule {}
