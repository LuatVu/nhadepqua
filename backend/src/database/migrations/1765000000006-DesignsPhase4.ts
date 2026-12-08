import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 4 (designs and furniture):
 * - designer contact details and team/office photos on the public profile (UC-DESIGN-07)
 * - design media processed by the worker: WebP of renders, watermarked previews and a
 *   stamped download copy of drawings (UC-DESIGN-05, UC-DESIGN-11)
 * - upload purposes for designer and admin files
 */
export class DesignsPhase41765000000006 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
ALTER TABLE professional_profiles
  ADD COLUMN contact_email  text,
  ADD COLUMN zalo_phone     text,
  ADD COLUMN offices        text[] NOT NULL DEFAULT '{}',
  ADD COLUMN working_hours  text,
  ADD COLUMN founded_year   smallint,
  ADD COLUMN team_size      smallint,
  ADD CONSTRAINT ck_professional_profiles_founded CHECK (founded_year IS NULL OR founded_year BETWEEN 1900 AND 2100),
  ADD CONSTRAINT ck_professional_profiles_team CHECK (team_size IS NULL OR team_size > 0);

-- Team and office photos of a public profile (public bucket)
CREATE TABLE profile_media (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES professional_profiles(user_id) ON DELETE CASCADE,
  storage_key  text NOT NULL,
  caption      text,
  width        integer NOT NULL,
  height       integer NOT NULL,
  position     smallint NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_profile_media_user ON profile_media (user_id, position);

ALTER TABLE uploads DROP CONSTRAINT ck_uploads_purpose;
ALTER TABLE uploads ADD CONSTRAINT ck_uploads_purpose CHECK (purpose IN (
  'POST_IMAGE','AVATAR','PROFILE_COVER','PROFILE_GALLERY','LANDING_IMAGE',
  'DESIGN_RENDER','DESIGN_DRAWING','DESIGN_MODEL','PRODUCT_IMAGE'));

-- Previews are made by the worker after upload, so a drawing may have none yet.
ALTER TABLE design_media DROP CONSTRAINT ck_design_media_drawing_preview;
ALTER TABLE design_media DROP COLUMN preview_key;
ALTER TABLE design_media
  ADD COLUMN display_key          text,                       -- RENDER: WebP shown on public pages
  ADD COLUMN preview_keys         text[] NOT NULL DEFAULT '{}', -- DRAWING: watermarked page images (public)
  ADD COLUMN download_key         text,                       -- DRAWING: copy stamped with the source (private)
  ADD COLUMN page_count           smallint,
  ADD COLUMN processing_status    text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN processing_attempts  smallint NOT NULL DEFAULT 0,
  ADD COLUMN processed_at         timestamptz,
  ADD CONSTRAINT ck_design_media_processing CHECK (processing_status IN ('PENDING','READY','FAILED')),
  ADD CONSTRAINT ck_design_media_ready CHECK (
    processing_status <> 'READY'
    OR (kind = 'RENDER' AND display_key IS NOT NULL)
    OR (kind = 'DRAWING' AND download_key IS NOT NULL AND cardinality(preview_keys) > 0)
    OR kind = 'MODEL_3D');
CREATE INDEX idx_design_media_pending ON design_media (created_at) WHERE processing_status = 'PENDING';

-- One report per person and target while it is open
CREATE UNIQUE INDEX uq_content_reports_open ON content_reports (reporter_user_id, target_type, target_id)
  WHERE status = 'OPEN' AND reporter_user_id IS NOT NULL;
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP INDEX uq_content_reports_open;
DROP INDEX idx_design_media_pending;
ALTER TABLE design_media
  DROP CONSTRAINT ck_design_media_ready,
  DROP CONSTRAINT ck_design_media_processing,
  DROP COLUMN processed_at,
  DROP COLUMN processing_attempts,
  DROP COLUMN processing_status,
  DROP COLUMN page_count,
  DROP COLUMN download_key,
  DROP COLUMN preview_keys,
  DROP COLUMN display_key;
DELETE FROM design_media WHERE kind = 'DRAWING';
ALTER TABLE design_media ADD COLUMN preview_key text;
ALTER TABLE design_media ADD CONSTRAINT ck_design_media_drawing_preview CHECK (kind <> 'DRAWING' OR preview_key IS NOT NULL);
ALTER TABLE uploads DROP CONSTRAINT ck_uploads_purpose;
DELETE FROM uploads WHERE purpose = 'PROFILE_GALLERY';
ALTER TABLE uploads ADD CONSTRAINT ck_uploads_purpose CHECK (purpose IN (
  'POST_IMAGE','AVATAR','PROFILE_COVER','LANDING_IMAGE','DESIGN_RENDER','DESIGN_DRAWING','DESIGN_MODEL','PRODUCT_IMAGE'));
DROP TABLE profile_media;
ALTER TABLE professional_profiles
  DROP CONSTRAINT ck_professional_profiles_team,
  DROP CONSTRAINT ck_professional_profiles_founded,
  DROP COLUMN team_size,
  DROP COLUMN founded_year,
  DROP COLUMN working_hours,
  DROP COLUMN offices,
  DROP COLUMN zalo_phone,
  DROP COLUMN contact_email;
`);
  }
}
