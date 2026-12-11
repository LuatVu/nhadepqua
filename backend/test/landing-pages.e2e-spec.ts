import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { v7 as uuidv7 } from 'uuid';
import { LedgerService } from '../src/modules/billing/ledger.service.js';
import { createTestApp, devSignIn } from './app.js';

// Landing pages (phase 5): publish fee per kind from the wallet, 402 without money,
// replays do not charge twice, renew, one agent page per account, owner-only access,
// consultation requests (merge, limit, honeypot, e-mail to the owner), posts attached to
// a project, reports and take-down, URL resolution.
describe('Landing pages (e2e)', () => {
  let app: INestApplication<App>;
  let http: ReturnType<typeof request>;
  let db: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function fund(userId: string, amount: number) {
    await db.transaction((em) =>
      app.get(LedgerService).credit(em, userId, {
        amount,
        key: `E2E:${randomUUID()}`,
        source: 'ADMIN',
        reason: 'ADMIN_ADJUST',
        reference: { type: 'E2E', id: randomUUID() },
        balanceType: 'MAIN',
      }),
    );
  }

  /** An image as the browser leaves it after uploading (size known, not attached yet). */
  async function image(userId: string): Promise<string> {
    const id = uuidv7();
    await db.query(
      `INSERT INTO uploads (id, user_id, bucket, storage_key, purpose, mime_type, size_bytes, width, height, status)
       VALUES ($1, $2, 'PUBLIC', $3, 'LANDING_IMAGE', 'image/jpeg', 1000, 1600, 900, 'PENDING')`,
      [id, userId, `e2e/landing/${id}.jpg`],
    );
    return id;
  }

  /** The fee in force, as owners see it before paying. */
  const fee = async (token: string, kind: string, which: 'publishAmount' | 'renewAmount') => {
    const fees = (await http.get('/api/v1/me/landing-pages/fees').set(as(token)).expect(200)).body.data as {
      kind: { code: string };
      publishAmount: number;
      renewAmount: number;
    }[];
    return fees.find((f) => f.kind.code === kind)![which];
  };

  const balance = async (token: string) => (await http.get('/api/v1/me/wallet').set(as(token)).expect(200)).body.data.spendable as number;

  async function pageBody(userId: string, kind = 'PROJECT', title = 'Khu đô thị Sông Hồng Garden') {
    return {
      kind,
      title,
      summary: 'Khu đô thị ven sông, căn hộ và liền kề, bàn giao 2027.',
      provinceCode: '01',
      wardCode: '00004',
      contactPhone: '0912345678',
      coverUploadId: await image(userId),
      latitude: 21.03,
      longitude: 105.85,
      ...(kind === 'PROJECT' ? { investor: 'Công ty CP Sông Hồng', projectStatus: 'SELLING', priceFrom: 3_200_000_000 } : {}),
      sections: [
        { type: 'TEXT', background: 'WHITE', title: 'Tổng quan', body: 'Dự án nằm bên sông, nhiều cây xanh.' },
        { type: 'MAP', background: 'SOFT', title: 'Vị trí' },
      ],
    };
  }

  async function publishedPage(name: string, kind = 'PROJECT') {
    const owner = await devSignIn(app, name);
    await fund(owner.user.id, 1_000_000);
    const created = await http.post('/api/v1/me/landing-pages').set(as(owner.accessToken)).send(await pageBody(owner.user.id, kind)).expect(201);
    const published = await http.post(`/api/v1/me/landing-pages/${created.body.data.id}/publish`).set(as(owner.accessToken)).expect(200);
    return { owner, page: published.body.data as { id: string; publicId: number; path: string } };
  }

  it('publishes for the fee of its kind, refuses without money, and does not charge a replay', async () => {
    const owner = await devSignIn(app, 'lp-publish');
    const created = await http.post('/api/v1/me/landing-pages').set(as(owner.accessToken)).send(await pageBody(owner.user.id)).expect(201);
    const id = created.body.data.id as string;
    expect(created.body.data.status.code).toBe('DRAFT');

    const poor = await http.post(`/api/v1/me/landing-pages/${id}/publish`).set(as(owner.accessToken)).expect(402);
    expect(poor.body.error.code).toBe('INSUFFICIENT_BALANCE');
    expect((await http.get(`/api/v1/me/landing-pages/${id}`).set(as(owner.accessToken)).expect(200)).body.data.status.code).toBe('DRAFT');

    const price = await fee(owner.accessToken, 'PROJECT', 'publishAmount');
    expect(price).toBeGreaterThan(0);
    await fund(owner.user.id, price + 10_000);
    const first = await http.post(`/api/v1/me/landing-pages/${id}/publish`).set(as(owner.accessToken)).expect(200);
    expect(first.body.payment).toMatchObject({ paidBy: 'WALLET', amount: price });
    expect(first.body.data.status.code).toBe('PUBLISHED');
    const again = await http.post(`/api/v1/me/landing-pages/${id}/publish`).set(as(owner.accessToken)).expect(200);
    expect(again.body.data.status.code).toBe('PUBLISHED');
    expect(await balance(owner.accessToken)).toBe(10_000);

    const entries = await db.query(`SELECT reason, amount FROM wallet_entries WHERE user_id = $1 AND amount < 0`, [owner.user.id]);
    expect(entries).toEqual([expect.objectContaining({ reason: 'PROJECT_PUBLISH' })]);
  });

  it('requires the cover and contact details before publishing', async () => {
    const owner = await devSignIn(app, 'lp-incomplete');
    await fund(owner.user.id, 1_000_000);
    const created = await http
      .post('/api/v1/me/landing-pages')
      .set(as(owner.accessToken))
      .send({ kind: 'PROJECT', title: 'Dự án chưa đủ thông tin', sections: [] })
      .expect(201);
    expect(created.body.data.missingToPublish.length).toBeGreaterThan(0);
    const response = await http.post(`/api/v1/me/landing-pages/${created.body.data.id}/publish`).set(as(owner.accessToken)).expect(400);
    expect(response.body.error.code).toBe('LANDING_INCOMPLETE');
    expect(await balance(owner.accessToken)).toBe(1_000_000);
  });

  it('renews once per idempotency key, adding the renewal days to the expiry', async () => {
    const { owner, page } = await publishedPage('lp-renew', 'AGENT_PAGE');
    const before = (await http.get(`/api/v1/me/landing-pages/${page.id}`).set(as(owner.accessToken)).expect(200)).body.data;
    const price = await fee(owner.accessToken, 'AGENT_PAGE', 'renewAmount');
    expect(price).toBeGreaterThan(0);
    const wallet0 = await balance(owner.accessToken);
    const key = randomUUID();
    const renewed = await http.post(`/api/v1/me/landing-pages/${page.id}/renew`).set(as(owner.accessToken)).set('Idempotency-Key', key).expect(200);
    await http.post(`/api/v1/me/landing-pages/${page.id}/renew`).set(as(owner.accessToken)).set('Idempotency-Key', key).expect(200);
    expect(await balance(owner.accessToken)).toBe(wallet0 - price);
    expect(new Date(renewed.body.data.expiresAt).getTime()).toBeGreaterThan(new Date(before.expiresAt).getTime());
  });

  it('allows one agent page per account and keeps pages to their owner (404)', async () => {
    const owner = await devSignIn(app, 'lp-limit');
    const other = await devSignIn(app, 'lp-other');
    const body = await pageBody(owner.user.id, 'AGENT_PAGE', 'Nguyễn Văn An môi giới');
    const created = await http.post('/api/v1/me/landing-pages').set(as(owner.accessToken)).send(body).expect(201);
    const second = await http
      .post('/api/v1/me/landing-pages')
      .set(as(owner.accessToken))
      .send(await pageBody(owner.user.id, 'AGENT_PAGE', 'Trang môi giới thứ hai'))
      .expect(409);
    expect(second.body.error.code).toBe('LANDING_KIND_LIMIT');

    const id = created.body.data.id;
    await http.get(`/api/v1/me/landing-pages/${id}`).set(as(other.accessToken)).expect(404);
    await http.put(`/api/v1/me/landing-pages/${id}`).set(as(other.accessToken)).send(await pageBody(other.user.id, 'AGENT_PAGE')).expect(404);
    await http.post(`/api/v1/me/landing-pages/${id}/publish`).set(as(other.accessToken)).expect(404);
    await http.delete(`/api/v1/me/landing-pages/${id}`).set(as(other.accessToken)).expect(404);
    // Someone else's upload cannot be used as a cover.
    await http
      .put(`/api/v1/me/landing-pages/${id}`)
      .set(as(owner.accessToken))
      .send({ ...body, coverUploadId: await image(other.user.id) })
      .expect(422);
    // Drafts are not public.
    await http.get(`/api/v1/landing-pages/AGENT_PAGE/${created.body.data.publicId}`).expect(404);
  });

  it('takes consultation requests: e-mails the owner once, merges repeats, limits them, ignores bots', async () => {
    const { owner, page } = await publishedPage('lp-leads');
    // Dev sign-in leaves the account e-mail empty (only verified provider e-mails are kept).
    await db.query('UPDATE users SET email = $2 WHERE id = $1', [owner.user.id, `${owner.user.id}@e2e.test`]);
    const url = `/api/v1/landing-pages/PROJECT/${page.publicId}/leads`;
    const lead = { fullName: 'Trần Thị Bình', phone: '0987 654 321', need: 'BUY', message: 'Tôi cần căn 2 phòng ngủ', consent: true };

    // Five requests per hour per IP: these five use them all.
    await http.post(url).send({ ...lead, website: 'http://spam.example' }).expect(204);
    await http.post(url).send(lead).expect(204);
    await http.post(url).send({ ...lead, message: 'Gọi buổi tối giúp tôi' }).expect(204);
    await http.post(url).send(lead).expect(204);
    const limited = await http.post(url).send(lead).expect(429);
    expect(limited.body.error.code).toBe('TOO_MANY_LEADS');

    const list = await http.get('/api/v1/me/leads').set(as(owner.accessToken)).expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ phone: '0987654321', submitCount: 3, message: 'Tôi cần căn 2 phòng ngủ' });
    const summary = await http.get('/api/v1/me/leads/summary').set(as(owner.accessToken)).expect(200);
    expect(summary.body.data.newCount).toBe(1);

    const mails = await db.query(`SELECT to_email, subject FROM mail_outbox WHERE ref_type = 'LEAD' AND ref_id = $1`, [list.body.data[0].id]);
    expect(mails).toHaveLength(1);
    expect(mails[0].to_email).toMatch(/@e2e\.test$/);

    const other = await devSignIn(app, 'lp-leads-other');
    await http.patch(`/api/v1/me/leads/${list.body.data[0].id}`).set(as(other.accessToken)).send({ status: 'CONTACTED' }).expect(404);
    expect((await http.get('/api/v1/me/leads').set(as(other.accessToken)).expect(200)).body.data).toHaveLength(0);
    const updated = await http
      .patch(`/api/v1/me/leads/${list.body.data[0].id}`)
      .set(as(owner.accessToken))
      .send({ status: 'CONTACTED', ownerNote: 'Đã gọi, hẹn xem nhà mẫu' })
      .expect(200);
    expect(updated.body.data.status.code).toBe('CONTACTED');

    const csv = await http.get('/api/v1/me/leads/export').set(as(owner.accessToken)).expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('Trần Thị Bình');
  });

  it('attaches a post to a live project in its province; the project owner can hide it', async () => {
    const { owner, page } = await publishedPage('lp-posts');
    // Province links list only provinces with live pages of the kind.
    const provinces = (await http.get('/api/v1/landing-pages/provinces').query({ kind: 'PROJECT' }).expect(200)).body.data as {
      code: string;
      total: number;
    }[];
    expect(provinces.find((p) => p.code === '01')?.total).toBeGreaterThan(0);
    expect(provinces.every((p) => p.total > 0)).toBe(true);
    const seller = await devSignIn(app, 'lp-seller');
    const post = {
      transactionType: 'SELL',
      propertyType: 'CHCC',
      title: 'Bán căn hộ 2 phòng ngủ Sông Hồng Garden',
      description: 'Căn góc, view sông, nội thất cơ bản, sổ hồng lâu dài, giá tốt cho người mua ở.',
      price: 3_500_000_000,
      areaM2: 70,
      provinceCode: '01',
      wardCode: '00004',
      contactName: 'Chị Lan',
      contactPhone: '0901234567',
      imageUploadIds: [],
      projectPublicId: page.publicId,
    };
    const wrongProvince = await http
      .post('/api/v1/me/posts')
      .set(as(seller.accessToken))
      .send({ ...post, provinceCode: '04', wardCode: '01273' })
      .expect(400);
    expect(wrongProvince.body.error.details.fields).toEqual([expect.objectContaining({ field: 'projectPublicId' })]);

    const created = await http.post('/api/v1/me/posts').set(as(seller.accessToken)).send(post).expect(201);
    const postId = created.body.data.id as string;
    expect(created.body.data.project).toMatchObject({ publicId: page.publicId, live: true });
    await http.post(`/api/v1/me/posts/${postId}/publish`).set(as(seller.accessToken)).expect(200);

    const onPage = async () =>
      (await http.get(`/api/v1/landing-pages/PROJECT/${page.publicId}/posts`).expect(200)).body.data.map((p: { id: string }) => p.id);
    expect(await onPage()).toContain(postId);
    const detail = await http.get(`/api/v1/posts/${created.body.data.publicId}`).expect(200);
    expect(detail.body.data.project).toEqual({ title: 'Khu đô thị Sông Hồng Garden', path: page.path });

    const ownerList = await http.get(`/api/v1/me/landing-pages/${page.id}/posts`).set(as(owner.accessToken)).expect(200);
    expect(ownerList.body.data).toHaveLength(1);
    await http.put(`/api/v1/me/landing-pages/${page.id}/posts/${created.body.data.publicId}`).set(as(seller.accessToken)).send({ hidden: true }).expect(404);
    await http.put(`/api/v1/me/landing-pages/${page.id}/posts/${created.body.data.publicId}`).set(as(owner.accessToken)).send({ hidden: true }).expect(204);
    // A post that is not attached to this project.
    await http.put(`/api/v1/me/landing-pages/${page.id}/posts/999999999`).set(as(owner.accessToken)).send({ hidden: true }).expect(404);
    expect(await onPage()).not.toContain(postId);
  });

  it("links a post to its poster's live agent page, else their business page", async () => {
    const seller = await devSignIn(app, 'lp-poster');
    await fund(seller.user.id, 2_000_000);
    const created = await http
      .post('/api/v1/me/posts')
      .set(as(seller.accessToken))
      .send({
        transactionType: 'SELL',
        propertyType: 'CHCC',
        title: 'Bán căn hộ 3 phòng ngủ gần hồ, sổ hồng sẵn',
        description: 'Căn hộ thoáng, ba phòng ngủ, gần hồ, sổ hồng sẵn, chủ nhà cần bán nhanh trong tháng.',
        price: 4_100_000_000,
        areaM2: 95,
        provinceCode: '01',
        wardCode: '00004',
        contactName: 'Anh Nam',
        contactPhone: '0901234568',
        imageUploadIds: [],
      })
      .expect(201);
    await http.post(`/api/v1/me/posts/${created.body.data.id}/publish`).set(as(seller.accessToken)).expect(200);
    const ownerPage = async () => (await http.get(`/api/v1/posts/${created.body.data.publicId}`).expect(200)).body.data.ownerPage;
    expect(await ownerPage()).toBeNull();

    const publish = async (kind: string, title: string) => {
      const page = await http.post('/api/v1/me/landing-pages').set(as(seller.accessToken)).send(await pageBody(seller.user.id, kind, title)).expect(201);
      return (await http.post(`/api/v1/me/landing-pages/${page.body.data.id}/publish`).set(as(seller.accessToken)).expect(200)).body.data as {
        id: string;
        path: string;
      };
    };
    const business = await publish('BUSINESS_PAGE', 'Công ty Địa ốc Hồ Tây');
    expect(await ownerPage()).toMatchObject({ kind: 'BUSINESS_PAGE', kindLabel: 'Doanh nghiệp', title: 'Công ty Địa ốc Hồ Tây', path: business.path });
    const agent = await publish('AGENT_PAGE', 'Nguyễn Văn Nam');
    expect(await ownerPage()).toMatchObject({ kind: 'AGENT_PAGE', kindLabel: 'Môi giới', path: agent.path });
    // An expired agent page is not linked: the business page shows again.
    await db.query(`UPDATE landing_pages SET expires_at = now() - interval '1 minute' WHERE id = $1`, [agent.id]);
    expect(await ownerPage()).toMatchObject({ kind: 'BUSINESS_PAGE' });
  });

  it('resolves page URLs and takes a reported page down with an audit entry', async () => {
    const { owner, page } = await publishedPage('lp-report');
    const slug = page.path.slice(1);
    const resolve = (path: string) => http.get('/api/v1/seo/resolve').query({ path });

    expect((await resolve(page.path).expect(200)).body.data).toMatchObject({ kind: 'landing', landing: { kind: 'PROJECT', status: 'PUBLISHED', view: 'page' } });
    expect((await resolve(`${page.path}/tin-dang`).expect(200)).body.data).toMatchObject({ kind: 'landing', landing: { view: 'posts' } });
    expect((await resolve(`/sai-ten-da${page.publicId}`).expect(200)).body.data).toMatchObject({ kind: 'redirect', location: page.path });
    expect((await resolve('/du-an').expect(200)).body.data.kind).toBe('landing-listing');
    expect((await resolve('/moi-gioi-ha-noi').expect(200)).body.data.kind).toBe('landing-listing');
    expect(slug).toMatch(/-da\d+$/);

    const reporter = await devSignIn(app, 'lp-reporter');
    await http
      .post('/api/v1/reports')
      .set(as(reporter.accessToken))
      .send({ targetType: 'LANDING_PAGE', targetPublicId: page.publicId, reason: 'DESIGN_ONLY' })
      .expect(400);
    await http
      .post('/api/v1/reports')
      .set(as(reporter.accessToken))
      .send({ targetType: 'LANDING_PAGE', targetPublicId: page.publicId, reason: 'SCAM', detail: 'Thu tiền đặt cọc rồi không liên lạc được' })
      .expect(204);

    const moderator = await devSignIn(app, 'lp-mod');
    await db.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'MODERATOR')`, [moderator.user.id]);
    await http.get('/api/v1/admin/reports').set(as(owner.accessToken)).expect(403);
    const reports = await http.get('/api/v1/admin/reports').query({ targetType: 'LANDING_PAGE', pageSize: 100 }).set(as(moderator.accessToken)).expect(200);
    const report = reports.body.data.find((r: { target: { id: string } }) => r.target.id === page.id);
    expect(report).toMatchObject({ reason: { code: 'SCAM' }, target: { path: page.path, status: 'PUBLISHED' } });

    await http
      .post(`/api/v1/admin/reports/${report.id}/resolve`)
      .set(as(moderator.accessToken))
      .send({ action: 'TAKE_DOWN', note: 'Trang lừa đảo đặt cọc' })
      .expect(204);
    await http.get(`/api/v1/landing-pages/PROJECT/${page.publicId}`).expect(404);
    expect((await resolve(page.path).expect(200)).body.data.kind).toBe('not_found');
    const mine = await http.get(`/api/v1/me/landing-pages/${page.id}`).set(as(owner.accessToken)).expect(200);
    expect(mine.body.data.status.code).toBe('REMOVED');
    const audit = await db.query(`SELECT reason FROM admin_audit_logs WHERE action = 'LANDING_TAKE_DOWN' AND target_id = $1`, [page.id]);
    expect(audit).toEqual([{ reason: 'Trang lừa đảo đặt cọc' }]);
    const closed = await db.query(`SELECT after_data AS after FROM admin_audit_logs WHERE action = 'REPORT_TAKE_DOWN' AND target_id = $1`, [report.id]);
    expect(closed).toEqual([{ after: { closed: [report.id] } }]);
    await http.put(`/api/v1/me/landing-pages/${page.id}`).set(as(owner.accessToken)).send(await pageBody(owner.user.id)).expect(409);

    await http.delete(`/api/v1/me/landing-pages/${page.id}`).set(as(owner.accessToken)).expect(204);
    expect((await resolve(page.path).expect(200)).body.data.kind).toBe('gone');
  });
});
