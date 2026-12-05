import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { LedgerService } from '../billing/ledger.service.js';
import { weightedPrice } from '../billing/pricing.js';
import { CatalogService } from '../catalog/catalog.service.js';
import type {
  MyPackagesResponseDto,
  PackageDto,
  PackagePurchaseDto,
  SubscriptionDto,
} from './dto/packages.dto.js';
import { PackagesService } from './packages.service.js';

interface PriceRow {
  id: string;
  package_id: string;
  months: number;
  price_percent: string;
  is_subscription: boolean;
  monthly_price: string;
  code: string;
  name: string;
}

interface SubscriptionRow {
  id: string;
  user_id: string;
  package_price_id: string;
  status: string;
  auto_renew: boolean;
  current_period_start: Date;
  current_period_end: Date;
  canceled_at: Date | null;
}

const priceNotFound = () =>
  new AppException('PACKAGE_PRICE_NOT_FOUND', 'Gói hoặc kỳ hạn này không còn bán.', HttpStatus.NOT_FOUND);
const subscriptionNotFound = () =>
  new AppException('SUBSCRIPTION_NOT_FOUND', 'Không tìm thấy gói tự gia hạn.', HttpStatus.NOT_FOUND);

export type RenewalOutcome = 'RENEWED' | 'CANCELED' | 'EXPIRED' | 'SKIPPED';

/**
 * Buying packages from the wallet (UC-PACKAGE-02) and wallet subscriptions that renew
 * each period (UC-PACKAGE-03). Money goes through LedgerService, quota through
 * PackagesService; both in one transaction.
 */
@Injectable()
export class PackagePurchasesService {
  private readonly logger = new Logger(PackagePurchasesService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly ledger: LedgerService,
    private readonly packages: PackagesService,
    private readonly catalog: CatalogService,
  ) {}

  /** Active packages with monthly quotas and the price of each term (UC-PACKAGE-01). */
  async list(): Promise<PackageDto[]> {
    const [packages, quotas, prices, snapshot] = await Promise.all([
      this.db.query(
        `SELECT id, code, name, description, is_free, monthly_price FROM packages
         WHERE is_active ORDER BY sort_order, code`,
      ) as Promise<{ id: string; code: string; name: string; description: string | null; is_free: boolean; monthly_price: string }[]>,
      this.db.query(
        `SELECT q.package_id, q.vip_level, q.quantity FROM package_quotas q
         JOIN vip_levels v ON v.code = q.vip_level WHERE q.quantity > 0 ORDER BY v.rank DESC`,
      ) as Promise<{ package_id: string; vip_level: string; quantity: number }[]>,
      this.db.query(
        `SELECT id, package_id, months, price_percent, is_subscription FROM package_prices
         WHERE is_active ORDER BY is_subscription, months`,
      ) as Promise<{ id: string; package_id: string; months: number; price_percent: string; is_subscription: boolean }[]>,
      this.catalog.get(),
    ]);
    const label = (code: string) => snapshot.vipLevels.find((v) => v.code === code)?.label ?? code;
    return packages.map((pkg) => ({
      code: pkg.code,
      name: pkg.name,
      description: pkg.description,
      isFree: pkg.is_free,
      monthlyPrice: Number(pkg.monthly_price),
      quotas: quotas
        .filter((q) => q.package_id === pkg.id)
        .map((q) => ({ vipLevel: { code: q.vip_level, label: label(q.vip_level) }, quantity: q.quantity })),
      prices: pkg.is_free
        ? []
        : prices
            .filter((p) => p.package_id === pkg.id)
            .map((p) => ({
              id: p.id,
              months: p.months,
              isSubscription: p.is_subscription,
              pricePercent: Number(p.price_percent),
              amount: weightedPrice(pkg.monthly_price, p.months, p.price_percent),
            })),
    }));
  }

  /**
   * Buys a package term from the wallet. One purchase row, one wallet debit, one
   * user_packages row per month starting now. A subscription price also starts a wallet
   * subscription. The same Idempotency-Key again returns the first purchase.
   */
  async purchase(userId: string, priceId: string, clientKey: string): Promise<PackagePurchaseDto> {
    const key = `PACKAGE_PURCHASE:${userId}:${clientKey}`;
    return this.db.transaction(async (em) => {
      await this.ledger.lockWallet(em, userId);
      const paid = await this.ledger.findByKey(em, key);
      if (paid.length && paid[0].referenceId) return this.purchaseView(em, paid[0].referenceId);

      const price = await this.findPrice(em, priceId);
      if (!price) throw priceNotFound();
      if (price.is_subscription) {
        const [active]: unknown[] = await em.query(
          `SELECT 1 FROM subscriptions s JOIN package_prices pp ON pp.id = s.package_price_id
           WHERE s.user_id = $1 AND s.channel = 'WALLET' AND s.status IN ('ACTIVE','GRACE_PERIOD')
             AND pp.package_id = $2`,
          [userId, price.package_id],
        );
        if (active) {
          throw new AppException(
            'SUBSCRIPTION_EXISTS',
            `Bạn đang có gói ${price.name} tự gia hạn.`,
            HttpStatus.CONFLICT,
          );
        }
      }
      const amount = weightedPrice(price.monthly_price, price.months, price.price_percent);
      const purchaseId = uuidv7();
      await this.ledger.debit(em, userId, {
        amount,
        key,
        reason: 'PACKAGE_PURCHASE',
        reference: { type: 'PACKAGE_PURCHASE', id: purchaseId },
        note: `${price.name} ${price.months} tháng`,
      });

      const [{ now }]: { now: Date }[] = await em.query('SELECT now() AS now');
      let subscriptionId: string | null = null;
      if (price.is_subscription) {
        subscriptionId = uuidv7();
        await em.query(
          `INSERT INTO subscriptions (id, user_id, package_price_id, channel, status, current_period_start, current_period_end)
           VALUES ($1, $2, $3, 'WALLET', 'ACTIVE', $4, $4::timestamptz + make_interval(months => $5))`,
          [subscriptionId, userId, price.id, now, price.months],
        );
      }
      await this.insertPurchase(em, { id: purchaseId, userId, price, amount, subscriptionId });
      await this.packages.grantPeriods(em, {
        userId,
        packageId: price.package_id,
        purchaseId,
        source: 'WALLET',
        startsAt: now,
        months: price.months,
      });
      return this.purchaseView(em, purchaseId);
    });
  }

  async mine(userId: string): Promise<MyPackagesResponseDto> {
    const em = this.db.manager;
    const subs: SubscriptionRow[] = await em.query(
      `SELECT * FROM subscriptions WHERE user_id = $1 AND channel = 'WALLET' ORDER BY created_at DESC LIMIT 20`,
      [userId],
    );
    const purchases: { id: string }[] = await em.query(
      'SELECT id FROM package_purchases WHERE user_id = $1 ORDER BY purchased_at DESC LIMIT 50',
      [userId],
    );
    return {
      subscriptions: await Promise.all(subs.map((s) => this.subscriptionView(em, s))),
      purchases: await Promise.all(purchases.map((p) => this.purchaseView(em, p.id))),
    };
  }

  /** Stops renewal; the package stays usable until the period ends. */
  async setAutoRenew(userId: string, subscriptionId: string, autoRenew: boolean): Promise<SubscriptionDto> {
    return this.db.transaction(async (em) => {
      const [sub]: SubscriptionRow[] = await em.query(
        `SELECT * FROM subscriptions WHERE id = $1 AND user_id = $2 AND channel = 'WALLET' FOR UPDATE`,
        [subscriptionId, userId],
      );
      if (!sub) throw subscriptionNotFound();
      if (sub.status !== 'ACTIVE' || sub.current_period_end <= new Date()) {
        throw new AppException(
          'SUBSCRIPTION_NOT_ACTIVE',
          'Gói này đã kết thúc. Bạn có thể mua lại ở trang Gói đăng tin.',
          HttpStatus.CONFLICT,
        );
      }
      // UPDATE answers [rows, rowCount] in TypeORM
      const [[updated]]: [SubscriptionRow[], number] = await em.query(
        `UPDATE subscriptions SET auto_renew = $2, canceled_at = CASE WHEN $2 THEN NULL ELSE now() END, updated_at = now()
         WHERE id = $1 RETURNING *`,
        [subscriptionId, autoRenew],
      );
      return this.subscriptionView(em, updated);
    });
  }

  /** Subscriptions whose period has ended (job, oldest first). */
  async dueSubscriptionIds(limit: number): Promise<string[]> {
    const rows: { id: string }[] = await this.db.query(
      `SELECT id FROM subscriptions
       WHERE channel = 'WALLET' AND status IN ('ACTIVE','GRACE_PERIOD') AND current_period_end <= now()
       ORDER BY current_period_end LIMIT $1`,
      [limit],
    );
    return rows.map((row) => row.id);
  }

  /**
   * Renews one due wallet subscription for one more period (UC-PACKAGE-03): charges the
   * wallet at today's price; not enough balance (or a frozen wallet) ends it as EXPIRED.
   * The key per period makes a second run of the job harmless.
   */
  async renew(subscriptionId: string): Promise<RenewalOutcome> {
    return this.db.transaction(async (em) => {
      const [owner]: { user_id: string }[] = await em.query('SELECT user_id FROM subscriptions WHERE id = $1', [
        subscriptionId,
      ]);
      if (!owner) return 'SKIPPED';
      await this.ledger.lockWallet(em, owner.user_id);
      const [sub]: SubscriptionRow[] = await em.query('SELECT * FROM subscriptions WHERE id = $1 FOR UPDATE', [
        subscriptionId,
      ]);
      if (!['ACTIVE', 'GRACE_PERIOD'].includes(sub.status) || sub.current_period_end > new Date()) return 'SKIPPED';

      const end = async (status: 'CANCELED' | 'EXPIRED') => {
        await em.query('UPDATE subscriptions SET status = $2, updated_at = now() WHERE id = $1', [sub.id, status]);
        return status;
      };
      if (!sub.auto_renew) return end('CANCELED');
      const price = await this.findPrice(em, sub.package_price_id);
      if (!price) return end('EXPIRED');

      const [{ n }]: { n: number }[] = await em.query(
        'SELECT count(*)::int AS n FROM package_purchases WHERE subscription_id = $1',
        [sub.id],
      );
      const amount = weightedPrice(price.monthly_price, price.months, price.price_percent);
      const purchaseId = uuidv7();
      try {
        await this.ledger.debit(em, sub.user_id, {
          amount,
          key: `SUBSCRIPTION_RENEWAL:${sub.id}:${n + 1}`,
          reason: 'SUBSCRIPTION_RENEWAL',
          reference: { type: 'PACKAGE_PURCHASE', id: purchaseId },
          note: `${price.name} kỳ ${n + 1}`,
        });
      } catch (error) {
        // Checks run before any write, so the transaction is still usable.
        if (error instanceof AppException && ['INSUFFICIENT_BALANCE', 'WALLET_FROZEN'].includes(error.code)) {
          this.logger.log(`Subscription ${sub.id} stopped: ${error.code}`);
          return end('EXPIRED');
        }
        throw error;
      }
      // A late job run must not sell a period that is already over.
      const [{ start }]: { start: Date }[] = await em.query('SELECT greatest($1::timestamptz, now()) AS start', [
        sub.current_period_end,
      ]);
      await this.insertPurchase(em, { id: purchaseId, userId: sub.user_id, price, amount, subscriptionId: sub.id });
      const period = await this.packages.grantPeriods(em, {
        userId: sub.user_id,
        packageId: price.package_id,
        purchaseId,
        source: 'WALLET',
        startsAt: start,
        months: price.months,
      });
      await em.query(
        `UPDATE subscriptions SET current_period_start = $2, current_period_end = $3, status = 'ACTIVE', updated_at = now()
         WHERE id = $1`,
        [sub.id, period.startsAt, period.expiresAt],
      );
      return 'RENEWED';
    });
  }

  private async findPrice(em: EntityManager, priceId: string): Promise<PriceRow | null> {
    const [row]: PriceRow[] = await em.query(
      `SELECT pp.id, pp.package_id, pp.months, pp.price_percent, pp.is_subscription, p.monthly_price, p.code, p.name
       FROM package_prices pp JOIN packages p ON p.id = pp.package_id
       WHERE pp.id = $1 AND pp.is_active AND p.is_active AND NOT p.is_free AND p.monthly_price > 0`,
      [priceId],
    );
    return row ?? null;
  }

  private async insertPurchase(
    em: EntityManager,
    row: { id: string; userId: string; price: PriceRow; amount: number; subscriptionId: string | null },
  ): Promise<void> {
    await em.query(
      `INSERT INTO package_purchases
         (id, user_id, package_id, package_price_id, months, monthly_price, price_percent, amount, channel, subscription_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'WALLET', $9)`,
      [
        row.id,
        row.userId,
        row.price.package_id,
        row.price.id,
        row.price.months,
        row.price.monthly_price,
        row.price.price_percent,
        row.amount,
        row.subscriptionId,
      ],
    );
  }

  private async purchaseView(em: EntityManager, purchaseId: string): Promise<PackagePurchaseDto> {
    const [row]: {
      id: string;
      code: string;
      name: string;
      months: number;
      amount: string;
      purchased_at: Date;
      subscription_id: string | null;
      starts_at: Date;
      expires_at: Date;
    }[] = await em.query(
      `SELECT pu.id, p.code, p.name, pu.months, pu.amount, pu.purchased_at, pu.subscription_id,
              min(up.starts_at) AS starts_at, max(up.expires_at) AS expires_at
       FROM package_purchases pu
       JOIN packages p ON p.id = pu.package_id
       JOIN user_packages up ON up.purchase_id = pu.id
       WHERE pu.id = $1
       GROUP BY pu.id, p.code, p.name`,
      [purchaseId],
    );
    return {
      id: row.id,
      packageCode: row.code,
      packageName: row.name,
      months: row.months,
      isSubscription: row.subscription_id !== null,
      amount: Number(row.amount),
      purchasedAt: row.purchased_at.toISOString(),
      startsAt: row.starts_at.toISOString(),
      expiresAt: row.expires_at.toISOString(),
    };
  }

  private async subscriptionView(em: EntityManager, sub: SubscriptionRow): Promise<SubscriptionDto> {
    const [price]: PriceRow[] = await em.query(
      `SELECT pp.id, pp.package_id, pp.months, pp.price_percent, pp.is_subscription, p.monthly_price, p.code, p.name
       FROM package_prices pp JOIN packages p ON p.id = pp.package_id WHERE pp.id = $1`,
      [sub.package_price_id],
    );
    return {
      id: sub.id,
      packageCode: price.code,
      packageName: price.name,
      status: sub.status,
      autoRenew: sub.auto_renew,
      amount: weightedPrice(price.monthly_price, price.months, price.price_percent),
      months: price.months,
      currentPeriodStart: sub.current_period_start.toISOString(),
      currentPeriodEnd: sub.current_period_end.toISOString(),
      canceledAt: sub.canceled_at?.toISOString() ?? null,
    };
  }
}
