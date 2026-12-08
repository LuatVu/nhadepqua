import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';

export const ROLES = ['ADMIN', 'MODERATOR', 'DESIGNER'] as const;
export type Role = (typeof ROLES)[number];

/** Roles of a user (user_roles), read from the DB on each check so a change applies at once. */
@Injectable()
export class RolesService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async of(userId: string, em: EntityManager = this.db.manager): Promise<Role[]> {
    const rows: { role: Role }[] = await em.query('SELECT role FROM user_roles WHERE user_id = $1 ORDER BY role', [userId]);
    return rows.map((row) => row.role);
  }

  async hasAny(userId: string, roles: readonly Role[]): Promise<boolean> {
    if (roles.length === 0) return true;
    const rows: unknown[] = await this.db.query('SELECT 1 FROM user_roles WHERE user_id = $1 AND role = ANY($2) LIMIT 1', [
      userId,
      roles,
    ]);
    return rows.length > 0;
  }
}
