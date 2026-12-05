import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';

export interface DatabaseEnv {
  DB_HOST: string;
  DB_PORT: number | string;
  DB_NAME: string;
  DB_USER: string;
  DB_PASSWORD: string;
  DB_SSL?: boolean | string;
}

const toBool = (value: boolean | string | undefined): boolean =>
  value === true || value === 'true';

/**
 * Shared connection options for the Nest app and the TypeORM CLI.
 * synchronize is always false: the schema only changes through migrations
 * (docs/conventions/database.md, TypeORM section).
 */
export function buildDataSourceOptions(env: DatabaseEnv): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    database: env.DB_NAME,
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    ssl: toBool(env.DB_SSL) ? { rejectUnauthorized: true } : false,
    synchronize: false,
    migrationsRun: false,
    migrationsTableName: 'typeorm_migrations',
    migrations: [join(import.meta.dirname, 'migrations', '*.js')],
    entities: [join(import.meta.dirname, '..', '**', '*.entity.js')],
  };
}
