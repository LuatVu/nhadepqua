import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Admin screens (phase 6, docs/product/ADMIN_USE_CASES.md):
 * - HERO_SLIDE upload purpose; hero slides may store an R2 key of an uploaded image (UC-ADMIN-09)
 * - indexes for the dashboard (counts by time) and the audit log viewer (UC-ADMIN-05, 07)
 */
export class AdminPhase61765000000007 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
ALTER TABLE uploads DROP CONSTRAINT ck_uploads_purpose;
ALTER TABLE uploads ADD CONSTRAINT ck_uploads_purpose CHECK (purpose IN (
  'POST_IMAGE','AVATAR','PROFILE_COVER','PROFILE_GALLERY','LANDING_IMAGE',
  'DESIGN_RENDER','DESIGN_DRAWING','DESIGN_MODEL','PRODUCT_IMAGE','HERO_SLIDE'));

ALTER TABLE hero_slides DROP CONSTRAINT ck_hero_slides_image_url;
ALTER TABLE hero_slides ADD CONSTRAINT ck_hero_slides_image_url
  CHECK (image_url ~ '^(https://|/|hero/[A-Za-z0-9._/-]+$)');

CREATE INDEX idx_admin_audit_logs_created ON admin_audit_logs (created_at DESC);
CREATE INDEX idx_users_created_at ON users (created_at);
CREATE INDEX idx_users_last_login_at ON users (last_login_at) WHERE last_login_at IS NOT NULL;
CREATE INDEX idx_posts_published_at ON posts (published_at) WHERE published_at IS NOT NULL;
CREATE INDEX idx_wallet_entries_created ON wallet_entries (created_at);
CREATE INDEX idx_design_downloads_created ON design_downloads (created_at);
CREATE INDEX idx_affiliate_clicks_created ON affiliate_clicks (created_at);
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP INDEX IF EXISTS idx_affiliate_clicks_created;
DROP INDEX IF EXISTS idx_design_downloads_created;
DROP INDEX IF EXISTS idx_wallet_entries_created;
DROP INDEX IF EXISTS idx_posts_published_at;
DROP INDEX IF EXISTS idx_users_last_login_at;
DROP INDEX IF EXISTS idx_users_created_at;
DROP INDEX IF EXISTS idx_admin_audit_logs_created;

DELETE FROM hero_slides WHERE image_url !~ '^(https://|/)';
ALTER TABLE hero_slides DROP CONSTRAINT ck_hero_slides_image_url;
ALTER TABLE hero_slides ADD CONSTRAINT ck_hero_slides_image_url CHECK (image_url ~ '^(https://|/)');

ALTER TABLE uploads DROP CONSTRAINT ck_uploads_purpose;
DELETE FROM uploads WHERE purpose = 'HERO_SLIDE';
ALTER TABLE uploads ADD CONSTRAINT ck_uploads_purpose CHECK (purpose IN (
  'POST_IMAGE','AVATAR','PROFILE_COVER','PROFILE_GALLERY','LANDING_IMAGE',
  'DESIGN_RENDER','DESIGN_DRAWING','DESIGN_MODEL','PRODUCT_IMAGE'));
`);
  }
}
