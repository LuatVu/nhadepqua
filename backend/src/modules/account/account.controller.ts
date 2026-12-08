import { Body, Controller, Delete, Get, HttpCode, Param, ParseEnumPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import { AuthService } from '../auth/auth.service.js';
import { SocialCredentialBody } from '../auth/dto/auth.dto.js';
import { SocialVerifierService } from '../auth/social-verifier.service.js';
import type { UserEntity } from '../users/user.entities.js';
import { RolesService } from '../users/roles.service.js';
import { UserMapper } from '../users/user.mapper.js';
import { AccountService } from './account.service.js';
import { IdentityListResponseDto, MeResponseDto, UpdateMeBody } from './dto/account.dto.js';

enum LinkableProvider {
  GOOGLE = 'GOOGLE',
  FACEBOOK = 'FACEBOOK',
  APPLE = 'APPLE',
}

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class AccountController {
  constructor(
    private readonly account: AccountService,
    private readonly auth: AuthService,
    private readonly verifier: SocialVerifierService,
    private readonly mapper: UserMapper,
    private readonly roles: RolesService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Hồ sơ của tôi (UC-PROFILE-01)' })
  async me(@CurrentUser() user: UserEntity): Promise<MeResponseDto> {
    return { data: this.mapper.me(user, await this.roles.of(user.id)) };
  }

  @Patch()
  @ApiOperation({ summary: 'Sửa tên hiển thị, số điện thoại liên hệ, ảnh đại diện' })
  async update(@CurrentUser() user: UserEntity, @Body() body: UpdateMeBody): Promise<MeResponseDto> {
    return { data: this.mapper.me(await this.account.update(user, body), await this.roles.of(user.id)) };
  }

  @Delete()
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá tài khoản (UC-AUTH-08): ẩn danh dữ liệu, gỡ tin, đăng xuất mọi nơi' })
  async remove(@CurrentUser() user: UserEntity): Promise<void> {
    await this.account.delete(user.id);
  }

  @Get('identities')
  @ApiOperation({ summary: 'Các phương thức đăng nhập đã liên kết (UC-AUTH-05)' })
  async identities(@CurrentUser() user: UserEntity): Promise<IdentityListResponseDto> {
    return { data: await this.account.identities(user.id) };
  }

  @Post('identities')
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Liên kết thêm Google / Facebook / Apple vào tài khoản đang đăng nhập' })
  async link(@CurrentUser() user: UserEntity, @Body() body: SocialCredentialBody): Promise<IdentityListResponseDto> {
    await this.auth.link(user.id, await this.verifier.verify(body));
    return { data: await this.account.identities(user.id) };
  }

  @Delete('identities/:provider')
  @ApiOperation({ summary: 'Gỡ một phương thức đăng nhập (phải còn ít nhất một)' })
  async unlink(
    @CurrentUser() user: UserEntity,
    @Param('provider', new ParseEnumPipe(LinkableProvider)) provider: LinkableProvider,
  ): Promise<IdentityListResponseDto> {
    await this.auth.unlink(user.id, provider);
    return { data: await this.account.identities(user.id) };
  }
}
