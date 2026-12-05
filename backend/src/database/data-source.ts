import { DataSource } from 'typeorm';
import { buildDataSourceOptions, type DatabaseEnv } from './data-source-options.js';

// Used only by the TypeORM CLI (migration:run / migration:revert), from the compiled dist/ folder.
try {
  process.loadEnvFile();
} catch {
  // No .env file: rely on variables already set in the environment (CI, production).
}

export default new DataSource(
  buildDataSourceOptions(process.env as unknown as DatabaseEnv),
);
