import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { v7 as uuidv7 } from 'uuid';
import { vi } from 'vitest';
import { createTestApp, devSignIn } from './app.js';

vi.hoisted(() => {
  // Before the imports: ConfigModule.forRoot reads the environment when AppModule loads.
  // Signing a download link is computed locally, so placeholder credentials are enough.
  const env = process.env;
  env.S3_ENDPOINT ||= 'https://storage.e2e.test';
  env.S3_REGION ||= 'auto';
  env.S3_ACCESS_KEY_ID ||= 'e2e-access-key';
  env.S3_SECRET_ACCESS_KEY ||= 'e2e-secret-key';
  env.S3_PRIVATE_BUCKET ||= 'e2e-private';
});

// Designs and furniture (phase 4): roles, ownership, review before publishing (Q23),
// furniture points and buy-link clicks (BR-A1), free drawing downloads for signed-in
// users (Q25), reports and take-downs, URL resolution. Storage is not called: media rows
// are written as the worker would leave them.
describe('Designs and furniture (e2e)', () => {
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

  async function userWith(name: string, ...roles: string[]) {
    const session = await devSignIn(app, name);
    for (const role of roles) {
      await db.query('INSERT INTO user_roles (user_id, role) VALUES ($1, $2)', [session.user.id, role]);
    }
    if (roles.includes('DESIGNER')) {
      await db.query(
        `INSERT INTO professional_profiles (user_id, kind, slug, display_name) VALUES ($1, 'DESIGNER', $2, $3)`,
        [session.user.id, `kts-${name}`, `KTS ${name}`],
      );
    }
    return session;
  }

  const designBody = {
    title: 'Nhà ống 3 tầng hiện đại mặt tiền kính',
    summary: 'Nhà ống 5x20 có giếng trời',
    description: 'Mặt tiền kính lấy sáng, giếng trời giữa nhà, tầng 1 để xe và phòng khách liền bếp, tầng 2 và 3 có bốn phòng ngủ.',
    houseType: 'NHA_ONG',
    style: 'HIEN_DAI',
    floors: 3,
    lotWidthM: 5,
    lotLengthM: 20,
    floorAreaM2: 255,
    bedrooms: 4,
    bathrooms: 4,
    estCostMin: 2_100_000_000,
    estCostMax: 2_400_000_000,
  };

  /** A render and a drawing as the worker leaves them (READY), keys under e2e/. */
  async function readyMedia(designId: string) {
    const render = uuidv7();
    const drawing = uuidv7();
    await db.query(
      `INSERT INTO design_media (id, design_id, kind, title, storage_key, display_key, mime_type, size_bytes, width, height, position, processing_status)
       VALUES ($1, $2, 'RENDER', 'Phòng khách', 'e2e/r.png', 'e2e/r-display.webp', 'image/png', 1000, 1600, 1000, 0, 'READY')`,
      [render, designId],
    );
    await db.query(
      `INSERT INTO design_media (id, design_id, kind, title, storage_key, preview_keys, download_key, page_count, mime_type, size_bytes, position, processing_status)
       VALUES ($1, $2, 'DRAWING', 'Mặt bằng', 'e2e/d.pdf', '{e2e/p1.webp,e2e/p2.webp}', 'e2e/d-download.pdf', 6, 'application/pdf', 5000, 0, 'READY')`,
      [drawing, designId],
    );
    return { render, drawing };
  }

  async function product(admin: string, name = 'Sofa văng 3 chỗ vải nỉ xám') {
    const response = await http
      .post('/api/v1/admin/furniture-products')
      .set(as(admin))
      .send({
        name,
        category: 'SOFA',
        brand: 'Hòa Phát',
        refPrice: 7_490_000,
        links: [
          { merchant: 'SHOPEE', affiliateUrl: 'https://s.shopee.vn/e2e-sofa', isPrimary: true },
          { merchant: 'LAZADA', affiliateUrl: 'https://c.lazada.vn/e2e-sofa', isPrimary: false },
        ],
      })
      .expect(201);
    return response.body.data as { id: string; links: { id: string; merchant: string }[] };
  }

  it('keeps designer and admin endpoints to their roles', async () => {
    const plain = await devSignIn(app, 'plain');
    const designer = await userWith('roles', 'DESIGNER');
    await http.post('/api/v1/me/designs').set(as(plain.accessToken)).send(designBody).expect(403);
    await http.get('/api/v1/admin/designs').set(as(designer.accessToken)).expect(403);
    await http.get('/api/v1/furniture-products').set(as(plain.accessToken)).expect(403);
    await http.post('/api/v1/uploads').set(as(plain.accessToken)).send({ purpose: 'DESIGN_DRAWING', mimeType: 'application/pdf', sizeBytes: 1000 }).expect(403);
    const me = await http.get('/api/v1/me').set(as(designer.accessToken)).expect(200);
    expect(me.body.data.roles).toEqual(['DESIGNER']);
  });

  it('refuses a PDF for an upload purpose that only takes images', async () => {
    const designer = await userWith('pdf', 'DESIGNER');
    const response = await http
      .post('/api/v1/uploads')
      .set(as(designer.accessToken))
      .send({ purpose: 'DESIGN_RENDER', mimeType: 'application/pdf', sizeBytes: 1000 })
      .expect(422);
    expect(response.body.error.code).toBe('IMAGE_TYPE_NOT_ALLOWED');
  });

  it('hides a design from other designers (404)', async () => {
    const owner = await userWith('owner', 'DESIGNER');
    const other = await userWith('other', 'DESIGNER');
    const created = await http.post('/api/v1/me/designs').set(as(owner.accessToken)).send(designBody).expect(201);
    const id = created.body.data.id;
    expect(created.body.data.status).toBe('DRAFT');
    await http.get(`/api/v1/me/designs/${id}`).set(as(other.accessToken)).expect(404);
    await http.put(`/api/v1/me/designs/${id}`).set(as(other.accessToken)).send(designBody).expect(404);
    await http.post(`/api/v1/me/designs/${id}/submit`).set(as(other.accessToken)).expect(404);
    await http.delete(`/api/v1/me/designs/${id}`).set(as(other.accessToken)).expect(404);
  });

  it('runs draft → review → public, with furniture points, clicks, downloads and favourites', async () => {
    const designer = await userWith('flow', 'DESIGNER');
    const admin = await userWith('flow-admin', 'ADMIN');
    const viewer = await devSignIn(app, 'viewer');
    const sofa = await product(admin.accessToken);

    const created = await http.post('/api/v1/me/designs').set(as(designer.accessToken)).send(designBody).expect(201);
    const { id, publicId, path } = created.body.data;

    // Not enough yet: no render, no drawing.
    const early = await http.post(`/api/v1/me/designs/${id}/submit`).set(as(designer.accessToken)).expect(422);
    expect(early.body.error.code).toBe('DESIGN_INCOMPLETE');
    expect(early.body.error.details.problems.map((p: { field: string }) => p.field)).toEqual(['renders', 'drawings']);

    const { render } = await readyMedia(id);
    await http
      .put(`/api/v1/me/designs/${id}/media/${render}/hotspots`)
      .set(as(designer.accessToken))
      .send({ hotspots: [{ x: 0.3, y: 0.72, productId: sofa.id, label: 'Sofa' }] })
      .expect(200);
    const submitted = await http.post(`/api/v1/me/designs/${id}/submit`).set(as(designer.accessToken)).expect(200);
    expect(submitted.body.data.status).toBe('PENDING_REVIEW');
    expect(submitted.body.data.actions).toEqual(['DELETE']);
    // Sending again while waiting is refused.
    await http.post(`/api/v1/me/designs/${id}/submit`).set(as(designer.accessToken)).expect(409);

    // Not public while waiting.
    await http.get(`/api/v1/designs/${publicId}`).expect(404);
    const resolvedWaiting = await http.get('/api/v1/seo/resolve').query({ path }).expect(200);
    expect(resolvedWaiting.body.data.kind).toBe('not_found');

    const queue = await http.get('/api/v1/admin/designs').set(as(admin.accessToken)).expect(200);
    expect(queue.body.data.map((d: { id: string }) => d.id)).toContain(id);
    const approved = await http.post(`/api/v1/admin/designs/${id}/approve`).set(as(admin.accessToken)).expect(200);
    expect(approved.body.data.actions).toEqual(['HIDE', 'DELETE']);
    // An approved design is not sent back to the queue by a stray submit.
    await http.post(`/api/v1/me/designs/${id}/submit`).set(as(designer.accessToken)).expect(409);

    const detail = await http.get(`/api/v1/designs/${publicId}`).expect(200);
    expect(detail.body.data).toMatchObject({ publicId, path, estCostMin: 2_100_000_000, drawingFileCount: 1 });
    const hotspot = detail.body.data.renders[0].hotspots[0];
    expect(hotspot).toMatchObject({ x: 0.3, y: 0.72, product: { id: sofa.id, refPrice: 7_490_000 } });
    expect(hotspot.product.links[0]).toMatchObject({ merchant: 'SHOPEE', merchantLabel: 'Shopee', isPrimary: true });
    expect(detail.body.data.drawings[0].previewUrls).toHaveLength(2);
    // The private original is never in the public answer.
    expect(JSON.stringify(detail.body.data)).not.toContain('d-download.pdf');

    const resolved = await http.get('/api/v1/seo/resolve').query({ path }).expect(200);
    expect(resolved.body.data).toMatchObject({ kind: 'design', design: { publicId } });
    const wrongSlug = await http.get('/api/v1/seo/resolve').query({ path: `/sai-slug-md${publicId}` }).expect(200);
    expect(wrongSlug.body.data).toMatchObject({ kind: 'redirect', location: path, statusCode: 301 });

    const list = await http.get('/api/v1/designs').query({ lot: '5x20', houseType: 'NHA_ONG', floors: 3 }).expect(200);
    expect(list.body.data.map((d: { publicId: number }) => d.publicId)).toContain(publicId);
    const tooSmall = await http.get('/api/v1/designs').query({ lot: '4x12' }).expect(200);
    expect(tooSmall.body.data.map((d: { publicId: number }) => d.publicId)).not.toContain(publicId);

    // Buy link: counted, with the design and point it came from; no raw IP stored.
    const go = await http
      .get(`/api/v1/affiliate/links/${hotspot.product.links[0].id}/target`)
      .query({ design: publicId, hotspot: hotspot.id })
      .expect(200);
    expect(go.body.data.url).toBe('https://s.shopee.vn/e2e-sofa');
    const [click] = await db.query('SELECT design_id, hotspot_id, session_hash, user_id FROM affiliate_clicks WHERE link_id = $1', [
      hotspot.product.links[0].id,
    ]);
    expect(click).toMatchObject({ design_id: id, hotspot_id: hotspot.id, user_id: null });
    expect(click.session_hash).toHaveLength(32);

    // Downloads: sign-in required; each signed link expires; each download recorded.
    await http.post(`/api/v1/designs/${publicId}/downloads`).expect(401);
    const downloads = await http.post(`/api/v1/designs/${publicId}/downloads`).set(as(viewer.accessToken)).expect(200);
    expect(downloads.body.data).toHaveLength(1);
    expect(downloads.body.data[0].url).toContain('d-download.pdf');
    expect(downloads.body.data[0].url).toContain('X-Amz-Expires=900');
    const [{ total }] = await db.query('SELECT count(*)::int AS total FROM design_downloads WHERE design_id = $1 AND user_id = $2', [
      id,
      viewer.user.id,
    ]);
    expect(total).toBe(1);

    await http.put(`/api/v1/me/design-favorites/${publicId}`).set(as(viewer.accessToken)).expect(204);
    await http.put(`/api/v1/me/design-favorites/${publicId}`).set(as(viewer.accessToken)).expect(204);
    const ids = await http.get('/api/v1/me/design-favorites/ids').set(as(viewer.accessToken)).expect(200);
    expect(ids.body.data).toEqual([publicId]);

    // Designer page.
    const designerPage = await http.get(`/api/v1/designers/${detail.body.data.designer.publicId}`).expect(200);
    expect(designerPage.body.data).toMatchObject({ designCount: 1, downloadCount: 1, displayName: 'KTS flow' });

    // Any edit after approval: back to draft, off the site until reviewed again.
    const edited = await http
      .put(`/api/v1/me/designs/${id}`)
      .set(as(designer.accessToken))
      .send({ ...designBody, bedrooms: 5 })
      .expect(200);
    expect(edited.body.data.status).toBe('DRAFT');
    await http.get(`/api/v1/designs/${publicId}`).expect(404);
  });

  it('takes a reported design down and closes its reports, with an audit trail', async () => {
    const designer = await userWith('reported', 'DESIGNER');
    const admin = await userWith('reports-admin', 'ADMIN');
    const reporter = await devSignIn(app, 'reporter');
    const created = await http.post('/api/v1/me/designs').set(as(designer.accessToken)).send(designBody).expect(201);
    const { id, publicId } = created.body.data;
    await readyMedia(id);
    await http.post(`/api/v1/me/designs/${id}/submit`).set(as(designer.accessToken)).expect(200);
    await http.post(`/api/v1/admin/designs/${id}/approve`).set(as(admin.accessToken)).expect(200);

    await http.post('/api/v1/reports').send({ targetType: 'DESIGN', targetPublicId: publicId, reason: 'COPYRIGHT' }).expect(401);
    const report = { targetType: 'DESIGN', targetPublicId: publicId, reason: 'COPYRIGHT', detail: 'Ảnh lấy từ trang khác' };
    await http.post('/api/v1/reports').set(as(reporter.accessToken)).send(report).expect(204);
    // A second report by the same person while open: accepted, not duplicated.
    await http.post('/api/v1/reports').set(as(reporter.accessToken)).send(report).expect(204);

    const open = await http.get('/api/v1/admin/reports').set(as(admin.accessToken)).expect(200);
    const mine = open.body.data.filter((r: { target: { id: string } }) => r.target.id === id);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ reason: { code: 'COPYRIGHT', label: 'Vi phạm bản quyền' }, reporterName: 'E2E reporter' });

    await http
      .post(`/api/v1/admin/reports/${mine[0].id}/resolve`)
      .set(as(admin.accessToken))
      .send({ action: 'TAKE_DOWN', note: 'Ảnh render của đơn vị khác' })
      .expect(204);
    await http.get(`/api/v1/designs/${publicId}`).expect(404);
    const mineNow = await http.get(`/api/v1/me/designs/${id}`).set(as(designer.accessToken)).expect(200);
    expect(mineNow.body.data).toMatchObject({ status: 'REJECTED', reviewNote: 'Ảnh render của đơn vị khác' });
    const audit = await db.query(`SELECT action FROM admin_audit_logs WHERE target_id = $1 ORDER BY id`, [id]);
    expect(audit.map((row: { action: string }) => row.action)).toEqual(['DESIGN_APPROVE', 'DESIGN_TAKEDOWN']);
    const [closed] = await db.query(`SELECT after_data FROM admin_audit_logs WHERE action = 'REPORT_TAKE_DOWN' AND target_id = $1`, [mine[0].id]);
    expect(closed.after_data).toEqual({ closed: [mine[0].id] });
  });

  it('removes only its own profile photo and orphans the upload', async () => {
    const designer = await userWith('photos', 'DESIGNER');
    const other = await userWith('photos-other', 'DESIGNER');
    const storageKey = `e2e/profile-${uuidv7()}.webp`;
    await db.query(
      `INSERT INTO uploads (id, user_id, bucket, storage_key, purpose, mime_type, width, height, status, attached_at)
       VALUES ($1, $2, 'PUBLIC', $3, 'PROFILE_GALLERY', 'image/webp', 800, 600, 'ATTACHED', now())`,
      [uuidv7(), designer.user.id, storageKey],
    );
    const photoId = uuidv7();
    await db.query(
      `INSERT INTO profile_media (id, user_id, storage_key, width, height, position) VALUES ($1, $2, $3, 800, 600, 0)`,
      [photoId, designer.user.id, storageKey],
    );

    const foreign = await http.delete(`/api/v1/me/designer-profile/photos/${photoId}`).set(as(other.accessToken)).expect(404);
    expect(foreign.body.error.code).toBe('PHOTO_NOT_FOUND');
    await http.delete(`/api/v1/me/designer-profile/photos/${photoId}`).set(as(designer.accessToken)).expect(204);
    const [upload] = await db.query('SELECT status FROM uploads WHERE storage_key = $1', [storageKey]);
    expect(upload.status).toBe('ORPHANED');
    await http.delete(`/api/v1/me/designer-profile/photos/${photoId}`).set(as(designer.accessToken)).expect(404);
  });

  it('resolves design listing pages', async () => {
    const all = await http.get('/api/v1/seo/resolve').query({ path: '/mau-nha' }).expect(200);
    expect(all.body.data).toMatchObject({ kind: 'design-listing', designListing: { houseType: null, style: null, h1: 'Mẫu nhà đẹp' } });
    const type = await http.get('/api/v1/seo/resolve').query({ path: '/mau-nha-ong' }).expect(200);
    expect(type.body.data.designListing).toMatchObject({ houseType: 'NHA_ONG', style: null });
    const style = await http.get('/api/v1/seo/resolve').query({ path: '/mau-nha-hien-dai' }).expect(200);
    expect(style.body.data.designListing).toMatchObject({ houseType: null, style: 'HIEN_DAI' });
  });

  it('lists designers with approved designs on /nha-thiet-ke, searchable by name', async () => {
    const tag = `dl${Date.now().toString(36)}`;
    const designer = await userWith(tag, 'DESIGNER');
    const admin = await userWith(`${tag}-admin`, 'ADMIN');
    const search = async () =>
      (await http.get('/api/v1/designers').query({ q: tag, sort: 'newest' }).expect(200)).body as {
        data: { displayName: string; designCount: number; houseTypes: string[]; previewUrls: string[] }[];
        meta: { total: number };
      };
    // No approved design yet: not listed.
    expect((await search()).meta.total).toBe(0);

    const created = await http.post('/api/v1/me/designs').set(as(designer.accessToken)).send(designBody).expect(201);
    await readyMedia(created.body.data.id);
    await http.post(`/api/v1/me/designs/${created.body.data.id}/submit`).set(as(designer.accessToken)).expect(200);
    await http.post(`/api/v1/admin/designs/${created.body.data.id}/approve`).set(as(admin.accessToken)).expect(200);

    const listed = await search();
    expect(listed.meta.total).toBe(1);
    expect(listed.data[0]).toMatchObject({ designCount: 1, houseTypes: ['Nhà ống'] });
    expect(listed.data[0].previewUrls).toHaveLength(1);
    await http.get('/api/v1/designers').query({ sort: 'cheapest' }).expect(400);

    const resolved = await http.get('/api/v1/seo/resolve').query({ path: '/nha-thiet-ke' }).expect(200);
    expect(resolved.body.data).toMatchObject({
      kind: 'designer-listing',
      canonicalPath: '/nha-thiet-ke',
      designerListing: { h1: 'Nhà thiết kế, kiến trúc sư', indexMin: 1 },
    });
    const sitemap = await http.get('/api/v1/seo/sitemap/designs').expect(200);
    expect(sitemap.body.data.map((e: { path: string }) => e.path)).toContain('/nha-thiet-ke');
  });

  it('keeps a product link ID when its URL is unchanged and requires one primary link', async () => {
    const admin = await userWith('products', 'ADMIN');
    const created = await product(admin.accessToken, 'Đèn thả trần mây tre 45 cm');
    const shopee = created.links.find((l) => l.merchant === 'SHOPEE')!;
    const updated = await http
      .put(`/api/v1/admin/furniture-products/${created.id}`)
      .set(as(admin.accessToken))
      .send({
        name: 'Đèn thả trần mây tre 45 cm',
        category: 'DEN',
        refPrice: 1_250_000,
        links: [{ merchant: 'SHOPEE', affiliateUrl: 'https://s.shopee.vn/e2e-sofa', isPrimary: true }],
      })
      .expect(200);
    expect(updated.body.data.links.map((l: { id: string }) => l.id)).toEqual([shopee.id]);
    const noPrimary = await http
      .put(`/api/v1/admin/furniture-products/${created.id}`)
      .set(as(admin.accessToken))
      .send({ name: 'Đèn thả', category: 'DEN', links: [{ merchant: 'TIKI', affiliateUrl: 'https://tiki.vn/x', isPrimary: false }] })
      .expect(422);
    expect(noPrimary.body.error.code).toBe('PRIMARY_LINK_REQUIRED');
  });
});
