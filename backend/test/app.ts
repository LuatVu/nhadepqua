import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/setup-app.js';

/** The whole app on the dev database (migrations applied). */
export async function createTestApp(): Promise<INestApplication<App>> {
  try {
    process.loadEnvFile();
  } catch {
    // variables provided by the environment
  }
  process.env.DEV_LOGIN_ENABLED = 'true';
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<INestApplication<App>>();
  setupApp(app);
  await app.init();
  return app;
}

/** Signs in a fresh development user; returns its tokens. */
export async function devSignIn(app: INestApplication<App>, name = 'e2e') {
  const email = `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@e2e.test`;
  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/dev')
    .send({ email, displayName: `E2E ${name}` })
    .expect(200);
  return response.body.data as { accessToken: string; refreshToken: string; user: { id: string } };
}
