import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { SeoController } from './seo.controller.js';
import { SeoRedirectEntity } from './seo.entities.js';
import { SeoService } from './seo.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([SeoRedirectEntity]), CatalogModule, PostsModule],
  controllers: [SeoController],
  providers: [SeoService],
})
export class SeoModule {}
