import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ApiIdempotencyKey, IdempotencyKey } from '../../common/idempotency-key.js';
import { Roles, RolesGuard } from '../../common/roles.guard.js';
import { ROLES, type Role } from '../users/roles.service.js';
import type { UserEntity } from '../users/user.entities.js';
import { AdminUsersService } from './admin-users.service.js';
import { AuditLogService } from './audit-log.service.js';
import {
  AdminUserListResponseDto,
  AdminUserResponseDto,
  AdminUsersQuery,
  AdminWalletEntriesResponseDto,
  AuditActionsResponseDto,
  AuditLogListResponseDto,
  AuditLogQuery,
  ReasonBody,
  RoleBody,
  StaffListResponseDto,
  WalletAdjustBody,
  AdminWalletEntriesQuery,
  AdminWalletResponseDto,
} from './dto/admin-users.dto.js';
import { StaffService } from './staff.service.js';

const uuid = new ParseUUIDPipe();

/** UC-ADMIN-01 (users, wallet) and UC-ADMIN-07 (roles, audit log). Permissions: ADMIN_USE_CASES.md. */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(RolesGuard)
@Roles('ADMIN')
export class AdminUsersController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly staff: StaffService,
    private readonly auditLogs: AuditLogService,
  ) {}

  @Get('users')
  @Roles('ADMIN', 'MODERATOR')
  @ApiOperation({ summary: 'Tìm người dùng theo tên, email, SĐT, mã; lọc trạng thái, vai trò, ví bị khoá' })
  list(@Query() query: AdminUsersQuery): Promise<AdminUserListResponseDto> {
    return this.users.list(query);
  }

  @Get('users/:id')
  @Roles('ADMIN', 'MODERATOR')
  @ApiOperation({ summary: 'Chi tiết một người dùng: phương thức đăng nhập, ví, gói, tin, mẫu, nhật ký' })
  async get(@Param('id', uuid) id: string): Promise<AdminUserResponseDto> {
    return { data: await this.users.get(id) };
  }

  @Post('users/:id/lock')
  @HttpCode(200)
  @Roles('ADMIN', 'MODERATOR')
  @ApiOperation({ summary: 'Khoá tài khoản: đăng xuất mọi thiết bị, ẩn tin và mẫu khỏi trang công khai' })
  async lock(@CurrentUser() actor: UserEntity, @Param('id', uuid) id: string, @Body() body: ReasonBody): Promise<AdminUserResponseDto> {
    return { data: await this.users.lock(actor.id, id, body.reason) };
  }

  @Post('users/:id/unlock')
  @HttpCode(200)
  @Roles('ADMIN', 'MODERATOR')
  @ApiOperation({ summary: 'Mở khoá tài khoản' })
  async unlock(@CurrentUser() actor: UserEntity, @Param('id', uuid) id: string, @Body() body: ReasonBody): Promise<AdminUserResponseDto> {
    return { data: await this.users.unlock(actor.id, id, body.reason) };
  }

  @Get('users/:id/wallet-entries')
  @ApiOperation({ summary: 'Toàn bộ lịch sử ví của một người dùng, mới nhất trước' })
  walletEntries(@Param('id', uuid) id: string, @Query() query: AdminWalletEntriesQuery): Promise<AdminWalletEntriesResponseDto> {
    return this.users.walletEntries(id, query.page ?? 1, query.pageSize ?? 50);
  }

  @Post('users/:id/wallet-adjustments')
  @HttpCode(200)
  @ApiIdempotencyKey()
  @ApiOperation({ summary: 'Cộng hoặc trừ số dư (MAIN/PROMO) kèm lý do; không làm số dư âm' })
  async adjust(
    @CurrentUser() actor: UserEntity,
    @Param('id', uuid) id: string,
    @Body() body: WalletAdjustBody,
    @IdempotencyKey() key: string,
  ): Promise<AdminWalletResponseDto> {
    return { data: await this.users.adjustWallet(actor.id, id, body, key) };
  }

  @Post('users/:id/wallet/unfreeze')
  @HttpCode(200)
  @ApiOperation({ summary: 'Mở khoá ví bị khoá do ngân hàng hoàn giao dịch (UC-WALLET-06)' })
  async unfreeze(@CurrentUser() actor: UserEntity, @Param('id', uuid) id: string, @Body() body: ReasonBody): Promise<AdminWalletResponseDto> {
    return { data: await this.users.unfreezeWallet(actor.id, id, body.reason) };
  }

  @Post('users/:id/roles')
  @HttpCode(200)
  @ApiOperation({ summary: 'Gán vai trò (ADMIN, MODERATOR, DESIGNER) cho tài khoản đang hoạt động' })
  async grant(@CurrentUser() actor: UserEntity, @Param('id', uuid) id: string, @Body() body: RoleBody): Promise<AdminUserResponseDto> {
    await this.staff.change(actor.id, id, body.role, false, body.reason);
    return { data: await this.users.get(id) };
  }

  @Post('users/:id/roles/:role/revoke')
  @HttpCode(200)
  @ApiOperation({ summary: 'Gỡ vai trò; không gỡ được quản trị viên cuối cùng hoặc quyền quản trị của chính mình' })
  async revoke(
    @CurrentUser() actor: UserEntity,
    @Param('id', uuid) id: string,
    @Param('role') role: string,
    @Body() body: ReasonBody,
  ): Promise<AdminUserResponseDto> {
    if (!ROLES.includes(role as Role)) throw new AppException('ROLE_INVALID', 'Vai trò không hợp lệ.');
    await this.staff.change(actor.id, id, role as Role, true, body.reason);
    return { data: await this.users.get(id) };
  }

  @Get('staff')
  @ApiOperation({ summary: 'Nhân viên và nhà thiết kế (mọi người có vai trò)' })
  async staffList(): Promise<StaffListResponseDto> {
    return { data: await this.staff.list() };
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Nhật ký quản trị, mới nhất trước; lọc theo người làm, hành động, đối tượng, ngày' })
  auditLog(@Query() query: AuditLogQuery): Promise<AuditLogListResponseDto> {
    return this.auditLogs.list(query);
  }

  @Get('audit-logs/actions')
  @ApiOperation({ summary: 'Các loại hành động đã có trong nhật ký (cho bộ lọc)' })
  async auditActions(): Promise<AuditActionsResponseDto> {
    return { data: await this.auditLogs.actions() };
  }
}
