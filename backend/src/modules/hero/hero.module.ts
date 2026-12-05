import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MediaUrlService } from '../../common/media-url.service.js';
import { HeroController } from './hero.controller.js';
import { HeroSlideEntity } from './hero-slide.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([HeroSlideEntity])],
  controllers: [HeroController],
  providers: [MediaUrlService],
})
export class HeroModule {}
