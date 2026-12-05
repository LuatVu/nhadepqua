import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { Env } from '../../config/env.validation.js';
import { LedgerService } from '../billing/ledger.service.js';
import type { TopupDto } from './dto/wallet.dto.js';
import { PayosClient, type PayosWebhookBody } from './payos.client.js';

const ORDER_TTL_MINUTES = 15;
const MAX_OPEN_ORDERS = 5;
/** A PENDING order is only marked expired this long after its link expired (late webhooks). */
const EXPIRY_GRACE_MINUTES = 10;

interface OrderRow {
  id: string;
  user_id: string;
  order_code: string;
  amount: string;
  status: 'PENDING' | 'PAID' | 'CANCELLED' | 'EXPIRED' | 'FAILED';
  checkout_url: string | null;
  expires_at: Date;
  paid_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export type SettleOutcome = 'PAID' | 'ALREADY_PAID' | 'AMOUNT_MISMATCH' | 'UNKNOWN_ORDER';

const toDto = (row: OrderRow): TopupDto => ({
  orderCode: Number(row.order_code),
  amount: Number(row.amount),
  status: row.status,
  checkoutUrl: row.status === 'PENDING' ? row.checkout_url : null,
  expiresAt: row.expires_at.toISOString(),
  paidAt: row.paid_at?.toISOString() ?? null,
  createdAt: row.created_at.toISOString(),
});

/**
 * Wallet top-up through PayOS (UC-WALLET-02). The order code is the idempotency key:
 * whichever of webhook, return-page check or expiry job sees the payment first credits
 * the wallet; the others find the order PAID. Web only: the app never links to PayOS.
 */
@Injectable()
export class TopupsService {
  private readonly logger = new Logger(TopupsService.name);
  private readonly webBaseUrl: string;

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly ledger: LedgerService,
    private readonly payos: PayosClient,
    config: ConfigService<Env, true>,
  ) {
    this.webBaseUrl = config.get('WEB_BASE_URL').replace(/\/$/, '');
  }

  async create(userId: string, amount: number): Promise<TopupDto> {
    if (amount % 1000 !== 0) {
      throw new AppException('VALIDATION_ERROR', 'Số tiền nạp phải là bội số của 1.000đ.', HttpStatus.BAD_REQUEST, {
        fields: [{ field: 'amount', message: 'Số tiền nạp phải là bội số của 1.000đ.' }],
      });
    }
    if (!this.payos.configured) {
      throw new AppException('PAYMENT_UNAVAILABLE', 'Nạp tiền qua PayOS chưa được bật.', HttpStatus.SERVICE_UNAVAILABLE);
    }
    const order = await this.db.transaction(async (em) => {
      const wallet = await this.ledger.lockWallet(em, userId);
      if (wallet.isFrozen) this.ledger.assertCanSpend(wallet);
      const [{ open }]: { open: number }[] = await em.query(
        `SELECT count(*)::int AS open FROM payment_orders WHERE user_id = $1 AND status = 'PENDING' AND expires_at > now()`,
        [userId],
      );
      if (open >= MAX_OPEN_ORDERS) {
        throw new AppException(
          'TOO_MANY_OPEN_TOPUPS',
          'Bạn đang có nhiều lệnh nạp chưa thanh toán. Hãy hoàn tất hoặc đợi chúng hết hạn (15 phút).',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      const [row]: OrderRow[] = await em.query(
        `INSERT INTO payment_orders (id, user_id, provider, order_code, amount, expires_at)
         VALUES ($1, $2, 'PAYOS', nextval('payment_order_code_seq'), $3, now() + make_interval(mins => $4))
         RETURNING *`,
        [uuidv7(), userId, amount, ORDER_TTL_MINUTES],
      );
      return row;
    });

    const orderCode = Number(order.order_code);
    const page = `${this.webBaseUrl}/vi-tien/nap-tien`;
    try {
      const link = await this.payos.createLink({
        orderCode,
        amount,
        description: `NDQ${orderCode}`,
        returnUrl: page,
        cancelUrl: page,
        expiresAt: order.expires_at,
      });
      const [[row]]: [OrderRow[], number] = await this.db.query(
        `UPDATE payment_orders SET payment_link_id = $2, checkout_url = $3, updated_at = now() WHERE id = $1 RETURNING *`,
        [order.id, link.paymentLinkId, link.checkoutUrl],
      );
      return toDto(row);
    } catch (error) {
      await this.db.query(`UPDATE payment_orders SET status = 'FAILED', updated_at = now() WHERE id = $1`, [order.id]);
      throw error;
    }
  }

  async list(userId: string): Promise<TopupDto[]> {
    const rows: OrderRow[] = await this.db.query(
      'SELECT * FROM payment_orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20',
      [userId],
    );
    return rows.map(toDto);
  }

  /**
   * The return page asks here. A still-PENDING order is checked with PayOS (at most every
   * few seconds), so a lost webhook does not leave a paid top-up uncredited.
   */
  async status(userId: string, orderCode: number): Promise<TopupDto> {
    const find = async () => {
      const [row]: OrderRow[] = await this.db.query(
        'SELECT * FROM payment_orders WHERE user_id = $1 AND provider = $2 AND order_code = $3',
        [userId, 'PAYOS', orderCode],
      );
      if (!row) throw new AppException('TOPUP_NOT_FOUND', 'Không tìm thấy lệnh nạp tiền.', HttpStatus.NOT_FOUND);
      return row;
    };
    const row = await find();
    if (row.status === 'PENDING' && this.payos.configured && Date.now() - row.updated_at.getTime() > 3_000) {
      await this.reconcile(orderCode).catch((error: Error) =>
        this.logger.warn(`Reconcile ${orderCode} failed: ${error.message}`),
      );
      return toDto(await find());
    }
    return toDto(row);
  }

  /** PayOS webhook. Signature first; every outcome is recorded once in webhook_events. */
  async handleWebhook(body: PayosWebhookBody): Promise<'PROCESSED' | 'IGNORED' | 'FAILED' | 'DUPLICATE'> {
    if (!this.payos.verifyWebhook(body)) {
      this.logger.warn('PayOS webhook with an invalid signature');
      throw new AppException('INVALID_SIGNATURE', 'Chữ ký không hợp lệ.', HttpStatus.BAD_REQUEST);
    }
    const orderCode = Number(body.data.orderCode);
    return this.db.transaction(async (em) => {
      const dedupeKey = `${orderCode}:${String(body.data.reference ?? body.data.paymentLinkId ?? '')}`;
      const inserted: { id: string }[] = await em.query(
        `INSERT INTO webhook_events (id, provider, dedupe_key, event_type, payload, attempts)
         VALUES ($1, 'PAYOS', $2, 'PAYMENT', $3, 1)
         ON CONFLICT (provider, dedupe_key) DO NOTHING RETURNING id`,
        [uuidv7(), dedupeKey, JSON.stringify(body)],
      );
      let eventId = inserted[0]?.id;
      if (!eventId) {
        const [existing]: { id: string; status: string }[] = await em.query(
          `SELECT id, status FROM webhook_events WHERE provider = 'PAYOS' AND dedupe_key = $1 FOR UPDATE`,
          [dedupeKey],
        );
        if (existing.status === 'PROCESSED' || existing.status === 'IGNORED') return 'DUPLICATE';
        eventId = existing.id;
        await em.query('UPDATE webhook_events SET attempts = attempts + 1 WHERE id = $1', [eventId]);
      }
      const finish = async (status: 'PROCESSED' | 'IGNORED' | 'FAILED', error?: string) => {
        await em.query(
          'UPDATE webhook_events SET status = $2, last_error = $3, processed_at = now() WHERE id = $1',
          [eventId, status, error ?? null],
        );
        return status;
      };

      if (body.code !== '00' || body.data.code !== '00') return finish('IGNORED', `code ${body.code}/${body.data.code}`);
      const outcome = await this.settle(em, orderCode, Number(body.data.amount));
      if (outcome === 'UNKNOWN_ORDER') return finish('IGNORED', 'unknown order');
      if (outcome === 'AMOUNT_MISMATCH') return finish('FAILED', 'amount mismatch');
      return finish('PROCESSED');
    });
  }

  /** Asks PayOS for the order's state and applies it. */
  async reconcile(orderCode: number): Promise<OrderRow['status'] | null> {
    const info = await this.payos.getPayment(orderCode);
    return this.db.transaction(async (em) => {
      if (info.status === 'PAID') {
        await this.settle(em, orderCode, info.amountPaid);
      } else if (info.status === 'CANCELLED' || info.status === 'EXPIRED') {
        await em.query(
          `UPDATE payment_orders SET status = $2, updated_at = now()
           WHERE provider = 'PAYOS' AND order_code = $1 AND status = 'PENDING'`,
          [orderCode, info.status],
        );
      } else {
        await em.query(
          `UPDATE payment_orders SET updated_at = now() WHERE provider = 'PAYOS' AND order_code = $1 AND status = 'PENDING'`,
          [orderCode],
        );
      }
      const [row]: { status: OrderRow['status'] }[] = await em.query(
        `SELECT status FROM payment_orders WHERE provider = 'PAYOS' AND order_code = $1`,
        [orderCode],
      );
      return row?.status ?? null;
    });
  }

  /**
   * UC-SYS-04: closes PENDING orders whose link expired. Each is checked with PayOS
   * first, so a payment made at the last minute is credited rather than dropped.
   */
  async expireStale(limit: number): Promise<number> {
    const rows: { order_code: string }[] = await this.db.query(
      `SELECT order_code FROM payment_orders
       WHERE status = 'PENDING' AND expires_at < now() - make_interval(mins => $1)
       ORDER BY expires_at LIMIT $2`,
      [EXPIRY_GRACE_MINUTES, limit],
    );
    let closed = 0;
    for (const { order_code } of rows) {
      const orderCode = Number(order_code);
      try {
        if (this.payos.configured) {
          const status = await this.reconcile(orderCode);
          if (status !== 'PENDING') {
            closed++;
            continue;
          }
          await this.payos.cancel(orderCode, 'Hết hạn').catch(() => undefined);
        }
        // UPDATE answers [rows, rowCount] in TypeORM
        const [, count]: [unknown[], number] = await this.db.query(
          `UPDATE payment_orders SET status = 'EXPIRED', updated_at = now()
           WHERE provider = 'PAYOS' AND order_code = $1 AND status = 'PENDING'`,
          [orderCode],
        );
        closed += count;
      } catch (error) {
        this.logger.warn(`Expiring order ${orderCode} failed: ${(error as Error).message}`);
      }
    }
    return closed;
  }

  /**
   * Credits a paid order once. A late payment on an expired or cancelled order is still
   * credited (the money arrived). A different amount is not credited automatically: the
   * order is marked FAILED for an administrator.
   */
  private async settle(em: EntityManager, orderCode: number, paidAmount: number): Promise<SettleOutcome> {
    const [owner]: { user_id: string }[] = await em.query(
      `SELECT user_id FROM payment_orders WHERE provider = 'PAYOS' AND order_code = $1`,
      [orderCode],
    );
    if (!owner) return 'UNKNOWN_ORDER';
    // Same lock order as every money change: user, wallet, then the order.
    await this.ledger.lockWallet(em, owner.user_id);
    const [order]: OrderRow[] = await em.query(
      `SELECT * FROM payment_orders WHERE provider = 'PAYOS' AND order_code = $1 FOR UPDATE`,
      [orderCode],
    );
    if (order.status === 'PAID') return 'ALREADY_PAID';
    if (paidAmount !== Number(order.amount)) {
      this.logger.error(`PayOS order ${orderCode}: paid ${paidAmount}, expected ${order.amount}`);
      await em.query(
        `UPDATE payment_orders SET status = 'FAILED', paid_amount = $2, updated_at = now() WHERE id = $1`,
        [order.id, paidAmount],
      );
      return 'AMOUNT_MISMATCH';
    }
    await this.ledger.credit(em, order.user_id, {
      amount: Number(order.amount),
      key: `PAYOS:${orderCode}`,
      source: 'PAYOS',
      reason: 'TOPUP',
      reference: { type: 'PAYMENT_ORDER', id: order.id },
      note: `Nạp tiền PayOS #${orderCode}`,
    });
    await em.query(
      `UPDATE payment_orders SET status = 'PAID', paid_at = now(), paid_amount = $2, updated_at = now() WHERE id = $1`,
      [order.id, paidAmount],
    );
    return 'PAID';
  }
}
