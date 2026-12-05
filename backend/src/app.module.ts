import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envValidationSchema } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { HeroModule } from './modules/hero/hero.module.js';
import { PostsModule } from './modules/posts/posts.module.js';
import { SeoModule } from './modules/seo/seo.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    DatabaseModule,
    HealthModule,
    CatalogModule,
    PostsModule,
    SeoModule,
    HeroModule,
  ],
})
export class AppModule {}
