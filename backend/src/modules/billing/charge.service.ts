import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { PackagesService } from '../packages/packages.service.js';
import { FeesService, type LandingFeeAction } from './fees.service.js';
import { LedgerService, type Reference } from './ledger.service.js';

export type PostAction = 'POST_PUBLISH' | 'POST_RENEW' | 'POST_BUMP' | 'POST_UPGRADE';

export interface ChargeResult {
  paidBy: 'QUOTA' | 'WALLET';
  /** Fee charged to the wallet (0 when a package post was used) */
  amount: number;
  promo: number;
  main: number;
  /** Days the action buys (publish, renew), from the fee schedule */
  durationDays: number | null;
  /** true when `key` had been paid before: nothing was taken this time */
  replayed: boolean;
}

/** Package posts exist only for publishing and renewing (quota_entries reasons). */
const QUOTA_ACTIONS = new Set<PostAction>(['POST_PUBLISH', 'POST_RENEW']);

/**
 * Pays for a post action in BR-01 order, inside the caller's transaction:
 * (1) free package post, (2) paid package post of the same VIP level, (3) wallet,
 * promotional balance first. Not enough: 402 INSUFFICIENT_BALANCE and the caller's
 * transaction rolls back. A frozen wallet or a negative balance blocks even package posts.
 */
@Injectable()
export class ChargeService {
  constructor(
    private readonly ledger: LedgerService,
    private readonly packages: PackagesService,
    private readonly fees: FeesService,
  ) {}

  async chargePost(
    em: EntityManager,
    userId: string,
    params: { action: PostAction; vipLevel: string; key: string; reference: Reference },
  ): Promise<ChargeResult> {
    const { action, vipLevel, key, reference } = params;
    const wallet = await this.ledger.lockWallet(em, userId);
    const fee = await this.fees.fee(action, vipLevel, em);
    const quotaReplay = await this.packages.findSpent(em, key);
    if (quotaReplay) return { paidBy: 'QUOTA', amount: 0, promo: 0, main: 0, durationDays: fee.durationDays, replayed: true };
    const walletReplay = await this.walletReplay(em, key, fee.durationDays);
    if (walletReplay) return walletReplay;

    this.ledger.assertCanSpend(wallet);
    if (QUOTA_ACTIONS.has(action)) {
      const used = await this.packages.tryConsume(
        em,
        userId,
        vipLevel,
        key,
        reference,
        action as 'POST_PUBLISH' | 'POST_RENEW',
      );
      if (used) return { paidBy: 'QUOTA', amount: 0, promo: 0, main: 0, durationDays: fee.durationDays, replayed: false };
    }
    return this.debitFee(em, userId, { action, amount: fee.amount, durationDays: fee.durationDays, key, reference });
  }

  /**
   * Pays a landing page fee (publish or renew, one pair per page kind) from the wallet,
   * promotional balance first, inside the caller's transaction. Package posts never pay
   * for landing pages. Not enough: 402 INSUFFICIENT_BALANCE.
   */
  async chargeLanding(
    em: EntityManager,
    userId: string,
    params: { action: LandingFeeAction; key: string; reference: Reference },
  ): Promise<ChargeResult> {
    const { action, key, reference } = params;
    const wallet = await this.ledger.lockWallet(em, userId);
    const fee = await this.fees.fee(action, null, em);
    const replay = await this.walletReplay(em, key, fee.durationDays);
    if (replay) return replay;
    this.ledger.assertCanSpend(wallet);
    return this.debitFee(em, userId, { action, amount: fee.amount, durationDays: fee.durationDays, key, reference });
  }

  private async walletReplay(em: EntityManager, key: string, durationDays: number | null): Promise<ChargeResult | null> {
    const entries = await this.ledger.findByKey(em, key);
    if (!entries.length) return null;
    const paid = -entries.reduce((total, entry) => total + entry.amount, 0);
    const promo = -entries.filter((e) => e.balanceType === 'PROMO').reduce((t, e) => t + e.amount, 0);
    return { paidBy: 'WALLET', amount: paid, promo, main: paid - promo, durationDays, replayed: true };
  }

  private async debitFee(
    em: EntityManager,
    userId: string,
    params: { action: PostAction | LandingFeeAction; amount: number; durationDays: number | null; key: string; reference: Reference },
  ): Promise<ChargeResult> {
    const { action, amount, durationDays, key, reference } = params;
    if (amount === 0) return { paidBy: 'WALLET', amount: 0, promo: 0, main: 0, durationDays, replayed: false };
    const debit = await this.ledger.debit(em, userId, { amount, key, reason: action, reference });
    return { paidBy: 'WALLET', amount, promo: debit.promo, main: debit.main, durationDays, replayed: false };
  }
}
