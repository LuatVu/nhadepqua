import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import { DataSource, EntityManager } from 'typeorm';
import { lockUser } from '../../common/user-lock.js';

const VN_TZ = 'Asia/Ho_Chi_Minh';
export const FREE_PACKAGE_CODE = 'FREE_MONTHLY';

export interface QuotaUse {
  userPackageId: string;
  /** true when this call found the idempotency key already spent (no second deduction) */
  replayed: boolean;
}

export interface QuotaBalance {
  packageCode: string;
  packageName: string;
  isFree: boolean;
  vipLevel: string;
  remaining: number;
  total: number;
  expiresAt: Date;
}

/**
 * The only code that changes package quotas (docs/conventions/payments.md). Each change:
 * one transaction, the user's row locked FOR UPDATE, a quota_entries row with a unique
 * idempotency key. Wallet money is LedgerService's; ChargeService puts the two in BR-01 order.
 */
@Injectable()
export class PackagesService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /**
   * Spends one post of `vipLevel` for `idempotencyKey` from the user's packages, inside
   * the caller's transaction (BR-01 steps 1–2: free package first, then the paid package
   * of the same level that expires soonest). Returns null when no package has quota left;
   * the caller then charges the wallet. Calling again with the same key spends nothing.
   */
  async tryConsume(
    em: EntityManager,
    userId: string,
    vipLevel: string,
    idempotencyKey: string,
    reference: { type: string; id: string },
    reason: 'POST_PUBLISH' | 'POST_RENEW' = 'POST_PUBLISH',
  ): Promise<QuotaUse | null> {
    await lockUser(em, userId);
    const spent = await this.findEntry(em, idempotencyKey);
    if (spent) return { userPackageId: spent, replayed: true };

    await this.ensureFreeMonthly(em, userId);
    const rows: { user_package_id: string }[] = await em.query(
      `SELECT q.user_package_id
       FROM user_package_quotas q
       JOIN user_packages up ON up.id = q.user_package_id
       WHERE up.user_id = $1 AND up.status = 'ACTIVE'
         AND up.starts_at <= now() AND up.expires_at > now()
         AND q.vip_level = $2 AND q.remaining > 0
       ORDER BY (up.source = 'FREE_MONTHLY') DESC, up.expires_at ASC
       LIMIT 1
       FOR UPDATE OF q`,
      [userId, vipLevel],
    );
    const source = rows[0];
    if (!source) return null;
    await em.query(
      `UPDATE user_package_quotas SET remaining = remaining - 1
       WHERE user_package_id = $1 AND vip_level = $2`,
      [source.user_package_id, vipLevel],
    );
    await em.query(
      `INSERT INTO quota_entries
         (id, user_package_id, vip_level, delta, reason, reference_type, reference_id, idempotency_key)
       VALUES ($1, $2, $3, -1, $4, $5, $6, $7)`,
      [uuidv7(), source.user_package_id, vipLevel, reason, reference.type, reference.id, idempotencyKey],
    );
    return { userPackageId: source.user_package_id, replayed: false };
  }

  /** The quota spent earlier under this key, if any (replay detection for callers). */
  findSpent(em: EntityManager, idempotencyKey: string): Promise<string | null> {
    return this.findEntry(em, idempotencyKey);
  }

  /**
   * Grants a bought package: one user_packages row per month (D5), each with the full
   * monthly quota for that month only (D7). Periods follow each other from `startsAt`.
   * Caller holds the user lock and has written the purchase row.
   */
  async grantPeriods(
    em: EntityManager,
    params: {
      userId: string;
      packageId: string;
      purchaseId: string;
      source: 'WALLET' | 'APPLE_IAP' | 'GOOGLE_PLAY' | 'ADMIN';
      startsAt: Date;
      months: number;
      firstPeriodIndex?: number;
    },
  ): Promise<{ startsAt: Date; expiresAt: Date }> {
    const quotas: { vip_level: string; quantity: number }[] = await em.query(
      'SELECT vip_level, quantity FROM package_quotas WHERE package_id = $1',
      [params.packageId],
    );
    let first: Date | null = null;
    let last: Date = params.startsAt;
    for (let month = 0; month < params.months; month++) {
      const periodIndex = (params.firstPeriodIndex ?? 1) + month;
      const [period]: { starts_at: Date; expires_at: Date }[] = await em.query(
        `SELECT $1::timestamptz + make_interval(months => $2) AS starts_at,
                $1::timestamptz + make_interval(months => $2 + 1) AS expires_at`,
        [params.startsAt, month],
      );
      const userPackageId = uuidv7();
      await em.query(
        `INSERT INTO user_packages (id, user_id, package_id, purchase_id, period_index, source, starts_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          userPackageId,
          params.userId,
          params.packageId,
          params.purchaseId,
          periodIndex,
          params.source,
          period.starts_at,
          period.expires_at,
        ],
      );
      for (const quota of quotas) {
        await em.query(
          'INSERT INTO user_package_quotas (user_package_id, vip_level, remaining) VALUES ($1, $2, $3)',
          [userPackageId, quota.vip_level, quota.quantity],
        );
        await em.query(
          `INSERT INTO quota_entries (id, user_package_id, vip_level, delta, reason, reference_type, reference_id, idempotency_key)
           VALUES ($1, $2, $3, $4, 'GRANT', 'PACKAGE_PURCHASE', $5, $6)`,
          [uuidv7(), userPackageId, quota.vip_level, quota.quantity, params.purchaseId,
            `GRANT:PURCHASE:${params.purchaseId}:${periodIndex}:${quota.vip_level}`],
        );
      }
      first ??= period.starts_at;
      last = period.expires_at;
    }
    return { startsAt: first ?? params.startsAt, expiresAt: last };
  }

  /** Remaining posts per active package and VIP level (grants this month's free package). */
  async balances(userId: string): Promise<QuotaBalance[]> {
    return this.db.transaction(async (em) => {
      await lockUser(em, userId);
      await this.ensureFreeMonthly(em, userId);
      const rows: {
        code: string;
        name: string;
        is_free: boolean;
        vip_level: string;
        remaining: number;
        total: number;
        expires_at: Date;
      }[] = await em.query(
        `SELECT p.code, p.name, p.is_free, q.vip_level, q.remaining,
                coalesce(pq.quantity, q.remaining) AS total, up.expires_at
         FROM user_packages up
         JOIN packages p ON p.id = up.package_id
         JOIN user_package_quotas q ON q.user_package_id = up.id
         JOIN vip_levels v ON v.code = q.vip_level
         LEFT JOIN package_quotas pq ON pq.package_id = p.id AND pq.vip_level = q.vip_level
         WHERE up.user_id = $1 AND up.status = 'ACTIVE'
           AND up.starts_at <= now() AND up.expires_at > now()
         ORDER BY p.is_free DESC, up.expires_at ASC, v.rank DESC`,
        [userId],
      );
      return rows.map((row) => ({
        packageCode: row.code,
        packageName: row.name,
        isFree: row.is_free,
        vipLevel: row.vip_level,
        remaining: Number(row.remaining),
        total: Number(row.total),
        expiresAt: row.expires_at,
      }));
    });
  }

  /**
   * This Vietnam calendar month's free package, created on first need. Its quota is for
   * this month only (D7: no carry-over). Caller holds the user lock.
   */
  private async ensureFreeMonthly(em: EntityManager, userId: string): Promise<void> {
    const [month]: { starts_at: Date; expires_at: Date; label: string }[] = await em.query(
      `SELECT (date_trunc('month', now() AT TIME ZONE $1) AT TIME ZONE $1) AS starts_at,
              ((date_trunc('month', now() AT TIME ZONE $1) + interval '1 month') AT TIME ZONE $1) AS expires_at,
              to_char(now() AT TIME ZONE $1, 'YYYY-MM') AS label`,
      [VN_TZ],
    );
    const existing: unknown[] = await em.query(
      `SELECT 1 FROM user_packages WHERE user_id = $1 AND source = 'FREE_MONTHLY' AND starts_at = $2`,
      [userId, month.starts_at],
    );
    if (existing.length) return;
    const [pkg]: { id: string }[] = await em.query(
      'SELECT id FROM packages WHERE code = $1 AND is_active',
      [FREE_PACKAGE_CODE],
    );
    if (!pkg) return;
    const userPackageId = uuidv7();
    await em.query(
      `INSERT INTO user_packages (id, user_id, package_id, source, starts_at, expires_at)
       VALUES ($1, $2, $3, 'FREE_MONTHLY', $4, $5)`,
      [userPackageId, userId, pkg.id, month.starts_at, month.expires_at],
    );
    const quotas: { vip_level: string; quantity: number }[] = await em.query(
      'SELECT vip_level, quantity FROM package_quotas WHERE package_id = $1',
      [pkg.id],
    );
    for (const quota of quotas) {
      await em.query(
        'INSERT INTO user_package_quotas (user_package_id, vip_level, remaining) VALUES ($1, $2, $3)',
        [userPackageId, quota.vip_level, quota.quantity],
      );
      await em.query(
        `INSERT INTO quota_entries (id, user_package_id, vip_level, delta, reason, idempotency_key)
         VALUES ($1, $2, $3, $4, 'GRANT', $5)`,
        [uuidv7(), userPackageId, quota.vip_level, quota.quantity, `GRANT:FREE_MONTHLY:${userId}:${month.label}:${quota.vip_level}`],
      );
    }
  }

  private async findEntry(em: EntityManager, idempotencyKey: string): Promise<string | null> {
    const rows: { user_package_id: string }[] = await em.query(
      'SELECT user_package_id FROM quota_entries WHERE idempotency_key = $1',
      [idempotencyKey],
    );
    return rows[0]?.user_package_id ?? null;
  }
}
