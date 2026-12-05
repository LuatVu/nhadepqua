import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/setup-app.js';

// Needs the dev database from infra/docker-compose.dev.yml (see backend/.env.example).
describe('Health (e2e)', () => {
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

  it('GET /api/v1/health reports api and database ok', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect({ data: { status: 'ok', database: 'ok' } });
  });

  it('unknown routes use the standard error format', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/khong-ton-tai').expect(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy.' } });
  });
});
