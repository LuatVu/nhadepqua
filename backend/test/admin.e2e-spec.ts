import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { changeRole } from '../src/modules/admin/role-changes.js';
import { createTestApp, devSignIn } from './app.js';

// Admin screens (phase 6, docs/product/ADMIN_USE_CASES.md): permissions by role (A7),
// locking accounts (A1), wallet adjustments through the ledger (A2), roles and the last
// administrator, fee and package changes (D1, D6, D8), catalogs and URL checks (A13),
// hero slides, SEO texts and redirects (A9). Shared rows changed here are put back.
describe('Admin (e2e)', () => {
  let app: INestApplication<App>;
  let http: ReturnType<typeof request>;
  let db: DataSource;
  let admin: string;
  let adminId: string;
  let moderator: string;
  const cleanup: (() => Promise<unknown>)[] = [];

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const key = () => ({ 'Idempotency-Key': randomUUID() });

  async function userWith(name: string, ...roles: string[]) {
    const session = await devSignIn(app, name);
    for (const role of roles) {
      await db.query('INSERT INTO user_roles (user_id, role) VALUES ($1, $2)', [session.user.id, role]);
    }
    return session;
  }

  beforeAll(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
    db = app.get(DataSource);
    const a = await userWith('admin6', 'ADMIN');
    admin = a.accessToken;
    adminId = a.user.id;
    moderator = (await userWith('mod6', 'MODERATOR')).accessToken;
  });

  afterAll(async () => {
    for (const step of cleanup.reverse()) await step();
    await app.close();
  });

  it('opens each screen to the right roles', async () => {
    const member = (await devSignIn(app, 'member6')).accessToken;
    await http.get('/api/v1/admin/users').set(as(member)).expect(403);
    await http.get('/api/v1/admin/dashboard').query({ from: '2026-12-01', to: '2026-12-07' }).set(as(member)).expect(403);

    await http.get('/api/v1/admin/users').set(as(moderator)).expect(200);
    await http.get('/api/v1/admin/designs').set(as(moderator)).expect(200);
    await http.get('/api/v1/admin/catalogs/design-styles').set(as(moderator)).expect(200);
    await http.get('/api/v1/admin/fees').set(as(moderator)).expect(403);
    await http.get('/api/v1/admin/staff').set(as(moderator)).expect(403);
    await http.get('/api/v1/admin/audit-logs').set(as(moderator)).expect(403);
    const target = await devSignIn(app, 'mod-target');
    await http
      .post(`/api/v1/admin/users/${target.user.id}/wallet-adjustments`)
      .set(as(moderator))
      .set(key())
      .send({ balanceType: 'MAIN', direction: 'CREDIT', amount: 10_000, reason: 'Thử quyền' })
      .expect(403);

    // Moderators see the dashboard without money.
    const modBoard = await http.get('/api/v1/admin/dashboard').query({ from: '2026-12-01', to: '2026-12-07' }).set(as(moderator)).expect(200);
    expect(modBoard.body.data.money).toBeNull();
    expect(modBoard.body.data.days).toHaveLength(7);
    expect(modBoard.body.data.days[0].topups).toBeNull();
    const adminBoard = await http.get('/api/v1/admin/dashboard').query({ from: '2026-12-01', to: '2026-12-07' }).set(as(admin)).expect(200);
    expect(adminBoard.body.data.money).toMatchObject({ topups: { value: expect.any(Number) } });
    expect(adminBoard.body.data).toMatchObject({ previousFrom: '2026-11-24', previousTo: '2026-11-30' });
    await http.get('/api/v1/admin/dashboard').query({ from: '2025-01-01', to: '2026-12-07' }).set(as(admin)).expect(422);
  });

  it('locks an account: sessions end, content leaves public pages, unlock brings it back', async () => {
    const owner = await devSignIn(app, 'lockme');
    const [ward]: { code: string }[] = await db.query(`SELECT code FROM wards WHERE province_code = '01' ORDER BY code LIMIT 1`);
    const created = await http
      .post('/api/v1/me/posts')
      .set(as(owner.accessToken))
      .send({
        transactionType: 'SELL',
        propertyType: 'NHA_RIENG',
        provinceCode: '01',
        wardCode: ward.code,
        title: 'Bán nhà riêng ngõ rộng gần chợ, sổ đỏ chính chủ',
        description: 'Nhà riêng 4 tầng, ngõ ô tô, gần chợ và trường học, sổ đỏ chính chủ, sang tên ngay.',
        price: 5_500_000_000,
        areaM2: 45,
        contactName: 'Chị Hà',
        contactPhone: '0912345678',
        imageUploadIds: [],
      })
      .expect(201);
    const published = await http.post(`/api/v1/me/posts/${created.body.data.id}/publish`).set(as(owner.accessToken)).expect(200);
    const publicId = published.body.data.publicId;
    await http.get(`/api/v1/posts/${publicId}`).expect(200);

    const noReason = await http.post(`/api/v1/admin/users/${owner.user.id}/lock`).set(as(moderator)).send({}).expect(400);
    expect(noReason.body.error.code).toBe('VALIDATION_ERROR');
    const locked = await http
      .post(`/api/v1/admin/users/${owner.user.id}/lock`)
      .set(as(moderator))
      .send({ reason: 'Đăng tin lừa đảo' })
      .expect(200);
    expect(locked.body.data.status).toBe('LOCKED');
    await http.get('/api/v1/me').set(as(owner.accessToken)).expect(401);
    await http.post('/api/v1/auth/refresh').send({ refreshToken: owner.refreshToken }).expect(401);
    await http.get(`/api/v1/posts/${publicId}`).expect(404);

    // Staff accounts and oneself cannot be locked.
    const staff = await userWith('staff-lock', 'MODERATOR');
    const staffLock = await http.post(`/api/v1/admin/users/${staff.user.id}/lock`).set(as(admin)).send({ reason: 'Thử khoá' }).expect(409);
    expect(staffLock.body.error.code).toBe('STAFF_ACCOUNT');
    await http.post(`/api/v1/admin/users/${adminId}/lock`).set(as(admin)).send({ reason: 'Thử khoá' }).expect(409);

    await http.post(`/api/v1/admin/users/${owner.user.id}/unlock`).set(as(admin)).send({ reason: 'Đã xác minh' }).expect(200);
    await http.get(`/api/v1/posts/${publicId}`).expect(200);

    const log = await http.get('/api/v1/admin/audit-logs').query({ targetType: 'USER', targetId: owner.user.id }).set(as(admin)).expect(200);
    expect(log.body.data.map((row: { action: string }) => row.action)).toEqual(['USER_UNLOCK', 'USER_LOCK']);
  });

  it('adjusts balances through the ledger, once per key, never below zero', async () => {
    const user = await devSignIn(app, 'wallet6');
    const url = `/api/v1/admin/users/${user.user.id}/wallet-adjustments`;
    const once = key();
    const body = { balanceType: 'MAIN', direction: 'CREDIT', amount: 50_000, reason: 'Bù lỗi nạp tiền' };
    const first = await http.post(url).set(as(admin)).set(once).send(body).expect(200);
    expect(first.body.data.mainBalance).toBe(50_000);
    const again = await http.post(url).set(as(admin)).set(once).send(body).expect(200);
    expect(again.body.data.mainBalance).toBe(50_000);

    const tooMuch = await http
      .post(url)
      .set(as(admin))
      .set(key())
      .send({ balanceType: 'MAIN', direction: 'DEBIT', amount: 60_000, reason: 'Thu hồi' })
      .expect(422);
    expect(tooMuch.body.error.code).toBe('ADJUSTMENT_EXCEEDS_BALANCE');
    await http.post(url).set(as(admin)).send(body).expect(400); // no Idempotency-Key
    await http.post(url).set(as(admin)).set(key()).send({ ...body, amount: 1.5 }).expect(400);
    // Promotional credit needs a future expiry date.
    await http.post(url).set(as(admin)).set(key()).send({ ...body, balanceType: 'PROMO' }).expect(400);
    const promo = await http
      .post(url)
      .set(as(admin))
      .set(key())
      .send({ ...body, balanceType: 'PROMO', amount: 20_000, promoExpiresAt: '2099-01-01T00:00:00Z' })
      .expect(200);
    expect(promo.body.data).toMatchObject({ mainBalance: 50_000, promoBalance: 20_000 });

    // The owner sees the adjustment with its reason.
    const history = await http.get('/api/v1/me/wallet/entries').set(as(user.accessToken)).expect(200);
    expect(history.body.data[0]).toMatchObject({ reason: { code: 'ADMIN_ADJUST' } });
    expect(history.body.data.some((e: { note: string }) => e.note === 'Bù lỗi nạp tiền')).toBe(true);
  });

  it('grants and revokes roles, keeping at least one administrator', async () => {
    const person = await devSignIn(app, 'role6');
    await http
      .post(`/api/v1/admin/users/${person.user.id}/roles`)
      .set(as(admin))
      .send({ role: 'MODERATOR', reason: 'Nhân viên kiểm duyệt mới' })
      .expect(200);
    await http.get('/api/v1/admin/designs').set(as(person.accessToken)).expect(200);
    const staff = await http.get('/api/v1/admin/staff').set(as(admin)).expect(200);
    expect(staff.body.data).toContainEqual(expect.objectContaining({ userId: person.user.id, role: 'MODERATOR' }));
    await http
      .post(`/api/v1/admin/users/${person.user.id}/roles/MODERATOR/revoke`)
      .set(as(admin))
      .send({ reason: 'Nghỉ việc' })
      .expect(200);
    await http.get('/api/v1/admin/designs').set(as(person.accessToken)).expect(403);
    // Revoking a role the user no longer has changes nothing and writes no audit row.
    const revokes = async () =>
      (await db.query(`SELECT count(*)::int AS n FROM admin_audit_logs WHERE action = 'ROLE_REVOKE' AND target_id = $1`, [person.user.id]))[0].n;
    expect(await revokes()).toBe(1);
    await http
      .post(`/api/v1/admin/users/${person.user.id}/roles/MODERATOR/revoke`)
      .set(as(admin))
      .send({ reason: 'Gỡ lại' })
      .expect(200);
    expect(await revokes()).toBe(1);
    await expect(
      db.transaction((em) => changeRole(em, { actorId: adminId, userId: person.user.id, role: 'MODERATOR', revoke: true, reason: 'Gỡ lại' })),
    ).resolves.toBe(false);

    const self = await http.post(`/api/v1/admin/users/${adminId}/roles/ADMIN/revoke`).set(as(admin)).send({ reason: 'Thử' }).expect(409);
    expect(self.body.error.code).toBe('CANNOT_REVOKE_SELF');
    // With every other administrator gone (rolled back), the last one keeps ADMIN.
    const other = await userWith('admin6b', 'ADMIN');
    await expect(
      db.transaction(async (em) => {
        await em.query(`DELETE FROM user_roles WHERE role = 'ADMIN' AND user_id <> $1`, [adminId]);
        await changeRole(em, { actorId: other.user.id, userId: adminId, role: 'ADMIN', revoke: true, reason: 'Thử' });
      }),
    ).rejects.toMatchObject({ code: 'LAST_ADMIN' });
  });

  it('replaces a fee from now on and keeps its history', async () => {
    const fees = await http.get('/api/v1/admin/fees').set(as(admin)).expect(200);
    const bump = fees.body.data.find((f: { action: { code: string }; vipLevel: { code: string } | null }) => f.action.code === 'POST_BUMP' && f.vipLevel?.code === 'GOLD');
    const original = bump.amount as number;
    const change = (amount: number, reason: string) =>
      http.post('/api/v1/admin/fees').set(as(admin)).send({ action: 'POST_BUMP', vipLevel: 'GOLD', amount, reason });
    cleanup.push(() => change(original, 'Trả lại giá sau test'));

    await change(original + 5_000, 'Tăng giá đẩy tin').expect(200);
    const publicFees = await http.get('/api/v1/fees/posts').expect(200);
    expect(publicFees.body.data).toContainEqual(
      expect.objectContaining({ action: expect.objectContaining({ code: 'POST_BUMP' }), vipLevel: expect.objectContaining({ code: 'GOLD' }), amount: original + 5_000 }),
    );
    const history = await http.get('/api/v1/admin/fees/history').query({ action: 'POST_BUMP', vipLevel: 'GOLD' }).set(as(admin)).expect(200);
    expect(history.body.data[0]).toMatchObject({ amount: original + 5_000, activeTo: null });
    expect(history.body.data[1]).toMatchObject({ amount: original, activeTo: expect.any(String) });

    await change(12_345, 'Không tròn nghìn').expect(400);
    await http.post('/api/v1/admin/fees').set(as(admin)).send({ action: 'POST_BUMP', amount: 10_000, reason: 'Thiếu cấp tin' }).expect(400);
  });

  it('creates and edits a package; prices come from the server', async () => {
    const code = `E2E_${Date.now().toString(36).toUpperCase()}`;
    cleanup.push(async () => {
      await db.query('DELETE FROM package_quotas WHERE package_id IN (SELECT id FROM packages WHERE code = $1)', [code]);
      await db.query('DELETE FROM package_prices WHERE package_id IN (SELECT id FROM packages WHERE code = $1)', [code]);
      await db.query('DELETE FROM packages WHERE code = $1', [code]);
    });
    const body = {
      code,
      name: 'Gói thử e2e',
      monthlyPrice: 1_000_000,
      isActive: false,
      sortOrder: 99,
      quotas: [{ vipLevel: 'GOLD', quantity: 2 }, { vipLevel: 'NORMAL', quantity: 10 }],
      prices: [
        { months: 1, isSubscription: false, pricePercent: 100, isActive: true },
        { months: 3, isSubscription: false, pricePercent: 95, isActive: true },
        { months: 1, isSubscription: true, pricePercent: 100, isActive: true },
      ],
      reason: 'Thử tạo gói',
    };
    const created = await http.post('/api/v1/admin/packages').set(as(admin)).send(body).expect(201);
    const three = created.body.data.prices.find((p: { months: number }) => p.months === 3);
    expect(three.amount).toBe(2_850_000);

    const { code: _code, ...editable } = body;
    const edited = await http
      .put(`/api/v1/admin/packages/${created.body.data.id}`)
      .set(as(admin))
      .send({ ...editable, prices: [{ months: 3, isSubscription: false, pricePercent: 90, isActive: true }], reason: 'Giảm giá 3 tháng' })
      .expect(200);
    expect(edited.body.data.prices.find((p: { months: number }) => p.months === 3)).toMatchObject({ amount: 2_700_000, isActive: true });
    // Terms left out are turned off, not deleted.
    expect(edited.body.data.prices.filter((p: { isActive: boolean }) => !p.isActive)).toHaveLength(2);

    await http.post('/api/v1/admin/packages').set(as(admin)).send(body).expect(409);
    await http
      .post('/api/v1/admin/packages')
      .set(as(admin))
      .send({ ...body, code: `${code}_B`, prices: [{ months: 3, isSubscription: true, pricePercent: 90, isActive: true }] })
      .expect(400);
    const preview = await http
      .post('/api/v1/admin/packages/price-preview')
      .set(as(admin))
      .send({ monthlyPrice: 800_000, prices: [{ months: 6, pricePercent: 87.5 }] })
      .expect(200);
    expect(preview.body.data[0].amount).toBe(4_200_000);
  });

  it('adds catalog entries whose URLs are free, and keeps used entries', async () => {
    const label = `Phong cách thử ${Date.now().toString(36)}`;
    const created = await http.post('/api/v1/admin/catalogs/design-styles').set(as(moderator)).send({ label }).expect(201);
    const item = created.body.data.find((i: { label: string }) => i.label === label);
    cleanup.push(() => db.query('DELETE FROM design_styles WHERE code = $1', [item.code]));
    expect(item.path).toBe(`/mau-nha-${item.slug}`);
    const resolved = await http.get('/api/v1/seo/resolve').query({ path: item.path }).expect(200);
    expect(resolved.body.data.kind).toBe('design-listing');

    // A slug already used by another entry, or giving an existing listing URL, is refused.
    const dup = await http.post('/api/v1/admin/catalogs/design-styles').set(as(admin)).send({ label: 'Khác', slug: item.slug }).expect(409);
    expect(dup.body.error.code).toBe('CATALOG_SLUG_TAKEN');
    const clash = await http.post('/api/v1/admin/catalogs/property-types').set(as(admin)).send({ label: 'Nhà đất', slug: 'nha-dat' }).expect(409);
    expect(clash.body.error.code).toBe('CATALOG_SLUG_CONFLICT');

    // Turned off: gone from the public options, its page still resolves.
    await http.patch(`/api/v1/admin/catalogs/design-styles/${item.code}`).set(as(admin)).send({ isActive: false }).expect(200);
    const options = await http.get('/api/v1/catalog/design-options').expect(200);
    expect(JSON.stringify(options.body)).not.toContain(item.code);
    await http.get('/api/v1/seo/resolve').query({ path: item.path }).expect(200);

    // Used entries cannot be deleted; unused ones can.
    const used = await http.delete('/api/v1/admin/catalogs/house-types/NHA_ONG').set(as(admin));
    expect([409, 404]).toContain(used.status);
    await http.delete(`/api/v1/admin/catalogs/design-styles/${item.code}`).set(as(admin)).expect(200);
    await http.get('/api/v1/admin/catalogs/unknown').set(as(admin)).expect(404);
  });

  it('manages hero slides', async () => {
    const created = await http
      .post('/api/v1/admin/hero-slides')
      .set(as(admin))
      .send({ imageUrl: 'https://images.e2e.test/hero.jpg', alt: 'Phòng khách sáng', isActive: false, rightsConfirmed: true })
      .expect(201);
    const id = created.body.data.id;
    cleanup.push(() => db.query('DELETE FROM hero_slides WHERE id = $1', [id]));
    await http
      .post('/api/v1/admin/hero-slides')
      .set(as(admin))
      .send({ imageUrl: 'https://images.e2e.test/hero.jpg', alt: 'Thiếu xác nhận', isActive: false, rightsConfirmed: false })
      .expect(400);
    await http
      .post('/api/v1/admin/hero-slides')
      .set(as(admin))
      .send({ imageUrl: 'http://images.e2e.test/hero.jpg', alt: 'Không https', isActive: false, rightsConfirmed: true })
      .expect(400);

    const list = await http.get('/api/v1/admin/hero-slides').set(as(admin)).expect(200);
    const ids: string[] = list.body.data.map((s: { id: string }) => s.id);
    expect(ids.at(-1)).toBe(id);
    const reordered = await http.put('/api/v1/admin/hero-slides/order').set(as(admin)).send({ ids: [id, ...ids.slice(0, -1)] }).expect(200);
    expect(reordered.body.data[0]).toMatchObject({ id, isShown: false });
    cleanup.push(() => http.put('/api/v1/admin/hero-slides/order').set(as(admin)).send({ ids }));
    await http.put('/api/v1/admin/hero-slides/order').set(as(admin)).send({ ids: [id] }).expect(409);
    await http.delete(`/api/v1/admin/hero-slides/${id}`).set(as(admin)).expect(204);
    const [deleted] = await db.query(`SELECT before_data FROM admin_audit_logs WHERE action = 'HERO_DELETE' AND target_id = $1`, [id]);
    expect(deleted.before_data).toEqual({ image: 'https://images.e2e.test/hero.jpg', alt: 'Phòng khách sáng', credit: null });
    await http.delete(`/api/v1/admin/hero-slides/${id}`).set(as(admin)).expect(404);
    const audits = await db.query(`SELECT count(*)::int AS n FROM admin_audit_logs WHERE action = 'HERO_DELETE' AND target_id = $1`, [id]);
    expect(audits[0].n).toBe(1);
  });

  it('saves SEO texts of listing pages and redirects', async () => {
    const path = '/mua-ban-nha-rieng-ha-noi';
    cleanup.push(() => db.query('DELETE FROM seo_page_contents WHERE path = $1', [path]));
    await http
      .put('/api/v1/admin/seo/page')
      .set(as(admin))
      .send({ path, metaTitle: 'Bán nhà riêng Hà Nội giá tốt', intro: '## Thị trường\n\nNhà riêng **Hà Nội**.' })
      .expect(200);
    const resolved = await http.get('/api/v1/seo/resolve').query({ path }).expect(200);
    expect(resolved.body.data.listing).toMatchObject({ title: 'Bán nhà riêng Hà Nội giá tốt', intro: expect.stringContaining('Thị trường') });
    expect(resolved.body.data.listing.description).toBeTruthy();

    await http.put('/api/v1/admin/seo/page').set(as(admin)).send({ path: '/khong-co-trang-nay', metaTitle: 'x' }).expect(400);
    const html = await http.put('/api/v1/admin/seo/page').set(as(admin)).send({ path, intro: '<script>alert(1)</script>' }).expect(400);
    expect(html.body.error.code).toBe('VALIDATION_ERROR');
    await http.delete('/api/v1/admin/seo/page').query({ path }).set(as(admin)).expect(204);
    const plain = await http.get('/api/v1/seo/resolve').query({ path }).expect(200);
    expect(plain.body.data.listing.intro).toBeNull();

    const from = `/e2e-cu-${Date.now().toString(36)}`;
    cleanup.push(() => db.query('DELETE FROM seo_redirects WHERE from_path LIKE $1', [`${from}%`]));
    await http.put('/api/v1/admin/seo/redirects').set(as(admin)).send({ fromPath: from, toPath: path, statusCode: 301 }).expect(200);
    const redirected = await http.get('/api/v1/seo/resolve').query({ path: from }).expect(200);
    expect(redirected.body.data).toMatchObject({ kind: 'redirect', location: path, statusCode: 301 });
    const live = await http.put('/api/v1/admin/seo/redirects').set(as(admin)).send({ fromPath: path, toPath: '/', statusCode: 301 }).expect(409);
    expect(live.body.error.code).toBe('PATH_IS_LIVE');
    await http.put('/api/v1/admin/seo/redirects').set(as(admin)).send({ fromPath: `${from}-b`, toPath: from, statusCode: 301 }).expect(200);
    const loop = await http.put('/api/v1/admin/seo/redirects').set(as(admin)).send({ fromPath: from, toPath: `${from}-b`, statusCode: 301 }).expect(409);
    expect(loop.body.error.code).toBe('REDIRECT_LOOP');
    await http.delete('/api/v1/admin/seo/redirects').query({ fromPath: from }).set(as(admin)).expect(204);
    const [deleted] = await db.query(`SELECT before_data FROM admin_audit_logs WHERE action = 'SEO_REDIRECT_DELETE' AND target_id = $1`, [from]);
    expect(deleted.before_data).toEqual({ toPath: path, statusCode: 301 });
    const missing = await http.delete('/api/v1/admin/seo/redirects').query({ fromPath: from }).set(as(admin)).expect(404);
    expect(missing.body.error.code).toBe('REDIRECT_NOT_FOUND');
    const audits = await db.query(`SELECT count(*)::int AS n FROM admin_audit_logs WHERE action = 'SEO_REDIRECT_DELETE' AND target_id = $1`, [from]);
    expect(audits[0].n).toBe(1);
  });
});
