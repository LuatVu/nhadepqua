import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { Role } from '../users/roles.service.js';
import type { StaffMemberDto } from './dto/admin-users.dto.js';
import { changeRole } from './role-changes.js';

/** Staff and designer roles (UC-ADMIN-07, T54). The rules live in changeRole. */
@Injectable()
export class StaffService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list(): Promise<StaffMemberDto[]> {
    const rows: {
      user_id: string;
      display_name: string;
      email: string | null;
      role: Role;
      granted_at: Date;
      granted_by_name: string | null;
    }[] = await this.db.query(
      `SELECT r.user_id, u.display_name,
         coalesce(u.email, (SELECT i.email FROM auth_identities i WHERE i.user_id = u.id AND i.email IS NOT NULL ORDER BY i.created_at LIMIT 1)) AS email,
         r.role, r.granted_at, g.display_name AS granted_by_name
       FROM user_roles r JOIN users u ON u.id = r.user_id LEFT JOIN users g ON g.id = r.granted_by
       ORDER BY array_position(ARRAY['ADMIN','MODERATOR','DESIGNER'], r.role), r.granted_at`,
    );
    return rows.map((row) => ({
      userId: row.user_id,
      displayName: row.display_name,
      email: row.email,
      role: row.role,
      grantedAt: row.granted_at.toISOString(),
      grantedBy: row.granted_by_name,
    }));
  }

  /** Returns false when the user already had (or did not have) the role. */
  change(actorId: string, userId: string, role: Role, revoke: boolean, reason: string): Promise<boolean> {
    return this.db.transaction((em) => changeRole(em, { actorId, userId, role, revoke, reason }));
  }
}
