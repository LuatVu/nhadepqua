import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { LedgerService } from '../modules/billing/ledger.service.js';
import { PackagePurchasesService } from '../modules/packages/package-purchases.service.js';
import { TopupsService } from '../modules/wallet/topups.service.js';

const BATCH = 200;

/** Money jobs. Each works in bounded batches; every item is its own transaction. */
@Injectable()
export class BillingJobs {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly topups: TopupsService,
    private readonly purchases: PackagePurchasesService,
    private readonly ledger: LedgerService,
  ) {}

  /** UC-SYS-04: PENDING PayOS orders past their link expiry (checked with PayOS first). */
  expireTopups(): Promise<number> {
    return this.topups.expireStale(BATCH);
  }

  /** UC-PACKAGE-03: wallet subscriptions whose period ended. */
  async renewSubscriptions(): Promise<number> {
    let done = 0;
    for (const id of await this.purchases.dueSubscriptionIds(BATCH)) {
      const outcome = await this.purchases.renew(id);
      if (outcome !== 'SKIPPED') done++;
    }
    return done;
  }

  /** Promotional credit whose time ran out is written off in the ledger. */
  async expirePromo(): Promise<number> {
    const rows: { user_id: string }[] = await this.db.query(
      `SELECT user_id FROM wallets WHERE promo_balance > 0 AND promo_expires_at <= now() LIMIT $1`,
      [BATCH],
    );
    let done = 0;
    for (const { user_id } of rows) {
      const removed = await this.db.transaction((em) => this.ledger.expirePromo(em, user_id));
      if (removed) done++;
    }
    return done;
  }
}
