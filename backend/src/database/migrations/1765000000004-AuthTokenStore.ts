import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Refresh tokens in the shape of the RefreshTokenStore contract of @nestjs/authentication
 * (TokenService rotates them and revokes the whole family when a spent token is reused).
 * - refresh_tokens: one row per token, keyed by the SHA-256 of the token (never the token).
 * - refresh_token_family_revocations: a revoked family stays revoked for tokens saved later.
 * Replaces the earlier draft table (no data yet). Also allows the DEV identity provider,
 * used only by the development sign-in (refused when NODE_ENV=production).
 */
export class AuthTokenStore1765000000004 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP TABLE refresh_tokens;

CREATE TABLE refresh_tokens (
  token_hash         text PRIMARY KEY,           -- SHA-256 of the token
  family_id          text NOT NULL,              -- every rotation of one sign-in
  user_id            text NOT NULL,              -- no FK: users are only soft-deleted; tokens revoked then
  created_at         timestamptz NOT NULL,
  expires_at         timestamptz NOT NULL,
  family_expires_at  timestamptz NOT NULL,       -- absolute limit of the family
  used_at            timestamptz,                -- set once, by a conditional UPDATE
  claims             jsonb
);
CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX idx_refresh_tokens_family_expires_at ON refresh_tokens (family_expires_at);

CREATE TABLE refresh_token_family_revocations (
  family_id          text PRIMARY KEY,
  user_id            text,
  family_expires_at  timestamptz,                -- row can be deleted after this
  revoked_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE auth_identities DROP CONSTRAINT ck_auth_identities_provider;
ALTER TABLE auth_identities ADD CONSTRAINT ck_auth_identities_provider
  CHECK (provider IN ('GOOGLE','FACEBOOK','APPLE','DEV'));
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DELETE FROM auth_identities WHERE provider = 'DEV';
ALTER TABLE auth_identities DROP CONSTRAINT ck_auth_identities_provider;
ALTER TABLE auth_identities ADD CONSTRAINT ck_auth_identities_provider
  CHECK (provider IN ('GOOGLE','FACEBOOK','APPLE'));
DROP TABLE refresh_token_family_revocations;
DROP TABLE refresh_tokens;
CREATE TABLE refresh_tokens (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id    uuid NOT NULL,
  token_hash   text NOT NULL,
  platform     text NOT NULL,
  device_name  text,
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  replaced_by  uuid REFERENCES refresh_tokens(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  CONSTRAINT ck_refresh_tokens_platform CHECK (platform IN ('WEB','IOS','ANDROID')),
  CONSTRAINT uq_refresh_tokens_token_hash UNIQUE (token_hash)
);
CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX idx_refresh_tokens_family_id ON refresh_tokens (family_id);
`);
  }
}
