import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import type { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { AdminAuditService } from './admin-audit.service.js';
import type { AdminHeroSlideDto, CreateHeroSlideBody, HeroSlideBody, UpdateHeroSlideBody } from './dto/admin-content.dto.js';

/** The home page shows this many active slides (T38). */
export const HERO_MAX_SHOWN = 10;
/** Narrower uploads are refused; 1920 px and up is recommended (the web warns below that). */
export const HERO_MIN_WIDTH = 1280;

interface SlideRow {
  id: string;
  image_url: string;
  alt_text: string;
  caption: string | null;
  credit: string | null;
  link_url: string | null;
  sort_order: number;
  is_active: boolean;
}

const notFound = () => new AppException('HERO_SLIDE_NOT_FOUND', 'Không tìm thấy ảnh nền.', HttpStatus.NOT_FOUND);
const invalid = (field: string, message: string) =>
  new AppException('VALIDATION_ERROR', message, HttpStatus.BAD_REQUEST, { fields: [{ field, message }] });

/** Home page background slides (UC-ADMIN-09, T38). */
@Injectable()
export class AdminHeroService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly uploads: UploadsService,
    private readonly media: MediaUrlService,
    private readonly audit: AdminAuditService,
  ) {}

  async list(em: EntityManager = this.db.manager): Promise<AdminHeroSlideDto[]> {
    const rows: SlideRow[] = await em.query('SELECT * FROM hero_slides ORDER BY sort_order, created_at');
    let shown = 0;
    return rows.map((row) => {
      const isShown = row.is_active && shown < HERO_MAX_SHOWN;
      if (isShown) shown += 1;
      return {
        id: row.id,
        imageUrl: this.media.url(row.image_url) ?? '',
        alt: row.alt_text,
        caption: row.caption,
        credit: row.credit,
        linkUrl: row.link_url,
        sortOrder: row.sort_order,
        isActive: row.is_active,
        isShown,
      };
    });
  }

  async create(actorId: string, body: CreateHeroSlideBody): Promise<AdminHeroSlideDto> {
    const id = uuidv7();
    await this.db.transaction(async (em) => {
      const image = await this.image(em, actorId, body);
      if (!image) throw invalid('image', 'Chọn ảnh tải lên hoặc nhập đường dẫn ảnh.');
      const [{ next }]: { next: number }[] = await em.query('SELECT coalesce(max(sort_order), 0) + 1 AS next FROM hero_slides');
      await em.query(
        `INSERT INTO hero_slides (id, image_url, alt_text, caption, credit, link_url, sort_order, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [id, image, body.alt.trim(), clean(body.caption), clean(body.credit), clean(body.linkUrl), next, body.isActive],
      );
      await this.audit.log(em, {
        actorUserId: actorId,
        action: 'HERO_CREATE',
        targetType: 'HERO_SLIDE',
        targetId: id,
        after: { image, alt: body.alt, credit: body.credit ?? null, rightsConfirmed: true },
      });
    });
    return this.get(id);
  }

  async update(actorId: string, id: string, body: UpdateHeroSlideBody): Promise<AdminHeroSlideDto> {
    await this.db.transaction(async (em) => {
      const [row]: SlideRow[] = await em.query('SELECT * FROM hero_slides WHERE id = $1 FOR UPDATE', [id]);
      if (!row) throw notFound();
      const image = (await this.image(em, actorId, body)) ?? row.image_url;
      await em.query(
        `UPDATE hero_slides SET image_url = $2, alt_text = $3, caption = $4, credit = $5, link_url = $6, is_active = $7 WHERE id = $1`,
        [id, image, body.alt.trim(), clean(body.caption), clean(body.credit), clean(body.linkUrl), body.isActive],
      );
      await this.audit.log(em, {
        actorUserId: actorId,
        action: 'HERO_UPDATE',
        targetType: 'HERO_SLIDE',
        targetId: id,
        before: { image: row.image_url, alt: row.alt_text, isActive: row.is_active },
        after: { image, alt: body.alt, isActive: body.isActive },
      });
    });
    return this.get(id);
  }

  async reorder(actorId: string, ids: string[]): Promise<AdminHeroSlideDto[]> {
    return this.db.transaction(async (em) => {
      const rows: { id: string }[] = await em.query('SELECT id FROM hero_slides ORDER BY sort_order, created_at FOR UPDATE');
      const existing = rows.map((r) => r.id);
      if (ids.length !== existing.length || new Set(ids).size !== ids.length || !ids.every((id) => existing.includes(id))) {
        throw new AppException('HERO_ORDER_MISMATCH', 'Danh sách ảnh đã thay đổi. Tải lại trang rồi thử lại.', HttpStatus.CONFLICT);
      }
      for (const [index, id] of ids.entries()) {
        await em.query('UPDATE hero_slides SET sort_order = $2 WHERE id = $1', [id, index + 1]);
      }
      await this.audit.log(em, { actorUserId: actorId, action: 'HERO_REORDER', targetType: 'HERO_SLIDE', targetId: '*', before: existing, after: ids });
      return this.list(em);
    });
  }

  /** Deletes the slide row; an uploaded image file stays in storage. */
  async remove(actorId: string, id: string): Promise<void> {
    await this.db.transaction(async (em) => {
      // DELETE ... RETURNING answers [rows, rowCount] in TypeORM
      const [[row]]: [SlideRow[], number] = await em.query('DELETE FROM hero_slides WHERE id = $1 RETURNING *', [id]);
      if (!row) throw notFound();
      await this.audit.log(em, {
        actorUserId: actorId,
        action: 'HERO_DELETE',
        targetType: 'HERO_SLIDE',
        targetId: id,
        before: { image: row.image_url, alt: row.alt_text, credit: row.credit },
      });
    });
  }

  private async get(id: string): Promise<AdminHeroSlideDto> {
    const slide = (await this.list()).find((s) => s.id === id);
    if (!slide) throw notFound();
    return slide;
  }

  /** The stored image: a verified HERO_SLIDE upload (marked attached) or an https address. */
  private async image(em: EntityManager, actorId: string, body: HeroSlideBody): Promise<string | null> {
    if (body.uploadId && body.imageUrl) throw invalid('image', 'Chỉ chọn một: ảnh tải lên hoặc đường dẫn ảnh.');
    if (body.imageUrl) return body.imageUrl;
    if (!body.uploadId) return null;
    const [upload] = await this.uploads.requireUsable(actorId, [body.uploadId], 'HERO_SLIDE');
    if ((upload.width ?? 0) < HERO_MIN_WIDTH) {
      throw invalid('image', `Ảnh cần rộng ít nhất ${HERO_MIN_WIDTH} px (nên từ 1920 px).`);
    }
    await em.query(`UPDATE uploads SET status = 'ATTACHED', attached_at = now() WHERE id = $1`, [upload.id]);
    return upload.storageKey;
  }
}

const clean = (value: string | null | undefined): string | null => value?.trim() || null;
