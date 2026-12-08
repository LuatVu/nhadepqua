import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MediaUrlService } from '../../common/media-url.service.js';
import { CatalogController } from './catalog.controller.js';
import {
  DesignHouseTypeEntity,
  DesignStyleEntity,
  FurnitureCategoryEntity,
  PropertyTypeEntity,
  ProvinceEntity,
  VipLevelEntity,
  WardEntity,
} from './catalog.entities.js';
import { CatalogService } from './catalog.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProvinceEntity,
      WardEntity,
      PropertyTypeEntity,
      VipLevelEntity,
      DesignHouseTypeEntity,
      DesignStyleEntity,
      FurnitureCategoryEntity,
    ]),
  ],
  controllers: [CatalogController],
  providers: [CatalogService, MediaUrlService],
  exports: [CatalogService],
})
export class CatalogModule {}
