import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { BillingJobs } from '../src/jobs/billing-jobs.service.js';
import { LedgerService } from '../src/modules/billing/ledger.service.js';
import { PackagePurchasesService } from '../src/modules/packages/package-purchases.service.js';
import { signPayos } from '../src/modules/wallet/payos.client.js';
import { TopupsService } from '../src/modules/wallet/topups.service.js';
import { createTestApp, devSignIn } from './app.js';

// Wallet, PayOS top-up, BR-01 payment order, post bump/renew/VIP, packages and
// subscriptions (docs/conventions/payments.md "Test bắt buộc"). PayOS is a fake behind fetch.
const { PAYOS_URL, CHECKSUM } = vi.hoisted(() => {
  // Before the imports: ConfigModule.forRoot reads the environment when AppModule loads.
  const env = { PAYOS_URL: 'https://payos.test', CHECKSUM: 'e2e-checksum-key' };
  Object.assign(process.env, {
    PAYOS_CLIENT_ID: 'e2e-client',
    PAYOS_API_KEY: 'e2e-api-key',
    PAYOS_CHECKSUM_KEY: env.CHECKSUM,
    PAYOS_API_URL: env.PAYOS_URL,
  });
  return env;
});

interface FakeOrder {
  amount: number;
  status: 'PENDING' | 'PAID' | 'CANCELLED' | 'EXPIRED';
  amountPaid: number;
}

describe('Billing (e2e)', () => {
  let app: INestApplication<App>;
  let http: ReturnType<typeof request>;
  let db: DataSource;
  let jobs: BillingJobs;
  const payos = new Map<number, FakeOrder>();
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.startsWith(PAYOS_URL)) return realFetch(input, init);
      const path = url.slice(PAYOS_URL.length);
      const ok = (data: unknown) => Response.json({ code: '00', desc: 'success', data });
      const create = path === '/v2/payment-requests' && init?.method === 'POST';
      if (create) {
        const body = JSON.parse(init.body as string) as { orderCode: number; amount: number; signature: string };
        payos.set(body.orderCode, { amount: body.amount, status: 'PENDING', amountPaid: 0 });
        return ok({ paymentLinkId: `pl${body.orderCode}`, checkoutUrl: `https://pay.payos.test/${body.orderCode}` });
      }
      const match = /^\/v2\/payment-requests\/(\d+)(\/cancel)?$/.exec(path);
      if (!match) return Response.json({ code: '101', desc: 'not found' }, { status: 404 });
      // Orders left PENDING by earlier runs on the dev database: closed on PayOS's side.
      const order = payos.get(Number(match[1])) ?? ({ amount: 0, status: 'EXPIRED', amountPaid: 0 } as FakeOrder);
      if (match[2]) order.status = 'CANCELLED';
      return ok({ orderCode: Number(match[1]), amount: order.amount, amountPaid: order.amountPaid, status: order.status });
    });
    app = await createTestApp();
    http = request(app.getHttpServer());
    db = app.get(DataSource);
    // The API process does not schedule jobs; build the worker's job service by hand.
    jobs = new BillingJobs(db, app.get(TopupsService), app.get(PackagePurchasesService), app.get(LedgerService));
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const keyed = (token: string, key = randomUUID()) => ({ ...as(token), 'Idempotency-Key': key });

  const wallet = async (token: string) =>
    (await http.get('/api/v1/me/wallet').set(as(token)).expect(200)).body.data as {
      mainBalance: number;
      promoBalance: number;
      spendable: number;
    };

  /** Money for tests that are not about top-up: straight through the ledger. */
  async function fund(userId: string, amount: number, balanceType: 'MAIN' | 'PROMO' = 'MAIN') {
    await db.transaction((em) =>
      app.get(LedgerService).credit(em, userId, {
        amount,
        key: `E2E:${randomUUID()}`,
        source: balanceType === 'PROMO' ? 'PROMO' : 'ADMIN',
        reason: balanceType === 'PROMO' ? 'PROMO_GRANT' : 'ADMIN_ADJUST',
        reference: { type: 'E2E', id: randomUUID() },
        balanceType,
      }),
    );
  }

  /** Uses up this month's free posts so the next publish goes to step 2/3 of BR-01. */
  async function spendFreeQuota(token: string, userId: string) {
    await http.get('/api/v1/me/quota').set(as(token)).expect(200);
    await db.query(
      `UPDATE user_package_quotas q SET remaining = 0 FROM user_packages up
       WHERE up.id = q.user_package_id AND up.user_id = $1 AND up.source = 'FREE_MONTHLY'`,
      [userId],
    );
  }

  async function draft(token: string, n = 1): Promise<string> {
    const created = await http
      .post('/api/v1/me/posts')
      .set(as(token))
      .send({
        transactionType: 'SELL',
        propertyType: 'CHCC',
        title: `Bán căn hộ thanh toán số ${n} quận Ba Đình`,
        description: 'Căn hộ thoáng, gần hồ, nội thất đầy đủ, sổ hồng chính chủ, vào ở ngay.',
        price: 3_000_000_000,
        areaM2: 70,
        provinceCode: '01',
        wardCode: '00004',
        contactName: 'Chị Lan',
        contactPhone: '0912345678',
        imageUploadIds: [],
      })
      .expect(201);
    return created.body.data.id as string;
  }

  function webhook(orderCode: number, amount: number, reference = `FT${orderCode}`) {
    const data = {
      orderCode,
      amount,
      description: `NDQ${orderCode}`,
      accountNumber: '0123456789',
      reference,
      transactionDateTime: '2026-12-05 10:00:00',
      currency: 'VND',
      paymentLinkId: `pl${orderCode}`,
      code: '00',
      desc: 'success',
      counterAccountBankId: '',
      counterAccountBankName: '',
      counterAccountName: null,
      counterAccountNumber: null,
      virtualAccountName: '',
      virtualAccountNumber: '',
    };
    return { code: '00', desc: 'success', success: true, data, signature: signPayos(CHECKSUM, data) };
  }

  describe('top-up through PayOS (UC-WALLET-02)', () => {
    it('credits once per paid order, however often the webhook comes', async () => {
      const { accessToken } = await devSignIn(app, 'topup');
      const order = await http.post('/api/v1/me/wallet/topups').set(as(accessToken)).send({ amount: 50_000 }).expect(201);
      expect(order.body.data).toMatchObject({ amount: 50_000, status: 'PENDING' });
      expect(order.body.data.checkoutUrl).toContain('pay.payos.test');
      const code = order.body.data.orderCode as number;

      const body = webhook(code, 50_000);
      const results = await Promise.all([
        http.post('/api/v1/webhooks/payos').send(body),
        http.post('/api/v1/webhooks/payos').send(body),
        http.post('/api/v1/webhooks/payos').send(body),
      ]);
      expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
      expect((await wallet(accessToken)).mainBalance).toBe(50_000);

      const status = await http.get(`/api/v1/me/wallet/topups/${code}`).set(as(accessToken)).expect(200);
      expect(status.body.data).toMatchObject({ status: 'PAID', checkoutUrl: null });
      const entries = await http.get('/api/v1/me/wallet/entries').set(as(accessToken)).expect(200);
      expect(entries.body.data).toHaveLength(1);
      expect(entries.body.data[0]).toMatchObject({
        amount: 50_000,
        balanceAfter: 50_000,
        source: { code: 'PAYOS' },
        reason: { code: 'TOPUP' },
      });
    });

    it('refuses a bad signature and does not credit a different amount', async () => {
      const { accessToken } = await devSignIn(app, 'topup-bad');
      const order = await http.post('/api/v1/me/wallet/topups').set(as(accessToken)).send({ amount: 20_000 }).expect(201);
      const code = order.body.data.orderCode as number;

      const forged = { ...webhook(code, 20_000), signature: 'f'.repeat(64) };
      const refused = await http.post('/api/v1/webhooks/payos').send(forged).expect(400);
      expect(refused.body.error.code).toBe('INVALID_SIGNATURE');

      await http.post('/api/v1/webhooks/payos').send(webhook(code, 2_000)).expect(200);
      expect((await wallet(accessToken)).mainBalance).toBe(0);
      const status = await http.get(`/api/v1/me/wallet/topups/${code}`).set(as(accessToken)).expect(200);
      expect(status.body.data.status).toBe('FAILED');
    });

    it('validates the amount and ignores the PayOS test webhook of an unknown order', async () => {
      const { accessToken } = await devSignIn(app, 'topup-validate');
      await http.post('/api/v1/me/wallet/topups').set(as(accessToken)).send({ amount: 5_000 }).expect(400);
      await http.post('/api/v1/me/wallet/topups').set(as(accessToken)).send({ amount: 10_500 }).expect(400);
      await http.post('/api/v1/webhooks/payos').send(webhook(123, 3_000)).expect(200);
    });

    it('credits a paid order found by asking PayOS when the webhook never came', async () => {
      const { accessToken } = await devSignIn(app, 'topup-reconcile');
      const order = await http.post('/api/v1/me/wallet/topups').set(as(accessToken)).send({ amount: 30_000 }).expect(201);
      const code = order.body.data.orderCode as number;
      Object.assign(payos.get(code)!, { status: 'PAID', amountPaid: 30_000 });
      // The status check asks PayOS at most every 3 s per order (updated_at is set by a trigger).
      await new Promise((resolve) => setTimeout(resolve, 3_100));

      const status = await http.get(`/api/v1/me/wallet/topups/${code}`).set(as(accessToken)).expect(200);
      expect(status.body.data.status).toBe('PAID');
      // The webhook arriving afterwards adds nothing.
      await http.post('/api/v1/webhooks/payos').send(webhook(code, 30_000)).expect(200);
      expect((await wallet(accessToken)).mainBalance).toBe(30_000);
    });

    it('the expiry job closes unpaid orders and credits late payments (UC-SYS-04)', async () => {
      const { accessToken } = await devSignIn(app, 'topup-expire');
      const unpaid = await http.post('/api/v1/me/wallet/topups').set(as(accessToken)).send({ amount: 10_000 }).expect(201);
      const late = await http.post('/api/v1/me/wallet/topups').set(as(accessToken)).send({ amount: 40_000 }).expect(201);
      const unpaidCode = unpaid.body.data.orderCode as number;
      const lateCode = late.body.data.orderCode as number;
      Object.assign(payos.get(lateCode)!, { status: 'PAID', amountPaid: 40_000 });
      await db.query(
        `UPDATE payment_orders SET expires_at = now() - interval '1 hour' WHERE order_code = ANY($1::bigint[])`,
        [[unpaidCode, lateCode]],
      );

      await jobs.expireTopups();
      const list = await http.get('/api/v1/me/wallet/topups').set(as(accessToken)).expect(200);
      const byCode = new Map(list.body.data.map((o: { orderCode: number; status: string }) => [o.orderCode, o.status]));
      expect(byCode.get(unpaidCode)).toBe('EXPIRED');
      expect(byCode.get(lateCode)).toBe('PAID');
      expect(payos.get(unpaidCode)!.status).toBe('CANCELLED');
      expect((await wallet(accessToken)).mainBalance).toBe(40_000);
    });
  });

  describe('BR-01 payment order', () => {
    it('free package first, then a paid package of the same level, then promo, then main', async () => {
      const { accessToken, user } = await devSignIn(app, 'br01');
      // (1) free monthly package
      const first = await http.post(`/api/v1/me/posts/${await draft(accessToken, 1)}/publish`).set(as(accessToken)).expect(200);
      expect(first.body.payment).toMatchObject({ paidBy: 'QUOTA', amount: 0 });

      // (3) wallet: promotional balance first, the rest from main
      await spendFreeQuota(accessToken, user.id);
      await fund(user.id, 15_000, 'PROMO');
      await fund(user.id, 1_050_000);
      const second = await http.post(`/api/v1/me/posts/${await draft(accessToken, 2)}/publish`).set(as(accessToken)).expect(200);
      expect(second.body.payment).toMatchObject({ paidBy: 'WALLET', amount: 20_000, promo: 15_000, main: 5_000 });
      expect(await wallet(accessToken)).toMatchObject({ promoBalance: 0, mainBalance: 1_045_000 });

      // (2) a paid GOLD package covers a GOLD post
      const packages = await http.get('/api/v1/packages').expect(200);
      const gold = packages.body.data.find((p: { code: string }) => p.code === 'GOLD');
      const monthly = gold.prices.find((p: { months: number; isSubscription: boolean }) => p.months === 1 && !p.isSubscription);
      await http.post('/api/v1/me/packages/purchases').set(keyed(accessToken)).send({ priceId: monthly.id }).expect(200);
      const third = await http
        .post(`/api/v1/me/posts/${await draft(accessToken, 3)}/publish`)
        .set(as(accessToken))
        .send({ vipLevel: 'GOLD' })
        .expect(200);
      expect(third.body.payment).toMatchObject({ paidBy: 'QUOTA' });
      expect(third.body.data.vipLevel).toBe('GOLD');
      expect((await wallet(accessToken)).mainBalance).toBe(45_000);

      // The GOLD package also holds one DIAMOND post; after it, DIAMOND costs 200 000:
      // not enough, 402, and the post stays a draft at its old level.
      const diamond = await http
        .post(`/api/v1/me/posts/${await draft(accessToken, 4)}/publish`)
        .set(as(accessToken))
        .send({ vipLevel: 'DIAMOND' })
        .expect(200);
      expect(diamond.body.payment.paidBy).toBe('QUOTA');
      const diamondId = await draft(accessToken, 5);
      const refused = await http
        .post(`/api/v1/me/posts/${diamondId}/publish`)
        .set(as(accessToken))
        .send({ vipLevel: 'DIAMOND' })
        .expect(402);
      expect(refused.body.error).toMatchObject({ code: 'INSUFFICIENT_BALANCE', details: { required: 200_000 } });
      const kept = await http.get(`/api/v1/me/posts/${diamondId}`).set(as(accessToken)).expect(200);
      expect(kept.body.data).toMatchObject({ status: { code: 'DRAFT' }, vipLevel: 'NORMAL' });
    });

    it('two paid publishes at once with money for one: exactly one succeeds, balance never negative', async () => {
      const { accessToken, user } = await devSignIn(app, 'race');
      await spendFreeQuota(accessToken, user.id);
      await fund(user.id, 20_000);
      const ids = [await draft(accessToken, 1), await draft(accessToken, 2)];
      const results = await Promise.all(ids.map((id) => http.post(`/api/v1/me/posts/${id}/publish`).set(as(accessToken))));
      expect(results.map((r) => r.status).sort((x, y) => x - y)).toEqual([200, 402]);
      expect((await wallet(accessToken)).mainBalance).toBe(0);
    });

    it('a negative balance blocks posting even with package posts left; a frozen wallet blocks too', async () => {
      const { accessToken, user } = await devSignIn(app, 'negative');
      await http.get('/api/v1/me/quota').set(as(accessToken)).expect(200);
      // As after a store refund of money already spent (UC-WALLET-06).
      await db.query(`INSERT INTO wallets (user_id, main_balance) VALUES ($1, -10000)`, [user.id]);
      const id = await draft(accessToken);
      const refused = await http.post(`/api/v1/me/posts/${id}/publish`).set(as(accessToken)).expect(402);
      expect(refused.body.error.details.reason).toBe('NEGATIVE_BALANCE');
      // Topping up is still possible.
      await http.post('/api/v1/me/wallet/topups').set(as(accessToken)).send({ amount: 10_000 }).expect(201);

      await db.query(`UPDATE wallets SET main_balance = 0, is_frozen = true WHERE user_id = $1`, [user.id]);
      const frozen = await http.post(`/api/v1/me/posts/${id}/publish`).set(as(accessToken)).expect(403);
      expect(frozen.body.error.code).toBe('WALLET_FROZEN');
    });
  });

  describe('bump, renew, VIP (UC-POST-05/06/07)', () => {
    it('charges each action once per Idempotency-Key', async () => {
      const { accessToken, user } = await devSignIn(app, 'post-actions');
      const id = await draft(accessToken);
      const published = await http.post(`/api/v1/me/posts/${id}/publish`).set(as(accessToken)).expect(200);
      await fund(user.id, 300_000);

      // Bump: 5 000 for NORMAL, needs a key, same key twice charges once.
      await http.post(`/api/v1/me/posts/${id}/bump`).set(as(accessToken)).expect(400);
      const key = randomUUID();
      const [a, b] = await Promise.all([
        http.post(`/api/v1/me/posts/${id}/bump`).set(keyed(accessToken, key)),
        http.post(`/api/v1/me/posts/${id}/bump`).set(keyed(accessToken, key)),
      ]);
      expect([a.status, b.status]).toEqual([200, 200]);
      expect([a.body.payment.replayed, b.body.payment.replayed].sort((x, y) => Number(x) - Number(y))).toEqual([false, true]);
      expect(Date.parse(a.body.data.bumpedAt)).toBeGreaterThanOrEqual(Date.parse(published.body.data.bumpedAt));
      expect((await wallet(accessToken)).mainBalance).toBe(295_000);

      // Renew: a free-package post is used first (4 left), adds 30 days.
      const renewed = await http.post(`/api/v1/me/posts/${id}/renew`).set(keyed(accessToken)).expect(200);
      expect(renewed.body.payment.paidBy).toBe('QUOTA');
      const added = Date.parse(renewed.body.data.expiresAt) - Date.parse(published.body.data.expiresAt);
      expect(Math.round(added / 86_400_000)).toBe(30);

      // Upgrade to GOLD: 100 000 from the wallet; downgrade: free.
      const upgraded = await http
        .post(`/api/v1/me/posts/${id}/vip`)
        .set(keyed(accessToken))
        .send({ vipLevel: 'GOLD' })
        .expect(200);
      expect(upgraded.body).toMatchObject({ data: { vipLevel: 'GOLD' }, payment: { amount: 100_000 } });
      const down = await http
        .post(`/api/v1/me/posts/${id}/vip`)
        .set(keyed(accessToken))
        .send({ vipLevel: 'SILVER' })
        .expect(200);
      expect(down.body.payment.amount).toBe(0);
      expect((await wallet(accessToken)).mainBalance).toBe(195_000);

      // Bumping a draft is refused.
      const other = await draft(accessToken, 2);
      await http.post(`/api/v1/me/posts/${other}/bump`).set(keyed(accessToken)).expect(409);
    });

    it('renewing an expired post brings it back', async () => {
      const { accessToken } = await devSignIn(app, 'renew-expired');
      const id = await draft(accessToken);
      await http.post(`/api/v1/me/posts/${id}/publish`).set(as(accessToken)).expect(200);
      await db.query(
        `UPDATE posts SET published_at = now() - interval '40 days', expires_at = now() - interval '1 day' WHERE id = $1`,
        [id],
      );
      const before = await http.get(`/api/v1/me/posts/${id}`).set(as(accessToken)).expect(200);
      expect(before.body.data.status.code).toBe('EXPIRED');
      const renewed = await http.post(`/api/v1/me/posts/${id}/renew`).set(keyed(accessToken)).expect(200);
      expect(renewed.body.data.status.code).toBe('PUBLISHED');
      expect(Date.parse(renewed.body.data.expiresAt)).toBeGreaterThan(Date.now() + 29 * 86_400_000);
    });
  });

  describe('packages (UC-PACKAGE-01/02/03)', () => {
    it('lists weighted, rounded prices', async () => {
      const packages = await http.get('/api/v1/packages').expect(200);
      const diamond = packages.body.data.find((p: { code: string }) => p.code === 'DIAMOND');
      const amounts = diamond.prices
        .filter((p: { isSubscription: boolean }) => !p.isSubscription)
        .map((p: { months: number; amount: number }) => [p.months, p.amount]);
      expect(amounts).toEqual([
        [1, 2_000_000],
        [3, 5_700_000],
        [6, 10_500_000],
      ]);
      const fees = await http.get('/api/v1/fees/posts').expect(200);
      expect(fees.body.data).toContainEqual(
        expect.objectContaining({ action: expect.objectContaining({ code: 'POST_BUMP' }), amount: 5_000 }),
      );
    });

    it('buys n months as n monthly periods, once per key; 402 without money', async () => {
      const { accessToken, user } = await devSignIn(app, 'buy');
      const packages = await http.get('/api/v1/packages').expect(200);
      const silver = packages.body.data.find((p: { code: string }) => p.code === 'SILVER');
      const threeMonths = silver.prices.find((p: { months: number; isSubscription: boolean }) => p.months === 3 && !p.isSubscription);

      const poor = await http
        .post('/api/v1/me/packages/purchases')
        .set(keyed(accessToken))
        .send({ priceId: threeMonths.id })
        .expect(402);
      expect(poor.body.error.code).toBe('INSUFFICIENT_BALANCE');

      await fund(user.id, 3_000_000);
      const key = randomUUID();
      const bought = await http.post('/api/v1/me/packages/purchases').set(keyed(accessToken, key)).send({ priceId: threeMonths.id }).expect(200);
      const again = await http.post('/api/v1/me/packages/purchases').set(keyed(accessToken, key)).send({ priceId: threeMonths.id }).expect(200);
      expect(again.body.data.id).toBe(bought.body.data.id);
      expect(bought.body.data).toMatchObject({ packageCode: 'SILVER', months: 3, amount: 2_280_000 });
      expect((await wallet(accessToken)).mainBalance).toBe(720_000);

      const periods: { period_index: number }[] = await db.query(
        'SELECT period_index FROM user_packages WHERE purchase_id = $1 ORDER BY period_index',
        [bought.body.data.id],
      );
      expect(periods.map((p) => p.period_index)).toEqual([1, 2, 3]);
      // Only this month's period counts now (D5/D7).
      const quota = await http.get('/api/v1/me/quota').set(as(accessToken)).expect(200);
      const silverRows = quota.body.data.filter((q: { packageCode: string }) => q.packageCode === 'SILVER');
      expect(silverRows).toContainEqual(expect.objectContaining({ vipLevel: expect.objectContaining({ code: 'SILVER' }), remaining: 5 }));
      expect(silverRows).toHaveLength(2); // SILVER and NORMAL posts of one period
    });

    it('wallet subscription: renews from the wallet, stops when cancelled or out of money', async () => {
      const { accessToken, user } = await devSignIn(app, 'subscribe');
      const packages = await http.get('/api/v1/packages').expect(200);
      const gold = packages.body.data.find((p: { code: string }) => p.code === 'GOLD');
      const sub = gold.prices.find((p: { isSubscription: boolean }) => p.isSubscription);
      await fund(user.id, 2_500_000);
      await http.post('/api/v1/me/packages/purchases').set(keyed(accessToken)).send({ priceId: sub.id }).expect(200);
      const twice = await http.post('/api/v1/me/packages/purchases').set(keyed(accessToken)).send({ priceId: sub.id }).expect(409);
      expect(twice.body.error.code).toBe('SUBSCRIPTION_EXISTS');

      const mine = await http.get('/api/v1/me/packages').set(as(accessToken)).expect(200);
      const subscriptionId = mine.body.subscriptions[0].id as string;
      const due = () =>
        db.query(
          `UPDATE subscriptions SET current_period_end = now() - interval '1 minute',
             current_period_start = now() - interval '1 month' WHERE id = $1`,
          [subscriptionId],
        );

      // Period over, money enough: renewed, 1 000 000 taken.
      await due();
      await jobs.renewSubscriptions();
      let state = (await http.get('/api/v1/me/packages').set(as(accessToken)).expect(200)).body.subscriptions[0];
      expect(state.status).toBe('ACTIVE');
      expect(Date.parse(state.currentPeriodEnd)).toBeGreaterThan(Date.now() + 27 * 86_400_000);
      expect((await wallet(accessToken)).mainBalance).toBe(500_000);

      // Period over again, not enough money: the subscription ends.
      await due();
      await jobs.renewSubscriptions();
      state = (await http.get('/api/v1/me/packages').set(as(accessToken)).expect(200)).body.subscriptions[0];
      expect(state.status).toBe('EXPIRED');
      expect((await wallet(accessToken)).mainBalance).toBe(500_000);

      // A new one, cancelled: at the end of the period it is CANCELED without charge.
      await fund(user.id, 1_000_000);
      await http.post('/api/v1/me/packages/purchases').set(keyed(accessToken)).send({ priceId: sub.id }).expect(200);
      const latest = (await http.get('/api/v1/me/packages').set(as(accessToken)).expect(200)).body.subscriptions[0];
      const cancelled = await http.post(`/api/v1/me/subscriptions/${latest.id}/cancel`).set(as(accessToken)).expect(200);
      expect(cancelled.body.data.autoRenew).toBe(false);
      await db.query(
        `UPDATE subscriptions SET current_period_start = now() - interval '1 month',
           current_period_end = now() - interval '1 minute' WHERE id = $1`,
        [latest.id],
      );
      await jobs.renewSubscriptions();
      const ended = (await http.get('/api/v1/me/packages').set(as(accessToken)).expect(200)).body.subscriptions[0];
      expect(ended.status).toBe('CANCELED');
      expect((await wallet(accessToken)).mainBalance).toBe(500_000);
    });
  });
});
