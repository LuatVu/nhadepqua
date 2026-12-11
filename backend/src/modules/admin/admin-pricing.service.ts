import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import type { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { FEE_ACTION_LABELS, FEES_WITH_DURATION, type FeeAction, FeesService } from '../billing/fees.service.js';
import { weightedPrice } from '../billing/pricing.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { AdminAuditService } from './admin-audit.service.js';
import type {
  AdminFeeDto,
  AdminFeeHistoryDto,
  AdminPackageDto,
  CreatePackageBody,
  FeeChangeBody,
  PackageBody,
  PricePreviewBody,
  PricePreviewDto,
} from './dto/admin-pricing.dto.js';
import { FEE_ACTIONS } from './dto/admin-pricing.dto.js';

const invalid = (field: string, message: string) =>
  new AppException('VALIDATION_ERROR', message, HttpStatus.BAD_REQUEST, { fields: [{ field, message }] });

interface FeeRow {
  id: string;
  action: FeeAction;
  vip_level: string | null;
  amount: string | null;
  base_action: FeeAction | null;
  price_percent: string | null;
  duration_days: number | null;
  active_from: Date;
  active_to: Date | null;
  created_by_name?: string | null;
}

interface PackageRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthly_price: string;
  is_free: boolean;
  is_active: boolean;
  sort_order: number;
  active_subscriptions: number;
}

/** Fee schedule and package configuration (UC-ADMIN-02; D1, D5, D6, D8; A4, A5). */
@Injectable()
export class AdminPricingService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly fees: FeesService,
    private readonly catalog: CatalogService,
    private readonly audit: AdminAuditService,
  ) {}

  async listFees(): Promise<AdminFeeDto[]> {
    const [rows, snapshot] = await Promise.all([
      this.db.query(`SELECT * FROM fee_schedules WHERE active_to IS NULL`) as Promise<FeeRow[]>,
      this.catalog.get(),
    ]);
    const vipRank = (code: string | null) => snapshot.vipLevels.find((v) => v.code === code)?.rank ?? -1;
    const vip = (code: string | null) =>
      code ? { code, label: snapshot.vipLevels.find((v) => v.code === code)?.label ?? code } : null;
    const action = (code: FeeAction) => ({ code, label: FEE_ACTION_LABELS[code] ?? code });
    const sorted = rows.sort(
      (a, b) => FEE_ACTIONS.indexOf(a.action) - FEE_ACTIONS.indexOf(b.action) || vipRank(b.vip_level) - vipRank(a.vip_level),
    );
    return Promise.all(
      sorted.map(async (row) => ({
        id: row.id,
        action: action(row.action),
        vipLevel: vip(row.vip_level),
        amount: row.amount === null ? null : Number(row.amount),
        baseAction: row.base_action ? action(row.base_action) : null,
        pricePercent: row.price_percent === null ? null : Number(row.price_percent),
        effectiveAmount: await this.fees.fee(row.action, row.vip_level).then(
          (fee) => fee.amount,
          () => null,
        ),
        durationDays: row.duration_days,
        activeFrom: row.active_from.toISOString(),
      })),
    );
  }

  async feeHistory(action: FeeAction, vipLevel: string | null): Promise<AdminFeeHistoryDto[]> {
    const rows: FeeRow[] = await this.db.query(
      `SELECT f.*, u.display_name AS created_by_name FROM fee_schedules f LEFT JOIN users u ON u.id = f.created_by
       WHERE f.action = $1 AND f.vip_level IS NOT DISTINCT FROM $2 ORDER BY f.active_from DESC LIMIT 100`,
      [action, vipLevel],
    );
    return rows.map((row) => ({
      id: row.id,
      amount: row.amount === null ? null : Number(row.amount),
      baseAction: row.base_action,
      pricePercent: row.price_percent === null ? null : Number(row.price_percent),
      durationDays: row.duration_days,
      activeFrom: row.active_from.toISOString(),
      activeTo: row.active_to?.toISOString() ?? null,
      createdBy: row.created_by_name ?? null,
    }));
  }

  /**
   * Replaces the fee in force with a new row from now on: the old row gets active_to, so
   * the price history stays (D1). Charges after the commit use the new fee.
   */
  async changeFee(actorId: string, body: FeeChangeBody): Promise<AdminFeeDto[]> {
    const vipLevel = body.vipLevel ?? null;
    await this.validateFee(body, vipLevel);
    await this.db.transaction(async (em) => {
      const [current]: FeeRow[] = await em.query(
        `SELECT * FROM fee_schedules WHERE action = $1 AND vip_level IS NOT DISTINCT FROM $2 AND active_to IS NULL FOR UPDATE`,
        [body.action, vipLevel],
      );
      if (current) await em.query('UPDATE fee_schedules SET active_to = now() WHERE id = $1', [current.id]);
      const weighted = body.baseAction != null;
      const id = uuidv7();
      await em.query(
        `INSERT INTO fee_schedules (id, action, vip_level, amount, base_action, price_percent, duration_days, active_from, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now(), $8)`,
        [
          id,
          body.action,
          vipLevel,
          weighted ? null : body.amount,
          weighted ? body.baseAction : null,
          weighted ? body.pricePercent!.toFixed(2) : null,
          FEES_WITH_DURATION.includes(body.action) ? body.durationDays : null,
          actorId,
        ],
      );
      // A weighted fee must still resolve (base in force, no cycle).
      await this.fees.fee(body.action, vipLevel, em).catch(() => {
        throw invalid('baseAction', 'Phí gốc chưa có mức đang áp dụng cho cấp tin này.');
      });
      await this.audit.log(em, {
        actorUserId: actorId,
        action: 'FEE_CHANGE',
        targetType: 'FEE',
        targetId: `${body.action}:${vipLevel ?? '-'}`,
        reason: body.reason,
        before: current ? feeSnapshot(current) : null,
        after: { id, amount: weighted ? null : body.amount, baseAction: body.baseAction ?? null, pricePercent: body.pricePercent ?? null, durationDays: body.durationDays ?? null },
      });
    });
    return this.listFees();
  }

  async listPackages(): Promise<AdminPackageDto[]> {
    const rows: PackageRow[] = await this.db.query(`${PACKAGE_SELECT} ORDER BY p.sort_order, p.code`);
    return this.packageDtos(rows);
  }

  async getPackage(id: string, em: EntityManager = this.db.manager): Promise<AdminPackageDto> {
    const rows: PackageRow[] = await em.query(`${PACKAGE_SELECT} WHERE p.id = $1`, [id]);
    if (!rows.length) throw packageNotFound();
    return (await this.packageDtos(rows, em))[0];
  }

  async createPackage(actorId: string, body: CreatePackageBody): Promise<AdminPackageDto> {
    await this.validatePackage(body, false);
    const id = uuidv7();
    await this.db.transaction(async (em) => {
      const [taken]: unknown[] = await em.query('SELECT 1 FROM packages WHERE code = $1', [body.code]);
      if (taken) throw new AppException('PACKAGE_CODE_TAKEN', 'Mã gói đã tồn tại.', HttpStatus.CONFLICT);
      await em.query(
        `INSERT INTO packages (id, code, name, description, monthly_price, is_free, is_active, sort_order) VALUES ($1, $2, $3, $4, $5, false, $6, $7)`,
        [id, body.code, body.name.trim(), body.description?.trim() || null, body.monthlyPrice, body.isActive, body.sortOrder],
      );
      await this.writeTerms(em, id, body);
      await this.audit.log(em, {
        actorUserId: actorId,
        action: 'PACKAGE_CREATE',
        targetType: 'PACKAGE',
        targetId: id,
        reason: body.reason,
        after: packageInput(body),
      });
    });
    return this.getPackage(id);
  }

  /**
   * Edits a package. Quotas apply to months that start after the change; prices to the next
   * purchase or renewal (A5). A term left out is turned off, never deleted.
   */
  async updatePackage(actorId: string, id: string, body: PackageBody): Promise<AdminPackageDto> {
    return this.db.transaction(async (em) => {
      const [row]: { is_free: boolean; code: string }[] = await em.query('SELECT is_free, code FROM packages WHERE id = $1 FOR UPDATE', [id]);
      if (!row) throw packageNotFound();
      await this.validatePackage(body, row.is_free);
      const before = await this.getPackage(id, em);
      await em.query(
        `UPDATE packages SET name = $2, description = $3, monthly_price = $4, is_active = $5, sort_order = $6 WHERE id = $1`,
        [id, body.name.trim(), body.description?.trim() || null, row.is_free ? 0 : body.monthlyPrice, row.is_free ? true : body.isActive, body.sortOrder],
      );
      await this.writeTerms(em, id, row.is_free ? { ...body, prices: [] } : body);
      await this.audit.log(em, {
        actorUserId: actorId,
        action: 'PACKAGE_UPDATE',
        targetType: 'PACKAGE',
        targetId: id,
        reason: body.reason,
        before,
        after: packageInput(body),
      });
      return this.getPackage(id, em);
    });
  }

  /** Prices as the server computes them (D6, D8), for the form while typing. */
  previewPrices(body: PricePreviewBody): PricePreviewDto[] {
    return body.prices.map((term) => ({
      months: term.months,
      pricePercent: term.pricePercent,
      amount: weightedPrice(body.monthlyPrice, term.months, term.pricePercent.toFixed(2)),
    }));
  }

  private async validateFee(body: FeeChangeBody, vipLevel: string | null): Promise<void> {
    const snapshot = await this.catalog.get();
    const isPost = body.action.startsWith('POST_');
    if (isPost && !vipLevel) throw invalid('vipLevel', 'Phí tin đăng cần chọn cấp tin.');
    if (!isPost && vipLevel) throw invalid('vipLevel', 'Phí landing page không theo cấp tin.');
    if (vipLevel && !snapshot.vipLevels.some((v) => v.code === vipLevel)) throw invalid('vipLevel', 'Cấp tin không hợp lệ.');
    if (body.action === 'POST_UPGRADE' && vipLevel === 'NORMAL') throw invalid('vipLevel', 'Không có phí nâng lên tin thường.');
    const weighted = body.baseAction != null;
    if (weighted) {
      if (body.baseAction === body.action) throw invalid('baseAction', 'Phí gốc phải là một phí khác.');
      if (body.pricePercent == null) throw invalid('pricePercent', 'Nhập trọng số (%).');
      if (feeGroup(body.baseAction!) !== feeGroup(body.action)) {
        throw invalid('baseAction', 'Phí gốc phải cùng loại (tin đăng, trang dự án, trang môi giới hoặc trang doanh nghiệp).');
      }
    } else {
      if (body.amount == null) throw invalid('amount', 'Nhập số tiền.');
      if (body.amount % 1000 !== 0) throw invalid('amount', 'Số tiền phải là bội của 1.000đ.');
    }
    if (FEES_WITH_DURATION.includes(body.action) && !body.durationDays) throw invalid('durationDays', 'Nhập số ngày hiển thị.');
  }

  private async validatePackage(body: PackageBody, isFree: boolean): Promise<void> {
    const snapshot = await this.catalog.get();
    const vipCodes = new Set(snapshot.vipLevels.map((v) => v.code));
    const seenVip = new Set<string>();
    for (const quota of body.quotas) {
      if (!vipCodes.has(quota.vipLevel)) throw invalid('quotas', `Cấp tin ${quota.vipLevel} không hợp lệ.`);
      if (seenVip.has(quota.vipLevel)) throw invalid('quotas', 'Mỗi cấp tin chỉ khai báo một lần.');
      seenVip.add(quota.vipLevel);
    }
    if (!body.quotas.some((q) => q.quantity > 0)) throw invalid('quotas', 'Gói cần ít nhất một lượt đăng tin.');
    if (isFree) return;
    if (body.monthlyPrice <= 0 || body.monthlyPrice % 1000 !== 0) throw invalid('monthlyPrice', 'Giá 1 tháng phải lớn hơn 0 và là bội của 1.000đ.');
    const seenTerm = new Set<string>();
    for (const term of body.prices) {
      const key = `${term.months}:${term.isSubscription}`;
      if (seenTerm.has(key)) throw invalid('prices', 'Mỗi kỳ hạn chỉ khai báo một lần.');
      seenTerm.add(key);
      if (term.isSubscription && term.months !== 1) throw invalid('prices', 'Gói tự gia hạn tính theo từng tháng.');
    }
    if (body.isActive && !body.prices.some((p) => p.isActive)) throw invalid('prices', 'Gói đang bán cần ít nhất một kỳ hạn đang bật.');
  }

  /** Quotas replaced; terms upserted by (months, subscription), missing ones turned off. */
  private async writeTerms(em: EntityManager, packageId: string, body: PackageBody): Promise<void> {
    await em.query('DELETE FROM package_quotas WHERE package_id = $1', [packageId]);
    for (const quota of body.quotas.filter((q) => q.quantity > 0)) {
      await em.query('INSERT INTO package_quotas (package_id, vip_level, quantity) VALUES ($1, $2, $3)', [
        packageId,
        quota.vipLevel,
        quota.quantity,
      ]);
    }
    await em.query('UPDATE package_prices SET is_active = false WHERE package_id = $1', [packageId]);
    for (const term of body.prices) {
      await em.query(
        `INSERT INTO package_prices (id, package_id, months, price_percent, is_subscription, is_active)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (package_id, months, is_subscription) DO UPDATE SET price_percent = EXCLUDED.price_percent, is_active = EXCLUDED.is_active`,
        [uuidv7(), packageId, term.months, term.pricePercent.toFixed(2), term.isSubscription, term.isActive],
      );
    }
  }

  private async packageDtos(rows: PackageRow[], em: EntityManager = this.db.manager): Promise<AdminPackageDto[]> {
    const ids = rows.map((row) => row.id);
    const [quotas, prices, snapshot] = await Promise.all([
      em.query('SELECT package_id, vip_level, quantity FROM package_quotas WHERE package_id = ANY($1::uuid[])', [ids]) as Promise<
        { package_id: string; vip_level: string; quantity: number }[]
      >,
      em.query(
        `SELECT id, package_id, months, price_percent, is_subscription, is_active FROM package_prices
         WHERE package_id = ANY($1::uuid[]) ORDER BY is_subscription, months`,
        [ids],
      ) as Promise<{ id: string; package_id: string; months: number; price_percent: string; is_subscription: boolean; is_active: boolean }[]>,
      this.catalog.get(),
    ]);
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      monthlyPrice: Number(row.monthly_price),
      isFree: row.is_free,
      isActive: row.is_active,
      sortOrder: row.sort_order,
      quotas: snapshot.vipLevels.map((v) => ({
        vipLevel: { code: v.code, label: v.label },
        quantity: quotas.find((q) => q.package_id === row.id && q.vip_level === v.code)?.quantity ?? 0,
      })),
      prices: row.is_free
        ? []
        : prices
            .filter((p) => p.package_id === row.id)
            .map((p) => ({
              id: p.id,
              months: p.months,
              isSubscription: p.is_subscription,
              pricePercent: Number(p.price_percent),
              isActive: p.is_active,
              amount: weightedPrice(row.monthly_price, p.months, p.price_percent),
            })),
      activeSubscriptions: row.active_subscriptions,
    }));
  }
}

const PACKAGE_SELECT = `
  SELECT p.id, p.code, p.name, p.description, p.monthly_price, p.is_free, p.is_active, p.sort_order,
    (SELECT count(*)::int FROM subscriptions s JOIN package_prices pp ON pp.id = s.package_price_id
     WHERE pp.package_id = p.id AND s.status IN ('ACTIVE','GRACE_PERIOD') AND s.auto_renew) AS active_subscriptions
  FROM packages p`;

const packageNotFound = () => new AppException('PACKAGE_NOT_FOUND', 'Không tìm thấy gói.', HttpStatus.NOT_FOUND);

const feeSnapshot = (row: FeeRow) => ({
  id: row.id,
  amount: row.amount === null ? null : Number(row.amount),
  baseAction: row.base_action,
  pricePercent: row.price_percent === null ? null : Number(row.price_percent),
  durationDays: row.duration_days,
});

const packageInput = (body: PackageBody) => ({
  name: body.name,
  description: body.description ?? null,
  monthlyPrice: body.monthlyPrice,
  isActive: body.isActive,
  sortOrder: body.sortOrder,
  quotas: body.quotas,
  prices: body.prices,
});

/** POST, PROJECT, AGENT_PAGE or BUSINESS_PAGE: a weighted fee is based on a fee of its own group. */
function feeGroup(action: string): string {
  return action.replace(/_(PUBLISH|RENEW|BUMP|UPGRADE)$/, '');
}
