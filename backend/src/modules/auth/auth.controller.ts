import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CurrentUser, Public } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { AppException } from '../../common/exceptions/app.exception.js';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import type { Env } from '../../config/env.validation.js';
import { RolesService } from '../users/roles.service.js';
import { UserMapper } from '../users/user.mapper.js';
import type { UserEntity } from '../users/user.entities.js';
import { AuthService, type SignInResult } from './auth.service.js';
import {
  AuthProvidersResponseDto,
  DevSignInBody,
  RefreshBody,
  SignInResponseDto,
  SocialCredentialBody,
  TokenPairResponseDto,
} from './dto/auth.dto.js';
import { SocialVerifierService } from './social-verifier.service.js';

const firstId = (value: string) => value.split(',').map((s) => s.trim()).find(Boolean) ?? null;

@ApiTags('auth')
@Controller('auth')
@UseGuards(AppThrottlerGuard)
@Throttle({ default: { limit: 10, ttl: 60_000 } })
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly verifier: SocialVerifierService,
    private readonly mapper: UserMapper,
    private readonly roles: RolesService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Public()
  @Get('providers')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Phương thức đăng nhập đang bật và client ID công khai của chúng' })
  providers(): AuthProvidersResponseDto {
    const fb = this.config.get('FACEBOOK_APP_ID');
    return {
      data: {
        googleClientId: firstId(this.config.get('GOOGLE_CLIENT_IDS')),
        facebookAppId: fb && this.config.get('FACEBOOK_APP_SECRET') ? fb : null,
        appleClientId: firstId(this.config.get('APPLE_CLIENT_IDS')),
        devLogin: this.config.get('DEV_LOGIN_ENABLED'),
      },
    };
  }

  @Public()
  @Post('social')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Đăng nhập Google / Facebook / Apple (UC-AUTH-01..03, 05)',
    description:
      'Xác minh token của nhà cung cấp một lần rồi cấp token nội bộ. Email trùng tài khoản khác: 409 ACCOUNT_LINK_REQUIRED (không tự gộp).',
  })
  async social(@Body() body: SocialCredentialBody): Promise<SignInResponseDto> {
    return await this.respond(await this.auth.signIn(await this.verifier.verify(body)));
  }

  @Public()
  @Post('dev')
  @HttpCode(200)
  // Development only (refused in production); tests sign in many times from one IP.
  @SkipThrottle()
  @ApiOperation({ summary: 'Đăng nhập thử khi phát triển (DEV_LOGIN_ENABLED, không có ở production)' })
  async dev(@Body() body: DevSignInBody): Promise<SignInResponseDto> {
    if (!this.config.get('DEV_LOGIN_ENABLED') || this.config.get('NODE_ENV') === 'production') {
      throw new AppException('NOT_FOUND', 'Không tìm thấy.', HttpStatus.NOT_FOUND);
    }
    const email = body.email.toLowerCase();
    const result = await this.auth.signIn({
      provider: 'DEV',
      providerUserId: email,
      email,
      emailVerified: false,
      emailIsPrivateRelay: false,
      displayName: body.displayName ?? null,
    });
    return await this.respond(result);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Đổi refresh token lấy cặp token mới (UC-AUTH-06). Dùng lại token cũ: 401, thu hồi cả phiên' })
  async refresh(@Body() body: RefreshBody): Promise<TokenPairResponseDto> {
    return { data: await this.auth.refresh(body.refreshToken) };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Đăng xuất thiết bị này (UC-AUTH-07)' })
  async logout(@Body() body: RefreshBody): Promise<void> {
    await this.auth.logout(body.refreshToken);
  }

  @Post('logout-all')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đăng xuất mọi thiết bị (UC-AUTH-07). Access token đã cấp còn hạn tối đa 15 phút' })
  async logoutAll(@CurrentUser() user: UserEntity): Promise<void> {
    await this.auth.logoutAll(user.id);
  }

  private async respond(result: SignInResult): Promise<SignInResponseDto> {
    const roles = await this.roles.of(result.user.id);
    return { data: { ...result.tokens, user: this.mapper.me(result.user, roles), isNewUser: result.isNewUser } };
  }
}
