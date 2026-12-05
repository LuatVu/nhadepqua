import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Background images of the home page hero, shown as an automatic slideshow.
 * Admins add, reorder, enable/disable and remove slides (UC-ADMIN-09).
 * image_url: absolute URL (R2 / CDN) or a path served by the web app (starting with "/").
 */
export class HeroSlides1765000000003 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
CREATE TABLE hero_slides (
  id          uuid PRIMARY KEY,
  image_url   text NOT NULL,
  alt_text    text NOT NULL,
  caption     text,
  credit      text,
  link_url    text,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_hero_slides_image_url CHECK (image_url ~ '^(https://|/)'),
  CONSTRAINT ck_hero_slides_alt_text CHECK (length(trim(alt_text)) > 0)
);
CREATE INDEX idx_hero_slides_active ON hero_slides (sort_order) WHERE is_active;
CREATE TRIGGER trg_hero_slides_updated_at BEFORE UPDATE ON hero_slides FOR EACH ROW EXECUTE FUNCTION set_updated_at();
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS hero_slides;`);
  }
}
