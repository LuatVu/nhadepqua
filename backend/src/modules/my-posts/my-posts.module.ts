import { Module } from '@nestjs/common';
import { MediaUrlService } from '../../common/media-url.service.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { FavoritesController } from '../favorites/favorites.controller.js';
import { FavoritesService } from '../favorites/favorites.service.js';
import { BillingModule } from '../billing/billing.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { MyPostsController } from './my-posts.controller.js';
import { MyPostsService } from './my-posts.service.js';

/** Everything under /me that is about posts: own posts, quota, saved posts. */
@Module({
  imports: [BillingModule, CatalogModule, PostsModule, ProjectsModule, UploadsModule],
  controllers: [MyPostsController, FavoritesController],
  providers: [MyPostsService, FavoritesService, MediaUrlService],
})
export class MyPostsModule {}
