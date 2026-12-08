import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

export interface AuditEntry {
  actorUserId: string;
  /** DESIGN_APPROVE, DESIGN_REJECT, PRODUCT_CREATE, PRODUCT_UPDATE, REPORT_RESOLVE... */
  action: string;
  targetType: string;
  targetId: string;
  reason?: string | null;
  before?: unknown;
  after?: unknown;
}

/** Every admin change is logged: who, when, what, why (security.md). Append-only table. */
@Injectable()
export class AdminAuditService {
  async log(em: EntityManager, entry: AuditEntry): Promise<void> {
    await em.query(
      `INSERT INTO admin_audit_logs (actor_user_id, action, target_type, target_id, reason, before_data, after_data)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        entry.actorUserId,
        entry.action,
        entry.targetType,
        entry.targetId,
        entry.reason ?? null,
        entry.before === undefined ? null : JSON.stringify(entry.before),
        entry.after === undefined ? null : JSON.stringify(entry.after),
      ],
    );
  }
}
