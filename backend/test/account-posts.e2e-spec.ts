import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { createTestApp, devSignIn } from './app.js';

// Sign-in, profile, own posts with the free monthly quota (BR-01 step 1), favourites,
// account deletion. Uses the development sign-in; no images (R2 not needed).
describe('Account and own posts (e2e)', () => {
  let app: INestApplication<App>;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app.close();
  });

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const postBody = (n = 1) => ({
    transactionType: 'SELL',
    propertyType: 'CHCC',
    title: `Bán căn hộ 2 phòng ngủ Ba Đình số ${n}`,
    description: 'Căn hộ thoáng, gần hồ, nội thất đầy đủ, sổ hồng chính chủ, vào ở ngay.',
    price: 4_500_000_000,
    areaM2: 72.5,
    bedrooms: 2,
    provinceCode: '01',
    wardCode: '00004',
    contactName: 'Anh Nam',
    contactPhone: '+84 912 345 678',
    imageUploadIds: [],
  });

  async function wardOf(provinceCode: string): Promise<string> {
    const wards = await http.get(`/api/v1/catalog/provinces/${provinceCode}/wards`).expect(200);
    return wards.body.data[0].code;
  }

  it('protects /me and signs in, refreshes once, refuses a reused refresh token', async () => {
    await http.get('/api/v1/me').expect(401);
    const session = await devSignIn(app, 'auth');
    const me = await http.get('/api/v1/me').set(as(session.accessToken)).expect(200);
    expect(me.body.data).toMatchObject({ id: session.user.id, displayName: 'E2E auth', email: null });

    const refreshed = await http.post('/api/v1/auth/refresh').send({ refreshToken: session.refreshToken }).expect(200);
    expect(refreshed.body.data.refreshToken).not.toBe(session.refreshToken);
    // Reuse of a spent token: refused, and the whole family is revoked.
    const reused = await http.post('/api/v1/auth/refresh').send({ refreshToken: session.refreshToken }).expect(401);
    expect(reused.body.error.code).toBe('SESSION_EXPIRED');
    await http.post('/api/v1/auth/refresh').send({ refreshToken: refreshed.body.data.refreshToken }).expect(401);
  });

  it('logout ends the session of that device', async () => {
    const session = await devSignIn(app, 'logout');
    await http.post('/api/v1/auth/logout').send({ refreshToken: session.refreshToken }).expect(204);
    await http.post('/api/v1/auth/refresh').send({ refreshToken: session.refreshToken }).expect(401);
  });

  it('updates the profile and validates the phone', async () => {
    const { accessToken } = await devSignIn(app, 'profile');
    const updated = await http
      .patch('/api/v1/me')
      .set(as(accessToken))
      .send({ displayName: '  Chị Lan  ', phone: '0912.345.678' })
      .expect(200);
    expect(updated.body.data).toMatchObject({ displayName: 'Chị Lan', phone: '0912345678' });
    const bad = await http.patch('/api/v1/me').set(as(accessToken)).send({ phone: '12345' }).expect(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    const ids = await http.get('/api/v1/me/identities').set(as(accessToken)).expect(200);
    expect(ids.body.data).toEqual([expect.objectContaining({ provider: 'DEV' })]);
    // The only sign-in method cannot be removed; unknown provider names are refused.
    await http.delete('/api/v1/me/identities/GOOGLE').set(as(accessToken)).expect(404);
    await http.delete('/api/v1/me/identities/DEV').set(as(accessToken)).expect(400);
  });

  it('refuses a ward of another province', async () => {
    const { accessToken } = await devSignIn(app, 'ward');
    const otherWard = await wardOf('79');
    const response = await http
      .post('/api/v1/me/posts')
      .set(as(accessToken))
      .send({ ...postBody(), wardCode: otherWard })
      .expect(400);
    expect(response.body.error.details.fields).toEqual([
      expect.objectContaining({ field: 'wardCode' }),
    ]);
  });

  it('publishes five posts a month for free, then keeps the sixth as a draft', async () => {
    const { accessToken } = await devSignIn(app, 'quota');
    const quota0 = await http.get('/api/v1/me/quota').set(as(accessToken)).expect(200);
    expect(quota0.body.data).toEqual([
      expect.objectContaining({ packageCode: 'FREE_MONTHLY', remaining: 5, total: 5, vipLevel: expect.objectContaining({ code: 'NORMAL' }) }),
    ]);

    const ids: string[] = [];
    for (let n = 1; n <= 6; n++) {
      const created = await http.post('/api/v1/me/posts').set(as(accessToken)).send(postBody(n)).expect(201);
      expect(created.body.data).toMatchObject({ status: { code: 'DRAFT' }, contactPhone: '0912345678' });
      ids.push(created.body.data.id);
    }
    // Two publishes of the same post at once spend one post only.
    const [a, b] = await Promise.all([
      http.post(`/api/v1/me/posts/${ids[0]}/publish`).set(as(accessToken)),
      http.post(`/api/v1/me/posts/${ids[0]}/publish`).set(as(accessToken)),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.data.status.code).toBe('PUBLISHED');
    for (const id of ids.slice(1, 5)) {
      await http.post(`/api/v1/me/posts/${id}/publish`).set(as(accessToken)).expect(200);
    }
    const sixth = await http.post(`/api/v1/me/posts/${ids[5]}/publish`).set(as(accessToken)).expect(402);
    expect(sixth.body.error.code).toBe('INSUFFICIENT_BALANCE');

    const quota = await http.get('/api/v1/me/quota').set(as(accessToken)).expect(200);
    expect(quota.body.data[0].remaining).toBe(0);
    const drafts = await http.get('/api/v1/me/posts?status=DRAFT').set(as(accessToken)).expect(200);
    expect(drafts.body.data.map((p: { id: string }) => p.id)).toEqual([ids[5]]);
    expect(drafts.body.counts).toEqual({ DRAFT: 1, PUBLISHED: 5, HIDDEN: 0, EXPIRED: 0 });

    // Published posts are public, with a 30-day expiry.
    const published = await http.get(`/api/v1/me/posts/${ids[0]}`).set(as(accessToken)).expect(200);
    const days = (Date.parse(published.body.data.expiresAt) - Date.parse(published.body.data.publishedAt)) / 86_400_000;
    expect(days).toBe(30);
    await http.get(`/api/v1/posts/${published.body.data.publicId}`).expect(200);
  });

  it('hides, shows, edits and deletes only own posts', async () => {
    const owner = await devSignIn(app, 'owner');
    const other = await devSignIn(app, 'other');
    const created = await http.post('/api/v1/me/posts').set(as(owner.accessToken)).send(postBody()).expect(201);
    const { id, publicId } = created.body.data;
    await http.post(`/api/v1/me/posts/${id}/publish`).set(as(owner.accessToken)).expect(200);

    // Someone else's post does not exist for them.
    await http.get(`/api/v1/me/posts/${id}`).set(as(other.accessToken)).expect(404);
    await http.put(`/api/v1/me/posts/${id}`).set(as(other.accessToken)).send(postBody()).expect(404);
    await http.delete(`/api/v1/me/posts/${id}`).set(as(other.accessToken)).expect(404);

    await http.post(`/api/v1/me/posts/${id}/hide`).set(as(owner.accessToken)).expect(200);
    await http.get(`/api/v1/posts/${publicId}`).expect(404);
    await http.post(`/api/v1/me/posts/${id}/show`).set(as(owner.accessToken)).expect(200);
    await http.get(`/api/v1/posts/${publicId}`).expect(200);

    const edited = await http
      .put(`/api/v1/me/posts/${id}`)
      .set(as(owner.accessToken))
      .send({ ...postBody(), title: 'Bán gấp căn hộ 2 phòng ngủ view hồ Ba Đình' })
      .expect(200);
    expect(edited.body.data).toMatchObject({ status: { code: 'PUBLISHED' }, path: `/ban-gap-can-ho-2-phong-ngu-view-ho-ba-dinh-pr${publicId}` });

    // Hidden: may come back, so 404; deleted: gone for good, 410 (seo.md).
    await http.post(`/api/v1/me/posts/${id}/hide`).set(as(owner.accessToken)).expect(200);
    const path = edited.body.data.path;
    expect((await http.get('/api/v1/seo/resolve').query({ path })).body.data.kind).toBe('not_found');
    await http.delete(`/api/v1/me/posts/${id}`).set(as(owner.accessToken)).expect(204);
    await http.get(`/api/v1/posts/${publicId}`).expect(404);
    expect((await http.get('/api/v1/seo/resolve').query({ path })).body.data.kind).toBe('gone');
    await http.get(`/api/v1/me/posts/${id}`).set(as(owner.accessToken)).expect(404);
  });

  it('saves and unsaves visible posts', async () => {
    const { accessToken } = await devSignIn(app, 'fav');
    const featured = await http.get('/api/v1/posts?pageSize=1').expect(200);
    const publicId = featured.body.data[0].publicId;
    await http.put(`/api/v1/me/favorites/${publicId}`).set(as(accessToken)).expect(204);
    await http.put(`/api/v1/me/favorites/${publicId}`).set(as(accessToken)).expect(204);
    expect((await http.get('/api/v1/me/favorites/ids').set(as(accessToken)).expect(200)).body.data).toEqual([publicId]);
    const list = await http.get('/api/v1/me/favorites').set(as(accessToken)).expect(200);
    expect(list.body.meta.total).toBe(1);
    await http.delete(`/api/v1/me/favorites/${publicId}`).set(as(accessToken)).expect(204);
    expect((await http.get('/api/v1/me/favorites/ids').set(as(accessToken)).expect(200)).body.data).toEqual([]);
    await http.put('/api/v1/me/favorites/999999999').set(as(accessToken)).expect(404);
  });

  it('deletes the account: anonymised, posts removed, every session ended', async () => {
    const session = await devSignIn(app, 'delete');
    const created = await http.post('/api/v1/me/posts').set(as(session.accessToken)).send(postBody()).expect(201);
    await http.post(`/api/v1/me/posts/${created.body.data.id}/publish`).set(as(session.accessToken)).expect(200);

    await http.delete('/api/v1/me').set(as(session.accessToken)).expect(204);
    await http.get('/api/v1/me').set(as(session.accessToken)).expect(401);
    await http.post('/api/v1/auth/refresh').send({ refreshToken: session.refreshToken }).expect(401);
    await http.get(`/api/v1/posts/${created.body.data.publicId}`).expect(404);

    const db = app.get(DataSource);
    const [user] = await db.query('SELECT display_name, email, status FROM users WHERE id = $1', [session.user.id]);
    expect(user).toEqual({ display_name: 'Người dùng đã xoá', email: null, status: 'DELETED' });
    const identities = await db.query('SELECT 1 FROM auth_identities WHERE user_id = $1', [session.user.id]);
    expect(identities).toEqual([]);
  });

  it('reports social providers that are not configured', async () => {
    const response = await http
      .post('/api/v1/auth/social')
      .send({ provider: 'GOOGLE', token: 'x'.repeat(40) });
    expect([401, 503]).toContain(response.status);
  });
});
