import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { lockUser } from '../../common/user-lock.js';

export type BalanceType = 'MAIN' | 'PROMO';
export type EntrySource = 'PAYOS' | 'APPLE_IAP' | 'GOOGLE_PLAY' | 'PROMO' | 'ADMIN' | 'SYSTEM' | 'SPEND';
export type SpendReason =
  | 'POST_PUBLISH'
  | 'POST_RENEW'
  | 'POST_BUMP'
  | 'POST_UPGRADE'
  | 'PROJECT_PUBLISH'
  | 'PROJECT_RENEW'
  | 'AGENT_PAGE_PUBLISH'
  | 'AGENT_PAGE_RENEW'
  | 'BUSINESS_PAGE_PUBLISH'
  | 'BUSINESS_PAGE_RENEW'
  | 'PACKAGE_PURCHASE'
  | 'SUBSCRIPTION_RENEWAL';
export type CreditReason = 'TOPUP' | 'PROMO_GRANT' | 'SYSTEM_COMPENSATION' | 'ADMIN_ADJUST';

export interface Reference {
  type: string;
  id: string;
}

export interface WalletState {
  mainBalance: number;
  promoBalance: number;
  promoExpiresAt: Date | null;
  isFrozen: boolean;
}

export interface LedgerEntry {
  id: string;
  balanceType: BalanceType;
  amount: number;
  balanceAfter: number;
  source: EntrySource;
  reason: string;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  createdAt: Date;
}

export interface DebitResult {
  /** Paid from the promotional balance */
  promo: number;
  /** Paid from the main balance */
  main: number;
  /** true when this key was already spent: nothing was deducted this time */
  replayed: boolean;
  reference: Reference | null;
}

interface WalletRow {
  main_balance: string;
  promo_balance: string;
  promo_expires_at: Date | null;
  is_frozen: boolean;
}

interface EntryRow {
  id: string;
  balance_type: BalanceType;
  amount: string;
  balance_after: string;
  source: EntrySource;
  reason: string;
  reference_type: string | null;
  reference_id: string | null;
  note: string | null;
  created_at: Date;
  idempotency_key: string;
}

const toState = (row: WalletRow): WalletState => ({
  mainBalance: Number(row.main_balance),
  promoBalance: Number(row.promo_balance),
  promoExpiresAt: row.promo_expires_at,
  isFrozen: row.is_frozen,
});

const toEntry = (row: EntryRow): LedgerEntry => ({
  id: row.id,
  balanceType: row.balance_type,
  amount: Number(row.amount),
  balanceAfter: Number(row.balance_after),
  source: row.source,
  reason: row.reason,
  referenceType: row.reference_type,
  referenceId: row.reference_id,
  note: row.note,
  createdAt: row.created_at,
});

/** Promotional money that may still be spent right now. */
export function usablePromo(wallet: WalletState, now = new Date()): number {
  if (wallet.promoBalance <= 0) return 0;
  if (wallet.promoExpiresAt && wallet.promoExpiresAt <= now) return 0;
  return wallet.promoBalance;
}

/**
 * The only writer of wallet_entries and wallets (docs/conventions/payments.md). Every
 * change: inside the caller's transaction, the user row then the wallet row locked
 * FOR UPDATE, one ledger row per balance touched with a unique idempotency key, the
 * summary row updated in the same transaction.
 */
@Injectable()
export class LedgerService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** Locks (creating it on first use) the user's wallet. */
  async lockWallet(em: EntityManager, userId: string): Promise<WalletState> {
    await lockUser(em, userId);
    await em.query('INSERT INTO wallets (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [userId]);
    const [row]: WalletRow[] = await em.query(
      'SELECT main_balance, promo_balance, promo_expires_at, is_frozen FROM wallets WHERE user_id = $1 FOR UPDATE',
      [userId],
    );
    return toState(row);
  }

  /**
   * A frozen wallet (chargeback) or a negative balance (store refund after spending)
   * blocks every paid action and new posts until an administrator or a top-up clears it
   * (UC-WALLET-06).
   */
  assertCanSpend(wallet: WalletState): void {
    if (wallet.isFrozen) {
      throw new AppException(
        'WALLET_FROZEN',
        'Ví của bạn đang tạm khoá để kiểm tra giao dịch. Vui lòng liên hệ hỗ trợ.',
        HttpStatus.FORBIDDEN,
      );
    }
    if (wallet.mainBalance < 0) {
      throw new AppException(
        'INSUFFICIENT_BALANCE',
        'Số dư ví đang âm. Vui lòng nạp thêm tiền để tiếp tục đăng tin và mua dịch vụ.',
        HttpStatus.PAYMENT_REQUIRED,
        { reason: 'NEGATIVE_BALANCE', mainBalance: wallet.mainBalance },
      );
    }
  }

  /** Entries already written for a spend key (`key:PROMO`, `key:MAIN`) or credit key. */
  async findByKey(em: EntityManager, key: string): Promise<LedgerEntry[]> {
    const rows: EntryRow[] = await em.query(
      `SELECT * FROM wallet_entries WHERE idempotency_key = ANY($1::text[]) ORDER BY created_at`,
      [[key, `${key}:PROMO`, `${key}:MAIN`]],
    );
    return rows.map(toEntry);
  }

  /**
   * Spends `amount` (server-computed) for `key`: promotional balance first, then main
   * (BR-01 step 3). 402 INSUFFICIENT_BALANCE when both together are not enough. The same
   * key again deducts nothing and reports `replayed`.
   */
  async debit(
    em: EntityManager,
    userId: string,
    params: { amount: number; key: string; reason: SpendReason; reference: Reference; note?: string },
  ): Promise<DebitResult> {
    const { amount, key, reason, reference } = params;
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error(`Invalid debit amount ${amount}`);
    const wallet = await this.lockWallet(em, userId);
    const spent = await this.findByKey(em, key);
    if (spent.length) return this.summarise(spent, true);

    this.assertCanSpend(wallet);
    const promo = Math.min(usablePromo(wallet), amount);
    const main = amount - promo;
    if (main > wallet.mainBalance) {
      throw new AppException(
        'INSUFFICIENT_BALANCE',
        'Số dư ví không đủ. Vui lòng nạp thêm tiền.',
        HttpStatus.PAYMENT_REQUIRED,
        { required: amount, available: wallet.mainBalance + usablePromo(wallet) },
      );
    }
    if (promo > 0) {
      await this.insert(em, userId, {
        balanceType: 'PROMO',
        amount: -promo,
        balanceAfter: wallet.promoBalance - promo,
        source: 'SPEND',
        reason,
        reference,
        key: `${key}:PROMO`,
        note: params.note,
      });
    }
    if (main > 0) {
      await this.insert(em, userId, {
        balanceType: 'MAIN',
        amount: -main,
        balanceAfter: wallet.mainBalance - main,
        source: 'SPEND',
        reason,
        reference,
        key: `${key}:MAIN`,
        note: params.note,
      });
    }
    await em.query(
      `UPDATE wallets SET promo_balance = promo_balance - $2, main_balance = main_balance - $3, updated_at = now()
       WHERE user_id = $1`,
      [userId, promo, main],
    );
    return { promo, main, replayed: false, reference };
  }

  /** Adds money (top-up, compensation...). The same key again adds nothing. */
  async credit(
    em: EntityManager,
    userId: string,
    params: {
      amount: number;
      key: string;
      source: EntrySource;
      reason: CreditReason;
      reference: Reference;
      balanceType?: BalanceType;
      note?: string;
      createdBy?: string;
    },
  ): Promise<{ replayed: boolean }> {
    const { amount, key } = params;
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error(`Invalid credit amount ${amount}`);
    const balanceType = params.balanceType ?? 'MAIN';
    const wallet = await this.lockWallet(em, userId);
    if ((await this.findByKey(em, key)).length) return { replayed: true };
    const before = balanceType === 'MAIN' ? wallet.mainBalance : wallet.promoBalance;
    await this.insert(em, userId, {
      balanceType,
      amount,
      balanceAfter: before + amount,
      source: params.source,
      reason: params.reason,
      reference: params.reference,
      key,
      note: params.note,
      createdBy: params.createdBy,
    });
    const column = balanceType === 'MAIN' ? 'main_balance' : 'promo_balance';
    await em.query(`UPDATE wallets SET ${column} = ${column} + $2, updated_at = now() WHERE user_id = $1`, [
      userId,
      amount,
    ]);
    return { replayed: false };
  }

  /**
   * An administrator adds to or takes from one balance (UC-ADMIN-01), with the reason as
   * the entry note. Taking more than the balance holds is refused: an adjustment never
   * makes a balance negative (A2). Crediting PROMO sets the shared promo expiry (D2) when
   * one is given. The same key again changes nothing.
   */
  async adjust(
    em: EntityManager,
    userId: string,
    params: {
      balanceType: BalanceType;
      /** Signed VND: positive adds, negative takes */
      amount: number;
      key: string;
      actorId: string;
      note: string;
      promoExpiresAt?: Date | null;
    },
  ): Promise<{ replayed: boolean; wallet: WalletState }> {
    const { amount, balanceType, key } = params;
    if (!Number.isSafeInteger(amount) || amount === 0) throw new Error(`Invalid adjustment ${amount}`);
    const wallet = await this.lockWallet(em, userId);
    if ((await this.findByKey(em, key)).length) return { replayed: true, wallet };
    const before = balanceType === 'MAIN' ? wallet.mainBalance : wallet.promoBalance;
    if (before + amount < 0) {
      throw new AppException(
        'ADJUSTMENT_EXCEEDS_BALANCE',
        'Số tiền trừ lớn hơn số dư hiện có.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        { balance: before },
      );
    }
    await this.insert(em, userId, {
      balanceType,
      amount,
      balanceAfter: before + amount,
      source: 'ADMIN',
      reason: 'ADMIN_ADJUST',
      reference: { type: 'USER', id: userId },
      key,
      note: params.note,
      createdBy: params.actorId,
    });
    const column = balanceType === 'MAIN' ? 'main_balance' : 'promo_balance';
    const setExpiry = balanceType === 'PROMO' && amount > 0 && params.promoExpiresAt;
    await em.query(
      `UPDATE wallets SET ${column} = ${column} + $2${setExpiry ? ', promo_expires_at = $3' : ''}, updated_at = now()
       WHERE user_id = $1`,
      setExpiry ? [userId, amount, params.promoExpiresAt] : [userId, amount],
    );
    const [row]: WalletRow[] = await em.query(
      'SELECT main_balance, promo_balance, promo_expires_at, is_frozen FROM wallets WHERE user_id = $1',
      [userId],
    );
    return { replayed: false, wallet: toState(row) };
  }

  /** Clears the chargeback freeze (UC-WALLET-06) after an administrator's review. */
  async unfreeze(em: EntityManager, userId: string): Promise<WalletState> {
    const wallet = await this.lockWallet(em, userId);
    if (!wallet.isFrozen) return wallet;
    await em.query('UPDATE wallets SET is_frozen = false, updated_at = now() WHERE user_id = $1', [userId]);
    return { ...wallet, isFrozen: false };
  }

  /** Writes off a promotional balance whose time ran out (job). Returns the amount removed. */
  async expirePromo(em: EntityManager, userId: string): Promise<number> {
    const wallet = await this.lockWallet(em, userId);
    if (wallet.promoBalance <= 0 || !wallet.promoExpiresAt || wallet.promoExpiresAt > new Date()) return 0;
    const key = `PROMO_EXPIRE:${userId}:${wallet.promoExpiresAt.toISOString()}`;
    if ((await this.findByKey(em, key)).length) return 0;
    await this.insert(em, userId, {
      balanceType: 'PROMO',
      amount: -wallet.promoBalance,
      balanceAfter: 0,
      source: 'SYSTEM',
      reason: 'PROMO_EXPIRE',
      reference: null,
      key,
    });
    await em.query('UPDATE wallets SET promo_balance = 0, updated_at = now() WHERE user_id = $1', [userId]);
    return wallet.promoBalance;
  }

  /** Read-only balance (no wallet yet = zero). */
  async balance(userId: string): Promise<WalletState> {
    const [row]: WalletRow[] = await this.db.query(
      'SELECT main_balance, promo_balance, promo_expires_at, is_frozen FROM wallets WHERE user_id = $1',
      [userId],
    );
    return row ? toState(row) : { mainBalance: 0, promoBalance: 0, promoExpiresAt: null, isFrozen: false };
  }

  /** Newest first (UC-WALLET-05). */
  async entries(userId: string, page: number, pageSize: number): Promise<{ rows: LedgerEntry[]; total: number }> {
    const [rows, [{ total }]]: [EntryRow[], { total: number }[]] = await Promise.all([
      this.db.query(
        `SELECT * FROM wallet_entries WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
        [userId, pageSize, (page - 1) * pageSize],
      ),
      this.db.query('SELECT count(*)::int AS total FROM wallet_entries WHERE user_id = $1', [userId]),
    ]);
    return { rows: rows.map(toEntry), total };
  }

  private summarise(entries: LedgerEntry[], replayed: boolean): DebitResult {
    const sum = (type: BalanceType) =>
      -entries.filter((e) => e.balanceType === type).reduce((total, e) => total + e.amount, 0);
    const first = entries[0];
    return {
      promo: sum('PROMO'),
      main: sum('MAIN'),
      replayed,
      reference: first?.referenceType && first.referenceId ? { type: first.referenceType, id: first.referenceId } : null,
    };
  }

  private async insert(
    em: EntityManager,
    userId: string,
    row: {
      balanceType: BalanceType;
      amount: number;
      balanceAfter: number;
      source: EntrySource;
      reason: string;
      reference: Reference | null;
      key: string;
      note?: string;
      createdBy?: string;
    },
  ): Promise<void> {
    await em.query(
      `INSERT INTO wallet_entries
         (id, user_id, balance_type, amount, balance_after, source, reason, reference_type, reference_id,
          idempotency_key, note, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        uuidv7(),
        userId,
        row.balanceType,
        row.amount,
        row.balanceAfter,
        row.source,
        row.reason,
        row.reference?.type ?? null,
        row.reference?.id ?? null,
        row.key,
        row.note ?? null,
        row.createdBy ?? null,
      ],
    );
  }
}
