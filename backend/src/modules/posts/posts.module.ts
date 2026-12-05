import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MediaUrlService } from '../../common/media-url.service.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PostEntity, PostImageEntity } from './post.entities.js';
import { PostsController } from './posts.controller.js';
import { PostsMapper } from './posts.mapper.js';
import { PostsService } from './posts.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PostEntity, PostImageEntity]), CatalogModule],
  controllers: [PostsController],
  providers: [PostsService, PostsMapper, MediaUrlService],
  exports: [PostsService, PostsMapper],
})
export class PostsModule {}
