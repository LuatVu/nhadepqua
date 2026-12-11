import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Landing pages (phase 5, docs/product/PROJECT_USE_CASES.md):
 * - one fee pair per page kind (L10): PROJECT_*, AGENT_PAGE_*, BUSINESS_PAGE_* replace LANDING_*
 *   (the current landing page fee becomes the project fee and is copied to the other two kinds)
 * - landing page fields: short summary, Zalo, map point, avatar/logo, project facts, views,
 *   REMOVED status for take-downs, at most one agent page and one business page per account
 * - posts.project_id: a post belongs to a project (UC-POST-10); the project owner can hide it
 * - leads: need, private note, merged repeats, e-mail notice (UC-PROJECT-04)
 * - mail_outbox: transactional e-mails sent by the worker (T34)
 */
export class LandingPagesPhase51765000000008 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
ALTER TABLE fee_schedules DROP CONSTRAINT ck_fee_schedules_action;
ALTER TABLE fee_schedules DROP CONSTRAINT ck_fee_schedules_base_action;
UPDATE fee_schedules SET action = 'PROJECT_PUBLISH' WHERE action = 'LANDING_PUBLISH';
UPDATE fee_schedules SET action = 'PROJECT_RENEW' WHERE action = 'LANDING_RENEW';
UPDATE fee_schedules SET base_action = 'PROJECT_PUBLISH' WHERE base_action = 'LANDING_PUBLISH';
INSERT INTO fee_schedules (id, action, vip_level, amount, base_action, price_percent, duration_days)
SELECT gen_random_uuid(), replace(f.action, 'PROJECT_', k.prefix), f.vip_level, f.amount,
       CASE WHEN f.base_action IS NULL THEN NULL ELSE replace(f.base_action, 'PROJECT_', k.prefix) END,
       f.price_percent, f.duration_days
FROM fee_schedules f
CROSS JOIN (VALUES ('AGENT_PAGE_'), ('BUSINESS_PAGE_')) AS k(prefix)
WHERE f.action IN ('PROJECT_PUBLISH', 'PROJECT_RENEW')
  AND f.active_from <= now() AND (f.active_to IS NULL OR f.active_to > now());
ALTER TABLE fee_schedules ADD CONSTRAINT ck_fee_schedules_action CHECK (action IN (
  'POST_PUBLISH','POST_RENEW','POST_BUMP','POST_UPGRADE',
  'PROJECT_PUBLISH','PROJECT_RENEW','AGENT_PAGE_PUBLISH','AGENT_PAGE_RENEW','BUSINESS_PAGE_PUBLISH','BUSINESS_PAGE_RENEW'));
ALTER TABLE fee_schedules ADD CONSTRAINT ck_fee_schedules_base_action CHECK (base_action IS NULL OR (base_action IN (
  'POST_PUBLISH','POST_RENEW','POST_BUMP','POST_UPGRADE',
  'PROJECT_PUBLISH','PROJECT_RENEW','AGENT_PAGE_PUBLISH','AGENT_PAGE_RENEW','BUSINESS_PAGE_PUBLISH','BUSINESS_PAGE_RENEW')
  AND base_action <> action));

ALTER TABLE wallet_entries DROP CONSTRAINT ck_wallet_entries_reason;
ALTER TABLE wallet_entries ADD CONSTRAINT ck_wallet_entries_reason CHECK (reason IN (
  'TOPUP','PROMO_GRANT','PROMO_EXPIRE',
  'POST_PUBLISH','POST_RENEW','POST_BUMP','POST_UPGRADE',
  'LANDING_PUBLISH','LANDING_RENEW',
  'PROJECT_PUBLISH','PROJECT_RENEW','AGENT_PAGE_PUBLISH','AGENT_PAGE_RENEW','BUSINESS_PAGE_PUBLISH','BUSINESS_PAGE_RENEW',
  'PACKAGE_PURCHASE','SUBSCRIPTION_RENEWAL',
  'STORE_REFUND_REVERSAL','CHARGEBACK_REVERSAL','SYSTEM_COMPENSATION','ADMIN_ADJUST'));

ALTER TABLE landing_pages
  ADD COLUMN summary         text,
  ADD COLUMN zalo_phone      text,
  ADD COLUMN latitude        numeric(9,6),
  ADD COLUMN longitude       numeric(9,6),
  ADD COLUMN avatar_key      text,
  ADD COLUMN investor        text,
  ADD COLUMN property_types  text[] NOT NULL DEFAULT '{}',
  ADD COLUMN scale           text,
  ADD COLUMN price_from      bigint,
  ADD COLUMN project_status  text,
  ADD COLUMN view_count      bigint NOT NULL DEFAULT 0,
  ADD COLUMN removed_at      timestamptz,
  ADD COLUMN removal_note    text,
  ADD CONSTRAINT ck_landing_pages_price_from CHECK (price_from IS NULL OR price_from > 0),
  ADD CONSTRAINT ck_landing_pages_project_status CHECK (project_status IS NULL OR project_status IN ('UPCOMING','SELLING','HANDED_OVER')),
  ADD CONSTRAINT ck_landing_pages_point CHECK ((latitude IS NULL) = (longitude IS NULL));
ALTER TABLE landing_pages DROP CONSTRAINT ck_landing_pages_status;
ALTER TABLE landing_pages ADD CONSTRAINT ck_landing_pages_status CHECK (status IN ('DRAFT','PUBLISHED','EXPIRED','REMOVED'));
CREATE UNIQUE INDEX uq_landing_pages_one_profile ON landing_pages (owner_user_id, kind)
  WHERE kind <> 'PROJECT' AND deleted_at IS NULL;
CREATE INDEX idx_landing_pages_kind_public ON landing_pages (kind, published_at DESC)
  WHERE status = 'PUBLISHED' AND deleted_at IS NULL;
-- Counting a view is not an edit: updated_at (sitemap lastmod, "sửa lần cuối") stays.
DROP TRIGGER trg_landing_pages_updated_at ON landing_pages;
CREATE TRIGGER trg_landing_pages_updated_at BEFORE UPDATE ON landing_pages FOR EACH ROW
  WHEN (OLD.view_count IS NOT DISTINCT FROM NEW.view_count) EXECUTE FUNCTION set_updated_at();

ALTER TABLE posts
  ADD COLUMN project_id uuid REFERENCES landing_pages(id),
  ADD COLUMN hidden_from_project boolean NOT NULL DEFAULT false;
CREATE INDEX idx_posts_project ON posts (project_id, published_at DESC) WHERE project_id IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE leads
  ADD COLUMN need          text,
  ADD COLUMN owner_note    text,
  ADD COLUMN submit_count  integer NOT NULL DEFAULT 1,
  ADD COLUMN last_submitted_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN updated_at    timestamptz NOT NULL DEFAULT now(),
  ADD CONSTRAINT ck_leads_need CHECK (need IS NULL OR need IN ('BUY','RENT','ADVICE'));
CREATE INDEX idx_leads_landing_phone ON leads (landing_page_id, phone, created_at DESC) WHERE landing_page_id IS NOT NULL;
CREATE INDEX idx_leads_created ON leads (created_at);
CREATE TRIGGER trg_leads_updated_at BEFORE UPDATE ON leads FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE mail_outbox (
  id           uuid PRIMARY KEY,
  to_email     text NOT NULL,
  subject      text NOT NULL,
  text_body    text NOT NULL,
  status       text NOT NULL DEFAULT 'PENDING',
  attempts     integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error   text,
  ref_type     text,
  ref_id       uuid,
  created_at   timestamptz NOT NULL DEFAULT now(),
  sent_at      timestamptz,
  CONSTRAINT ck_mail_outbox_status CHECK (status IN ('PENDING','SENT','FAILED'))
);
CREATE INDEX idx_mail_outbox_pending ON mail_outbox (next_attempt_at) WHERE status = 'PENDING';
CREATE INDEX idx_mail_outbox_created ON mail_outbox (created_at);
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP TABLE IF EXISTS mail_outbox;

DROP TRIGGER IF EXISTS trg_leads_updated_at ON leads;
DROP INDEX IF EXISTS idx_leads_created;
DROP INDEX IF EXISTS idx_leads_landing_phone;
ALTER TABLE leads
  DROP CONSTRAINT ck_leads_need,
  DROP COLUMN need, DROP COLUMN owner_note, DROP COLUMN submit_count,
  DROP COLUMN last_submitted_at, DROP COLUMN updated_at;

DROP INDEX IF EXISTS idx_posts_project;
ALTER TABLE posts DROP COLUMN project_id, DROP COLUMN hidden_from_project;

DROP TRIGGER trg_landing_pages_updated_at ON landing_pages;
CREATE TRIGGER trg_landing_pages_updated_at BEFORE UPDATE ON landing_pages FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP INDEX IF EXISTS idx_landing_pages_kind_public;
DROP INDEX IF EXISTS uq_landing_pages_one_profile;
UPDATE landing_pages SET status = 'EXPIRED' WHERE status = 'REMOVED';
ALTER TABLE landing_pages DROP CONSTRAINT ck_landing_pages_status;
ALTER TABLE landing_pages ADD CONSTRAINT ck_landing_pages_status CHECK (status IN ('DRAFT','PUBLISHED','EXPIRED'));
ALTER TABLE landing_pages
  DROP CONSTRAINT ck_landing_pages_price_from,
  DROP CONSTRAINT ck_landing_pages_project_status,
  DROP CONSTRAINT ck_landing_pages_point,
  DROP COLUMN summary, DROP COLUMN zalo_phone, DROP COLUMN latitude, DROP COLUMN longitude,
  DROP COLUMN avatar_key, DROP COLUMN investor, DROP COLUMN property_types, DROP COLUMN scale,
  DROP COLUMN price_from, DROP COLUMN project_status, DROP COLUMN view_count,
  DROP COLUMN removed_at, DROP COLUMN removal_note;

ALTER TABLE wallet_entries DROP CONSTRAINT ck_wallet_entries_reason;
ALTER TABLE wallet_entries ADD CONSTRAINT ck_wallet_entries_reason CHECK (reason IN (
  'TOPUP','PROMO_GRANT','PROMO_EXPIRE',
  'POST_PUBLISH','POST_RENEW','POST_BUMP','POST_UPGRADE',
  'LANDING_PUBLISH','LANDING_RENEW','PACKAGE_PURCHASE','SUBSCRIPTION_RENEWAL',
  'STORE_REFUND_REVERSAL','CHARGEBACK_REVERSAL','SYSTEM_COMPENSATION','ADMIN_ADJUST')) NOT VALID;

ALTER TABLE fee_schedules DROP CONSTRAINT ck_fee_schedules_action;
ALTER TABLE fee_schedules DROP CONSTRAINT ck_fee_schedules_base_action;
DELETE FROM fee_schedules WHERE action LIKE 'AGENT_PAGE_%' OR action LIKE 'BUSINESS_PAGE_%';
UPDATE fee_schedules SET action = 'LANDING_PUBLISH' WHERE action = 'PROJECT_PUBLISH';
UPDATE fee_schedules SET action = 'LANDING_RENEW' WHERE action = 'PROJECT_RENEW';
UPDATE fee_schedules SET base_action = 'LANDING_PUBLISH' WHERE base_action = 'PROJECT_PUBLISH';
ALTER TABLE fee_schedules ADD CONSTRAINT ck_fee_schedules_action CHECK (action IN ('POST_PUBLISH','POST_RENEW','POST_BUMP','POST_UPGRADE','LANDING_PUBLISH','LANDING_RENEW'));
ALTER TABLE fee_schedules ADD CONSTRAINT ck_fee_schedules_base_action CHECK (base_action IS NULL OR (base_action IN ('POST_PUBLISH','POST_RENEW','POST_BUMP','POST_UPGRADE','LANDING_PUBLISH','LANDING_RENEW') AND base_action <> action));
`);
  }
}
