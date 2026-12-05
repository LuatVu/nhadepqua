import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/setup-app.js';

// Needs the dev database with migrations applied (catalog seed). Does not depend on seed:dev.
describe('Public API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    try {
      process.loadEnvFile();
    } catch {
      // variables provided by the environment
    }
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const resolve = async (path: string) =>
    (await request(app.getHttpServer()).get('/api/v1/seo/resolve').query({ path }).expect(200)).body
      .data;

  it('lists the 34 provinces and the wards of one', async () => {
    const provinces = await request(app.getHttpServer()).get('/api/v1/catalog/provinces').expect(200);
    expect(provinces.body.data).toHaveLength(34);
    expect(provinces.body.data[0]).toMatchObject({ code: '01', slug: 'ha-noi' });
    const wards = await request(app.getHttpServer())
      .get('/api/v1/catalog/provinces/01/wards')
      .expect(200);
    expect(wards.body.data.length).toBeGreaterThan(100);
    await request(app.getHttpServer()).get('/api/v1/catalog/provinces/99/wards').expect(404);
  });

  it('resolves flat listing URLs from the real catalog', async () => {
    const result = await resolve('/mua-ban-can-ho-chung-cu-ha-noi-phuong-ba-dinh');
    expect(result).toMatchObject({
      kind: 'listing',
      listing: { transactionType: 'SELL', propertyType: 'CHCC', provinceCode: '01' },
    });
  });

  it('redirects old listing URLs and drops old details', async () => {
    expect(await resolve('/cho-thue-nha-dat/ho-chi-minh/can-ho-chung-cu')).toEqual({
      kind: 'redirect',
      location: '/cho-thue-can-ho-chung-cu-ho-chi-minh',
      statusCode: 301,
    });
    expect(await resolve('/nha-dep-1712345678901')).toEqual({ kind: 'gone' });
    expect(await resolve('/khong-ton-tai')).toEqual({ kind: 'not_found' });
    expect(await resolve('/abc-pr999999999')).toEqual({ kind: 'not_found' });
  });

  it('validates search parameters', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/posts')
      .query({ pageSize: 1000 })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    await request(app.getHttpServer()).get('/api/v1/posts').query({ transactionType: 'SELL' }).expect(200);
  });

  it('counts visible posts per ward of a province', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/posts/ward-counts')
      .query({ transactionType: 'SELL', provinceCode: '01' })
      .expect(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    for (const row of res.body.data) {
      expect(row).toEqual({ wardCode: expect.any(String), total: expect.any(Number) });
    }
    const unknown = await request(app.getHttpServer())
      .get('/api/v1/posts/ward-counts')
      .query({ transactionType: 'SELL', provinceCode: '99' })
      .expect(200);
    expect(unknown.body.data).toEqual([]);
    await request(app.getHttpServer())
      .get('/api/v1/posts/ward-counts')
      .query({ provinceCode: '01' })
      .expect(400);
  });

  it('returns the hero slides list', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/hero-slides').expect(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});
