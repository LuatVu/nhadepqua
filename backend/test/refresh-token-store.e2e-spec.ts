import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { AuthenticationStorage } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../src/database/data-source-options.js';
import { PgRefreshTokenStore } from '../src/modules/auth/pg-refresh-token.store.js';

// The library's own rules for a RefreshTokenStore, run against PostgreSQL with real races.
describe('PgRefreshTokenStore contract', () => {
  let db: DataSource;

  beforeAll(async () => {
    try {
      process.loadEnvFile();
    } catch {
      // variables provided by the environment
    }
    db = await new DataSource({
      ...buildDataSourceOptions(process.env as never),
      migrations: [],
      entities: [],
      extra: { max: 10 },
    } as never).initialize();
  });

  afterAll(async () => {
    await db.destroy();
  });

  const cases = authenticationStoreContract(
    () => ({ refreshTokens: new PgRefreshTokenStore(db, new AuthenticationStorage()) }),
    { contracts: ['refreshTokens'], concurrent: true },
  );
  for (const contractCase of cases) {
    it(contractCase.name, () => contractCase.run());
  }
});
