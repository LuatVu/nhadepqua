import { HttpStatus } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ensureDesignerProfile } from '../designs/designers.service.js';
import type { Role } from '../users/roles.service.js';
import { AdminAuditService } from './admin-audit.service.js';

export interface RoleChange {
  /** Who does it; the user itself for the command line tool */
  actorId: string;
  userId: string;
  role: Role;
  revoke: boolean;
  reason: string;
  /** Command line only: the actor is the user itself, so its own ADMIN may be revoked */
  fromCli?: boolean;
}

/**
 * The one place that grants or revokes a role (UC-ADMIN-07, T54), used by the admin API and
 * `pnpm role:grant`. In the caller's transaction:
 * - only active accounts get a role;
 * - the last administrator cannot lose ADMIN, and nobody removes their own ADMIN;
 * - DESIGNER comes with a designer profile;
 * - logged in admin_audit_logs. Returns false when nothing changed (already so).
 */
export async function changeRole(em: EntityManager, change: RoleChange): Promise<boolean> {
  const { actorId, userId, role, revoke } = change;
  const [user]: { status: string }[] = await em.query('SELECT status FROM users WHERE id = $1 FOR UPDATE', [userId]);
  if (!user) throw new AppException('USER_NOT_FOUND', 'Không tìm thấy người dùng.', HttpStatus.NOT_FOUND);

  if (revoke) {
    if (role === 'ADMIN') {
      if (actorId === userId && !change.fromCli) {
        throw new AppException('CANNOT_REVOKE_SELF', 'Không thể tự gỡ quyền quản trị của chính mình.', HttpStatus.CONFLICT);
      }
      // Serialise concurrent revocations so two admins cannot remove each other at once.
      await em.query(`SELECT pg_advisory_xact_lock(hashtext('user_roles:ADMIN'))`);
      const [{ admins }]: { admins: number }[] = await em.query(
        `SELECT count(*)::int AS admins FROM user_roles r JOIN users u ON u.id = r.user_id
         WHERE r.role = 'ADMIN' AND u.status = 'ACTIVE' AND r.user_id <> $1`,
        [userId],
      );
      if (admins === 0) {
        throw new AppException('LAST_ADMIN', 'Không thể gỡ quyền của quản trị viên cuối cùng.', HttpStatus.CONFLICT);
      }
    }
    // DELETE ... RETURNING answers [rows, rowCount] in TypeORM
    const [, removed]: [unknown[], number] = await em.query(
      'DELETE FROM user_roles WHERE user_id = $1 AND role = $2 RETURNING role',
      [userId, role],
    );
    if (removed === 0) return false;
  } else {
    if (user.status !== 'ACTIVE') {
      throw new AppException('USER_NOT_ACTIVE', 'Chỉ gán quyền cho tài khoản đang hoạt động.', HttpStatus.CONFLICT);
    }
    const added: unknown[] = await em.query(
      `INSERT INTO user_roles (user_id, role, granted_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING role`,
      [userId, role, actorId === userId ? null : actorId],
    );
    if (added.length === 0) return false;
    if (role === 'DESIGNER') await ensureDesignerProfile(em, userId);
  }

  await new AdminAuditService().log(em, {
    actorUserId: actorId,
    action: revoke ? 'ROLE_REVOKE' : 'ROLE_GRANT',
    targetType: 'USER',
    targetId: userId,
    reason: change.reason,
    after: { role },
  });
  return true;
}
