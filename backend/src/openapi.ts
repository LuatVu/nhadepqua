import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { buildOpenApiDocument, setupApp } from './setup-app.js';

/**
 * Writes backend/openapi.json, the API contract web/ and mobile/ generate their
 * clients from. Needs the same environment as the app (database reachable).
 */
async function generate(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  setupApp(app);
  await app.init();
  const output = join(import.meta.dirname, '..', 'openapi.json');
  writeFileSync(output, `${JSON.stringify(buildOpenApiDocument(app), null, 2)}\n`);
  await app.close();
  console.log(`OpenAPI written to ${output}`);
}
await generate();
