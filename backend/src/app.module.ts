import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule, type Duration } from '@nestjs/authentication';
import { ThrottlerModule } from '@nestjs/throttler';
import { envValidationSchema, type Env } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { AccountModule } from './modules/account/account.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AffiliateModule } from './modules/affiliate/affiliate.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { DesignsModule } from './modules/designs/designs.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { HeroModule } from './modules/hero/hero.module.js';
import { MyPostsModule } from './modules/my-posts/my-posts.module.js';
import { PackagesModule } from './modules/packages/packages.module.js';
import { PostsModule } from './modules/posts/posts.module.js';
import { ProjectsModule } from './modules/projects/projects.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { SeoModule } from './modules/seo/seo.module.js';
import { UploadsModule } from './modules/uploads/uploads.module.js';
import { WalletModule } from './modules/wallet/wallet.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    // Every route needs a signed-in user unless marked @Public() (docs/conventions/security.md).
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        accessToken: {
          key: config.get('JWT_ACCESS_SECRET'),
          ttl: config.get('JWT_ACCESS_TTL') as Duration,
          issuer: 'nhadepqua',
          audience: 'nhadepqua-api',
        },
        refreshToken: {
          ttl: config.get('JWT_REFRESH_TTL') as Duration,
          absoluteTtl: config.get('JWT_REFRESH_ABSOLUTE_TTL') as Duration,
        },
      }),
    }),
    // Limits are set per route with @Throttle + AppThrottlerGuard (sign-in, uploads, new posts).
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    DatabaseModule,
    HealthModule,
    CatalogModule,
    PostsModule,
    SeoModule,
    HeroModule,
    AuthModule,
    AccountModule,
    UploadsModule,
    MyPostsModule,
    PackagesModule,
    WalletModule,
    AffiliateModule,
    DesignsModule,
    ReportsModule,
    ProjectsModule,
    AdminModule,
  ],
})
export class AppModule {}
