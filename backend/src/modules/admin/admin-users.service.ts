import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import { AuthService } from '../auth/auth.service.js';
import { LedgerService, type WalletState } from '../billing/ledger.service.js';
import { CatalogService } from '../catalog/catalog.service.js';
import type { PageMetaDto } from '../posts/dto/post.dto.js';
import { RolesService, type Role } from '../users/roles.service.js';
import { entryDto } from '../wallet/wallet-entry.js';
import { AdminAuditService } from './admin-audit.service.js';
import { AuditLogService } from './audit-log.service.js';
import type {
  AdminUserDetailDto,
  AdminUserSummaryDto,
  AdminUsersQuery,
  AdminWalletDto,
  StatusCountDto,
  WalletAdjustBody,
} from './dto/admin-users.dto.js';
import type { WalletEntryDto } from '../wallet/dto/wallet.dto.js';

const STAFF_ROLES: Role[] = ['ADMIN', 'MODERATOR'];

export const userNotFound = () => new AppException('USER_NOT_FOUND', 'Không tìm thấy người dùng.', HttpStatus.NOT_FOUND);

interface SummaryRow {
  id: string;
  display_name: string;
  email: string | null;
  phone: string | null;
  status: string;
  avatar_key: string | null;
  providers: string[] | null;
  roles: Role[] | null;
  main_balance: string | null;
  promo_balance: string | null;
  promo_expires_at: Date | null;
  is_frozen: boolean | null;
  visible_posts: number;
  created_at: Date;
  last_login_at: Date | null;
}

const SUMMARY_SELECT = `
  SELECT u.id, u.display_name, u.email, u.phone, u.status, u.avatar_key, u.created_at, u.last_login_at,
    (SELECT array_agg(DISTINCT i.provider) FROM auth_identities i WHERE i.user_id = u.id) AS providers,
    (SELECT array_agg(r.role ORDER BY r.role) FROM user_roles r WHERE r.user_id = u.id) AS roles,
    w.main_balance, w.promo_balance, w.promo_expires_at, w.is_frozen,
    (SELECT count(*)::int FROM posts p WHERE p.user_id = u.id AND p.status = 'PUBLISHED'
       AND p.deleted_at IS NULL AND p.expires_at > now()) AS visible_posts
  FROM users u LEFT JOIN wallets w ON w.user_id = u.id`;

const toWallet = (w: WalletState): AdminWalletDto => ({
  mainBalance: w.mainBalance,
  promoBalance: w.promoBalance,
  promoExpiresAt: w.promoExpiresAt?.toISOString() ?? null,
  isFrozen: w.isFrozen,
});

/** User management for administrators (UC-ADMIN-01). */
@Injectable()
export class AdminUsersService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly ledger: LedgerService,
    private readonly auth: AuthService,
    private readonly roles: RolesService,
    private readonly audit: AdminAuditService,
    private readonly auditLogs: AuditLogService,
    private readonly catalog: CatalogService,
    private readonly media: MediaUrlService,
  ) {}

  async list(query: AdminUsersQuery): Promise<{ data: AdminUserSummaryDto[]; meta: PageMetaDto }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (sql: (n: string) => string, value: unknown) => {
      params.push(value);
      where.push(sql(`$${params.length}`));
    };
    const q = query.q?.trim();
    if (q) {
      if (/^[0-9a-f-]{36}$/i.test(q)) add((n) => `u.id = ${n}::uuid`, q);
      else
        add(
          (n) => `(u.display_name ILIKE ${n} OR u.email ILIKE ${n} OR u.phone ILIKE ${n}
            OR EXISTS (SELECT 1 FROM auth_identities i WHERE i.user_id = u.id AND i.email ILIKE ${n}))`,
          `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`,
        );
    }
    if (query.status) add((n) => `u.status = ${n}`, query.status);
    if (query.role) add((n) => `EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = ${n})`, query.role);
    if (query.frozen) where.push('w.is_frozen');
    const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(`${SUMMARY_SELECT} ${filter} ORDER BY u.created_at DESC, u.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, params) as Promise<
        SummaryRow[]
      >,
      this.db.query(`SELECT count(*)::int AS total FROM users u LEFT JOIN wallets w ON w.user_id = u.id ${filter}`, params) as Promise<
        { total: number }[]
      >,
    ]);
    return { data: rows.map((row) => this.summary(row)), meta: { page, pageSize, total } };
  }

  async get(id: string): Promise<AdminUserDetailDto> {
    const [row]: SummaryRow[] = await this.db.query(`${SUMMARY_SELECT} WHERE u.id = $1`, [id]);
    if (!row) throw userNotFound();
    const snapshot = await this.catalog.get();
    const vipLabel = (code: string) => snapshot.vipLevels.find((v) => v.code === code)?.label ?? code;
    const [identities, packages, quotas, subscriptions, posts, designs, sameEmail, entries, audit] = await Promise.all([
      this.db.query('SELECT provider, email, last_used_at FROM auth_identities WHERE user_id = $1 ORDER BY created_at', [id]) as Promise<
        { provider: string; email: string | null; last_used_at: Date | null }[]
      >,
      this.db.query(
        `SELECT up.id, p.name, p.is_free, up.starts_at, up.expires_at FROM user_packages up JOIN packages p ON p.id = up.package_id
         WHERE up.user_id = $1 AND up.status = 'ACTIVE' AND up.expires_at > now() AND up.starts_at <= now()
         ORDER BY p.is_free DESC, up.expires_at`,
        [id],
      ) as Promise<{ id: string; name: string; is_free: boolean; starts_at: Date; expires_at: Date }[]>,
      this.db.query(
        `SELECT q.user_package_id, q.vip_level, q.remaining, coalesce(pq.quantity, q.remaining) AS total
         FROM user_package_quotas q JOIN user_packages up ON up.id = q.user_package_id
         LEFT JOIN package_quotas pq ON pq.package_id = up.package_id AND pq.vip_level = q.vip_level
         JOIN vip_levels v ON v.code = q.vip_level
         WHERE up.user_id = $1 AND up.status = 'ACTIVE' AND up.expires_at > now() ORDER BY v.rank DESC`,
        [id],
      ) as Promise<{ user_package_id: string; vip_level: string; remaining: number; total: number }[]>,
      this.db.query(
        `SELECT p.name, pp.months, s.channel, s.status, s.auto_renew, s.current_period_end
         FROM subscriptions s JOIN package_prices pp ON pp.id = s.package_price_id JOIN packages p ON p.id = pp.package_id
         WHERE s.user_id = $1 ORDER BY s.created_at DESC LIMIT 10`,
        [id],
      ) as Promise<{ name: string; months: number; channel: string; status: string; auto_renew: boolean; current_period_end: Date }[]>,
      this.db.query(
        `SELECT CASE WHEN deleted_at IS NOT NULL THEN 'DELETED' ELSE status END AS status, count(*)::int AS total
         FROM posts WHERE user_id = $1 GROUP BY 1 ORDER BY 1`,
        [id],
      ) as Promise<StatusCountDto[]>,
      this.db.query(
        `SELECT CASE WHEN deleted_at IS NOT NULL THEN 'DELETED' ELSE status END AS status, count(*)::int AS total
         FROM designs WHERE designer_user_id = $1 GROUP BY 1 ORDER BY 1`,
        [id],
      ) as Promise<StatusCountDto[]>,
      this.db.query(
        `WITH mine AS (
           SELECT lower(email) AS e FROM users WHERE id = $1 AND email IS NOT NULL
           UNION SELECT lower(email) FROM auth_identities WHERE user_id = $1 AND email IS NOT NULL AND NOT email_is_private_relay)
         SELECT DISTINCT u.id, u.display_name, u.status FROM users u LEFT JOIN auth_identities i ON i.user_id = u.id
         WHERE u.id <> $1 AND u.deleted_at IS NULL
           AND (lower(u.email) IN (SELECT e FROM mine) OR lower(i.email) IN (SELECT e FROM mine))
         LIMIT 10`,
        [id],
      ) as Promise<{ id: string; display_name: string; status: string }[]>,
      this.ledger.entries(id, 1, 20),
      this.auditLogs.list({ targetType: 'USER', targetId: id, pageSize: 20 }),
    ]);
    return {
      ...this.summary(row),
      avatarUrl: this.media.url(row.avatar_key),
      identities: identities.map((i) => ({ provider: i.provider, email: i.email, lastUsedAt: i.last_used_at?.toISOString() ?? null })),
      wallet: toWallet({
        mainBalance: Number(row.main_balance ?? 0),
        promoBalance: Number(row.promo_balance ?? 0),
        promoExpiresAt: row.promo_expires_at,
        isFrozen: row.is_frozen ?? false,
      }),
      packages: packages.map((p) => ({
        packageName: p.name,
        isFree: p.is_free,
        startsAt: p.starts_at.toISOString(),
        expiresAt: p.expires_at.toISOString(),
        quotas: quotas
          .filter((q) => q.user_package_id === p.id)
          .map((q) => ({ vipLevel: { code: q.vip_level, label: vipLabel(q.vip_level) }, remaining: q.remaining, total: q.total })),
      })),
      subscriptions: subscriptions.map((s) => ({
        packageName: s.name,
        months: s.months,
        channel: s.channel,
        status: s.status,
        autoRenew: s.auto_renew,
        currentPeriodEnd: s.current_period_end.toISOString(),
      })),
      posts,
      designs,
      sameEmailUsers: sameEmail.map((u) => ({ id: u.id, displayName: u.display_name, status: u.status })),
      recentEntries: entries.rows.map(entryDto),
      recentAudit: audit.data,
    };
  }

  async walletEntries(id: string, page: number, pageSize: number): Promise<{ data: WalletEntryDto[]; meta: PageMetaDto }> {
    await this.requireUser(id);
    const { rows, total } = await this.ledger.entries(id, page, pageSize);
    return { data: rows.map(entryDto), meta: { page, pageSize, total } };
  }

  /**
   * Locks the account: sign-in refused, every session ended, public content hidden (A1).
   * Staff accounts (ADMIN, MODERATOR) lose their role first; nobody locks themselves.
   */
  async lock(actorId: string, id: string, reason: string): Promise<AdminUserDetailDto> {
    if (actorId === id) throw new AppException('CANNOT_LOCK_SELF', 'Không thể tự khoá tài khoản của mình.', HttpStatus.CONFLICT);
    await this.db.transaction(async (em) => {
      const user = await this.requireUser(id, em);
      if (user.status === 'DELETED') throw deletedUser();
      const staff = (await this.roles.of(id, em)).filter((role) => STAFF_ROLES.includes(role));
      if (staff.length) {
        throw new AppException('STAFF_ACCOUNT', 'Tài khoản nhân viên: gỡ quyền quản trị trước khi khoá.', HttpStatus.CONFLICT, {
          roles: staff,
        });
      }
      if (user.status === 'LOCKED') return;
      await em.query(`UPDATE users SET status = 'LOCKED' WHERE id = $1`, [id]);
      await this.audit.log(em, { actorUserId: actorId, action: 'USER_LOCK', targetType: 'USER', targetId: id, reason });
    });
    // After the commit: the access token stops working at once (only ACTIVE users load).
    await this.auth.logoutAll(id);
    return this.get(id);
  }

  async unlock(actorId: string, id: string, reason: string): Promise<AdminUserDetailDto> {
    await this.db.transaction(async (em) => {
      const user = await this.requireUser(id, em);
      if (user.status === 'DELETED') throw deletedUser();
      if (user.status !== 'LOCKED') return;
      await em.query(`UPDATE users SET status = 'ACTIVE' WHERE id = $1`, [id]);
      await this.audit.log(em, { actorUserId: actorId, action: 'USER_UNLOCK', targetType: 'USER', targetId: id, reason });
    });
    return this.get(id);
  }

  /** Adds to or takes from a balance through the ledger (UC-ADMIN-01, A2). */
  async adjustWallet(actorId: string, id: string, body: WalletAdjustBody, clientKey: string): Promise<AdminWalletDto> {
    const promoExpiresAt = body.promoExpiresAt ? new Date(body.promoExpiresAt) : null;
    if (body.balanceType === 'PROMO' && body.direction === 'CREDIT' && (!promoExpiresAt || promoExpiresAt <= new Date())) {
      throw new AppException('VALIDATION_ERROR', 'Cộng tiền khuyến mãi cần ngày hết hạn trong tương lai.', HttpStatus.BAD_REQUEST, {
        fields: [{ field: 'promoExpiresAt', message: 'Chọn ngày hết hạn trong tương lai.' }],
      });
    }
    const amount = body.direction === 'CREDIT' ? body.amount : -body.amount;
    return this.db.transaction(async (em) => {
      const user = await this.requireUser(id, em);
      if (user.status === 'DELETED') throw deletedUser();
      const result = await this.ledger.adjust(em, id, {
        balanceType: body.balanceType,
        amount,
        key: `ADMIN_ADJUST:${id}:${clientKey}`,
        actorId,
        note: body.reason,
        promoExpiresAt,
      });
      if (!result.replayed) {
        await this.audit.log(em, {
          actorUserId: actorId,
          action: 'WALLET_ADJUST',
          targetType: 'USER',
          targetId: id,
          reason: body.reason,
          after: { balanceType: body.balanceType, amount, promoExpiresAt: body.promoExpiresAt ?? null },
        });
      }
      return toWallet(result.wallet);
    });
  }

  async unfreezeWallet(actorId: string, id: string, reason: string): Promise<AdminWalletDto> {
    return this.db.transaction(async (em) => {
      await this.requireUser(id, em);
      const before = await this.ledger.lockWallet(em, id);
      const wallet = await this.ledger.unfreeze(em, id);
      if (before.isFrozen) {
        await this.audit.log(em, { actorUserId: actorId, action: 'WALLET_UNFREEZE', targetType: 'USER', targetId: id, reason });
      }
      return toWallet(wallet);
    });
  }

  private async requireUser(id: string, em = this.db.manager): Promise<{ status: string }> {
    const [user]: { status: string }[] = await em.query('SELECT status FROM users WHERE id = $1', [id]);
    if (!user) throw userNotFound();
    return user;
  }

  private summary(row: SummaryRow): AdminUserSummaryDto {
    return {
      id: row.id,
      displayName: row.display_name,
      email: row.email,
      phone: row.phone,
      status: row.status,
      providers: row.providers ?? [],
      roles: row.roles ?? [],
      mainBalance: Number(row.main_balance ?? 0),
      promoBalance: Number(row.promo_balance ?? 0),
      walletFrozen: row.is_frozen ?? false,
      visiblePosts: row.visible_posts,
      createdAt: row.created_at.toISOString(),
      lastLoginAt: row.last_login_at?.toISOString() ?? null,
    };
  }
}

const deletedUser = () => new AppException('USER_DELETED', 'Tài khoản đã bị xoá.', HttpStatus.CONFLICT);
