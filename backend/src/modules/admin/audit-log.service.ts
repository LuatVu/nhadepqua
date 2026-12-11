import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { PageMetaDto } from '../posts/dto/post.dto.js';
import type { AuditLogDto, AuditLogQuery } from './dto/admin-users.dto.js';

/** Start of a Vietnam calendar day as a timestamptz expression (dates are YYYY-MM-DD). */
export const VN_DAY_START = (param: string) => `(${param}::date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'`;

/** Reading the admin audit log (UC-ADMIN-07); writing is AdminAuditService's. */
@Injectable()
export class AuditLogService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list(query: AuditLogQuery): Promise<{ data: AuditLogDto[]; meta: PageMetaDto }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (sql: (n: string) => string, value: unknown) => {
      params.push(value);
      where.push(sql(`$${params.length}`));
    };
    if (query.action) add((n) => `l.action = ${n}`, query.action);
    if (query.targetType) add((n) => `l.target_type = ${n}`, query.targetType);
    if (query.targetId) add((n) => `l.target_id = ${n}`, query.targetId);
    if (query.actor && /^[0-9a-f-]{36}$/i.test(query.actor)) add((n) => `l.actor_user_id = ${n}::uuid`, query.actor);
    if (query.from) add((n) => `l.created_at >= ${VN_DAY_START(n)}`, query.from.slice(0, 10));
    if (query.to) add((n) => `l.created_at < ${VN_DAY_START(n)} + interval '1 day'`, query.to.slice(0, 10));
    const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT l.id, l.actor_user_id, u.display_name AS actor_name, l.action, l.target_type, l.target_id, l.reason,
           l.before_data, l.after_data, l.created_at
         FROM admin_audit_logs l JOIN users u ON u.id = l.actor_user_id ${filter}
         ORDER BY l.created_at DESC, l.id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
        params,
      ) as Promise<
        {
          id: string;
          actor_user_id: string;
          actor_name: string;
          action: string;
          target_type: string;
          target_id: string;
          reason: string | null;
          before_data: unknown;
          after_data: unknown;
          created_at: Date;
        }[]
      >,
      this.db.query(`SELECT count(*)::int AS total FROM admin_audit_logs l ${filter}`, params) as Promise<{ total: number }[]>,
    ]);
    return {
      data: rows.map((row) => ({
        id: Number(row.id),
        actor: { id: row.actor_user_id, displayName: row.actor_name },
        action: row.action,
        targetType: row.target_type,
        targetId: row.target_id,
        reason: row.reason,
        before: row.before_data,
        after: row.after_data,
        createdAt: row.created_at.toISOString(),
      })),
      meta: { page, pageSize, total },
    };
  }

  /** Distinct actions seen so far, for the filter menu. */
  async actions(): Promise<string[]> {
    const rows: { action: string }[] = await this.db.query('SELECT DISTINCT action FROM admin_audit_logs ORDER BY action');
    return rows.map((row) => row.action);
  }
}
