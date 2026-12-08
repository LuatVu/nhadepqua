import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { designerPath } from '../modules/designs/design.entities.js';
import { MAX_PREVIEW_PAGES } from '../modules/designs/design-rules.js';
import { processDrawing, renderToWebp } from '../modules/designs/media-processor.js';
import { type Bucket, ObjectStorageService } from '../modules/uploads/object-storage.service.js';

/** Files per run; each takes a few seconds at most. */
const BATCH = 10;
/** After this many failed tries the file is marked FAILED and the designer asked to upload it again. */
export const MAX_ATTEMPTS = 3;

interface PendingRow {
  id: string;
  kind: 'RENDER' | 'DRAWING';
  storage_key: string;
  mime_type: string;
  processing_attempts: number;
  designer_slug: string | null;
  designer_public_id: string | null;
}

/**
 * Makes the files of new design media (UC-DESIGN-05): WebP of renders, watermarked
 * previews and the stamped download copy of drawings. Media deleted meanwhile: the new
 * files are removed again.
 */
@Injectable()
export class DesignMediaJobs {
  private readonly logger = new Logger(DesignMediaJobs.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly storage: ObjectStorageService,
  ) {}

  async processPending(): Promise<number> {
    const rows: PendingRow[] = await this.db.query(
      `SELECT m.id, m.kind, m.storage_key, m.mime_type, m.processing_attempts, pp.slug AS designer_slug, pp.public_id AS designer_public_id
       FROM design_media m JOIN designs d ON d.id = m.design_id
       LEFT JOIN professional_profiles pp ON pp.user_id = d.designer_user_id
       WHERE m.processing_status = 'PENDING' AND m.kind IN ('RENDER', 'DRAWING')
       ORDER BY m.created_at LIMIT $1`,
      [BATCH],
    );
    let done = 0;
    for (const row of rows) {
      try {
        await (row.kind === 'RENDER' ? this.render(row) : this.drawing(row));
        done++;
      } catch (error) {
        const attempts = row.processing_attempts + 1;
        this.logger.warn(`Design media ${row.id} failed (try ${attempts}): ${(error as Error).message}`);
        await this.db.query(
          `UPDATE design_media SET processing_attempts = $2, processing_status = CASE WHEN $2 >= $3 THEN 'FAILED' ELSE 'PENDING' END
           WHERE id = $1`,
          [row.id, attempts, MAX_ATTEMPTS],
        );
      }
    }
    return done;
  }

  private async render(row: PendingRow): Promise<void> {
    const original = await this.storage.get(row.storage_key, 'PUBLIC');
    const result = await renderToWebp(original);
    const key = row.storage_key.replace(/\.[a-z]+$/, '') + '-display.webp';
    await this.storage.put(key, result.webp, 'image/webp', 'PUBLIC');
    await this.finish(row.id, [[key, 'PUBLIC']], () =>
      this.db.query(
        `UPDATE design_media SET display_key = $2, processing_status = 'READY', processed_at = now()
         WHERE id = $1 AND processing_status = 'PENDING'`,
        [row.id, key],
      ),
    );
  }

  private async drawing(row: PendingRow): Promise<void> {
    const original = await this.storage.get(row.storage_key, 'PRIVATE');
    const designer = row.designer_slug
      ? designerPath({ slug: row.designer_slug, publicId: Number(row.designer_public_id) })
      : '';
    const source = `Tải từ nhadepqua.com.vn${designer} · Bản vẽ tham khảo, không thay thế hồ sơ xin phép xây dựng`;
    const result = await processDrawing(original, row.mime_type, source, MAX_PREVIEW_PAGES);
    const previewKeys = result.previews.map((_, index) => `drawing-previews/${row.id}/p${index + 1}.webp`);
    await Promise.all(result.previews.map((image, index) => this.storage.put(previewKeys[index], image, 'image/webp', 'PUBLIC')));
    const extension = row.storage_key.split('.').pop();
    const downloadKey = row.storage_key.replace(/\.[a-z]+$/, '') + `-download.${extension}`;
    await this.storage.put(downloadKey, result.download, row.mime_type, 'PRIVATE');
    await this.finish(
      row.id,
      [...previewKeys.map((key) => [key, 'PUBLIC'] as [string, Bucket]), [downloadKey, 'PRIVATE']],
      () =>
        this.db.query(
          `UPDATE design_media SET preview_keys = $2, download_key = $3, page_count = $4, processing_status = 'READY', processed_at = now()
           WHERE id = $1 AND processing_status = 'PENDING'`,
          [row.id, previewKeys, downloadKey, result.pageCount],
        ),
    );
  }

  /** Saves the result; when the media was removed meanwhile, deletes the files just made. */
  private async finish(id: string, made: [string, Bucket][], save: () => Promise<unknown>): Promise<void> {
    const result = (await save()) as [unknown[], number] | unknown[];
    const affected = Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 1;
    if (affected === 0) {
      for (const [key, bucket] of made) {
        await this.storage.delete(key, bucket).catch((error: unknown) => {
          this.logger.warn(`Could not delete ${key} of removed media ${id}: ${String(error)}`);
        });
      }
    }
  }
}
