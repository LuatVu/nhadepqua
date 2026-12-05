import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuth } from './jwt-auth.provider.js';
import { PgRefreshTokenStore } from './pg-refresh-token.store.js';
import { SocialVerifierService } from './social-verifier.service.js';
import './auth.types.js';

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [AuthService, SocialVerifierService, JwtAuth, PgRefreshTokenStore],
  exports: [AuthService, SocialVerifierService],
})
export class AuthModule {}
