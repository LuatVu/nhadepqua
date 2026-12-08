import { type CanActivate, type ExecutionContext, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesService, type Role } from '../modules/users/roles.service.js';
import { AppException } from './exceptions/app.exception.js';

const ROLES_KEY = 'roles';

/** Route (or controller) open only to users holding one of these roles. Use with RolesGuard. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Runs after the global authentication guard, so request.user is the signed-in user
 * (loaded from the DB). Roles come from user_roles, never from token claims.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly roles: RolesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;
    const user = context.switchToHttp().getRequest<{ user?: { id: string } }>().user;
    if (user && (await this.roles.hasAny(user.id, required))) return true;
    throw new AppException('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.', HttpStatus.FORBIDDEN);
  }
}
