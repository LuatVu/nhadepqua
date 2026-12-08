import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import type { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import { slugify } from '../../common/slug.js';
import { ProductsService } from '../affiliate/products.service.js';
import { CatalogService } from '../catalog/catalog.service.js';
import type { PageMetaDto } from '../posts/dto/post.dto.js';
import { ObjectStorageService } from '../uploads/object-storage.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import {
  DesignEntity,
  DesignHotspotEntity,
  DesignMediaEntity,
  type DesignStatus,
  type ProcessingStatus,
  designPath,
} from './design.entities.js';
import {
  MAX_DRAWINGS,
  MAX_HOTSPOTS_PER_RENDER,
  MAX_RENDERS,
  STATUS_AFTER_EDIT,
  editUnpublishes,
  ACTION_FROM,
  designerActions,
  type DesignerAction,
  submitProblems,
} from './design-rules.js';
import { DesignsService } from './designs.service.js';
import type {
  AddMediaBody,
  DesignBody,
  HotspotsBody,
  MediaOrderBody,
  MyDesignDetailDto,
  MyDesignSummaryDto,
  MyDesignsQuery,
  UpdateMediaBody,
} from './dto/design.dto.js';

export const STATUS_LABELS: Record<DesignStatus, string> = {
  DRAFT: 'Nháp',
  PENDING_REVIEW: 'Chờ duyệt',
  APPROVED: 'Đang hiển thị',
  REJECTED: 'Bị từ chối',
  HIDDEN: 'Đã ẩn',
};

const PROCESSING_LABELS: Record<ProcessingStatus, string> = {
  PENDING: 'Đang tạo bản xem trước',
  READY: 'Sẵn sàng',
  FAILED: 'Không xử lý được tệp',
};

const notFound = () => new AppException('DESIGN_NOT_FOUND', 'Không tìm thấy mẫu nhà.', HttpStatus.NOT_FOUND);
const mediaNotFound = () => new AppException('MEDIA_NOT_FOUND', 'Không tìm thấy ảnh hoặc bản vẽ.', HttpStatus.NOT_FOUND);

/**
 * A designer's own designs (UC-DESIGN-05, UC-AFF-02). Every query carries the owner;
 * another designer's design answers 404. Content changes send the design back to draft.
 */
@Injectable()
export class MyDesignsService {
  private readonly logger = new Logger(MyDesignsService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly catalog: CatalogService,
    private readonly media: MediaUrlService,
    private readonly uploads: UploadsService,
    private readonly storage: ObjectStorageService,
    private readonly products: ProductsService,
    private readonly designs: DesignsService,
  ) {}

  async list(userId: string, query: MyDesignsQuery): Promise<{ data: MyDesignSummaryDto[]; meta: PageMetaDto }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const params: unknown[] = [userId];
    let where = 'd.designer_user_id = $1 AND d.deleted_at IS NULL';
    if (query.status) {
      params.push(query.status);
      where += ` AND d.status = $${params.length}`;
    }
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT d.id FROM designs d WHERE ${where} ORDER BY d.updated_at DESC, d.id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, (page - 1) * pageSize],
      ) as Promise<{ id: string }[]>,
      this.db.query(`SELECT count(*)::int AS total FROM designs d WHERE ${where}`, params) as Promise<{ total: number }[]>,
    ]);
    return { data: await this.summaries(rows.map((row) => row.id)), meta: { page, pageSize, total } };
  }

  async get(userId: string, id: string): Promise<MyDesignDetailDto> {
    await this.requireOwn(this.db.manager, userId, id);
    return this.detail(id);
  }

  async create(userId: string, body: DesignBody): Promise<MyDesignDetailDto> {
    await this.validate(body, null);
    const [profile]: unknown[] = await this.db.query(
      `SELECT 1 FROM professional_profiles WHERE user_id = $1 AND kind = 'DESIGNER'`,
      [userId],
    );
    if (!profile) {
      throw new AppException('DESIGNER_PROFILE_REQUIRED', 'Tài khoản chưa có hồ sơ nhà thiết kế.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const id = uuidv7();
    await this.db.getRepository(DesignEntity).insert({
      id,
      designerUserId: userId,
      ...this.fields(body),
      coverMediaId: null,
      status: 'DRAFT',
    });
    return this.detail(id);
  }

  async update(userId: string, id: string, body: DesignBody): Promise<MyDesignDetailDto> {
    await this.db.transaction(async (em) => {
      const design = await this.requireOwn(em, userId, id, true);
      await this.validate(body, design.id, em);
      await em.getRepository(DesignEntity).update({ id }, { ...this.fields(body), coverMediaId: body.coverMediaId ?? null });
      await this.backToDraft(em, design);
    });
    return this.detail(id);
  }

  async addMedia(userId: string, id: string, body: AddMediaBody): Promise<MyDesignDetailDto> {
    const [upload]: { purpose: string }[] = await this.db.query('SELECT purpose FROM uploads WHERE id = $1 AND user_id = $2', [
      body.uploadId,
      userId,
    ]);
    if (upload?.purpose !== 'DESIGN_RENDER' && upload?.purpose !== 'DESIGN_DRAWING') {
      throw new AppException('UPLOAD_NOT_USABLE', 'Tệp không phải ảnh render hoặc bản vẽ.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const kind = upload.purpose === 'DESIGN_RENDER' ? 'RENDER' : 'DRAWING';
    const [file] = await this.uploads.requireUsable(userId, [body.uploadId], upload.purpose);
    await this.db.transaction(async (em) => {
      const design = await this.requireOwn(em, userId, id, true);
      const [{ total, next }]: { total: number; next: number }[] = await em.query(
        `SELECT count(*)::int AS total, coalesce(max(position) + 1, 0)::int AS next FROM design_media WHERE design_id = $1 AND kind = $2`,
        [id, kind],
      );
      const limit = kind === 'RENDER' ? MAX_RENDERS : MAX_DRAWINGS;
      if (total >= limit) {
        throw new AppException(
          'TOO_MANY_FILES',
          kind === 'RENDER' ? `Tối đa ${MAX_RENDERS} ảnh render.` : `Tối đa ${MAX_DRAWINGS} bản vẽ.`,
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      await em.getRepository(DesignMediaEntity).insert({
        id: uuidv7(),
        designId: id,
        kind,
        title: body.title || null,
        storageKey: file.storageKey,
        displayKey: null,
        previewKeys: [],
        downloadKey: null,
        pageCount: null,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        width: file.width,
        height: file.height,
        position: next,
        processingStatus: 'PENDING',
        processingAttempts: 0,
        processedAt: null,
      });
      await em.query(`UPDATE uploads SET status = 'ATTACHED', attached_at = now() WHERE id = $1`, [file.id]);
      await this.backToDraft(em, design);
    });
    return this.detail(id);
  }

  async updateMedia(userId: string, id: string, mediaId: string, body: UpdateMediaBody): Promise<MyDesignDetailDto> {
    await this.db.transaction(async (em) => {
      const design = await this.requireOwn(em, userId, id, true);
      const result = await em.getRepository(DesignMediaEntity).update({ id: mediaId, designId: id }, { title: body.title || null });
      if (!result.affected) throw mediaNotFound();
      await this.backToDraft(em, design);
    });
    return this.detail(id);
  }

  async reorderMedia(userId: string, id: string, body: MediaOrderBody): Promise<MyDesignDetailDto> {
    await this.db.transaction(async (em) => {
      const design = await this.requireOwn(em, userId, id, true);
      const rows: { id: string; kind: string }[] = await em.query('SELECT id, kind FROM design_media WHERE design_id = $1', [id]);
      const kinds = new Set(rows.filter((row) => body.ids.includes(row.id)).map((row) => row.kind));
      const sameKind = rows.filter((row) => kinds.has(row.kind));
      if (kinds.size !== 1 || sameKind.length !== body.ids.length || new Set(body.ids).size !== body.ids.length) {
        throw new AppException('INVALID_ORDER', 'Danh sách sắp xếp phải gồm đủ ảnh render (hoặc đủ bản vẽ) của mẫu.', HttpStatus.UNPROCESSABLE_ENTITY);
      }
      await em.query(
        `UPDATE design_media m SET position = o.position - 1 FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, position)
         WHERE m.id = o.id AND m.design_id = $1`,
        [id, body.ids],
      );
      await this.backToDraft(em, design);
    });
    return this.detail(id);
  }

  async removeMedia(userId: string, id: string, mediaId: string): Promise<MyDesignDetailDto> {
    const removed = await this.db.transaction(async (em) => {
      const design = await this.requireOwn(em, userId, id, true);
      const media = await em.getRepository(DesignMediaEntity).findOneBy({ id: mediaId, designId: id });
      if (!media) throw mediaNotFound();
      await em.getRepository(DesignMediaEntity).delete({ id: mediaId });
      await em.query(`UPDATE uploads SET status = 'ORPHANED' WHERE storage_key = $1 AND user_id = $2`, [media.storageKey, userId]);
      await this.backToDraft(em, design);
      return media;
    });
    // Files made by the worker have no upload row; remove them now (the original goes with the orphans).
    const derived: [string, 'PUBLIC' | 'PRIVATE'][] = [
      ...(removed.displayKey ? [[removed.displayKey, 'PUBLIC'] as [string, 'PUBLIC']] : []),
      ...removed.previewKeys.map((key) => [key, 'PUBLIC'] as [string, 'PUBLIC']),
      ...(removed.downloadKey ? [[removed.downloadKey, 'PRIVATE'] as [string, 'PRIVATE']] : []),
    ];
    for (const [key, bucket] of derived) {
      await this.storage.delete(key, bucket).catch((error: unknown) => {
        this.logger.warn(`Could not delete ${bucket} file of removed media ${removed.id}: ${String(error)}`);
      });
    }
    return this.detail(id);
  }

  async replaceHotspots(userId: string, id: string, mediaId: string, body: HotspotsBody): Promise<MyDesignDetailDto> {
    if (body.hotspots.length > MAX_HOTSPOTS_PER_RENDER) {
      throw new AppException('TOO_MANY_HOTSPOTS', `Tối đa ${MAX_HOTSPOTS_PER_RENDER} điểm nội thất mỗi ảnh.`, HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const products = await this.products.cards(body.hotspots.map((h) => h.productId));
    const missing = body.hotspots.find((h) => !products.has(h.productId));
    if (missing) {
      throw new AppException('PRODUCT_NOT_FOUND', 'Có sản phẩm không còn trong danh mục nội thất.', HttpStatus.UNPROCESSABLE_ENTITY, {
        productId: missing.productId,
      });
    }
    await this.db.transaction(async (em) => {
      const design = await this.requireOwn(em, userId, id, true);
      const media = await em.getRepository(DesignMediaEntity).findOneBy({ id: mediaId, designId: id });
      if (!media) throw mediaNotFound();
      if (media.kind !== 'RENDER') {
        throw new AppException('NOT_A_RENDER', 'Chỉ gắn điểm nội thất trên ảnh render.', HttpStatus.UNPROCESSABLE_ENTITY);
      }
      await em.getRepository(DesignHotspotEntity).delete({ mediaId, kind: 'IMAGE_2D' });
      if (body.hotspots.length) {
        await em.getRepository(DesignHotspotEntity).insert(
          body.hotspots.map((h) => ({
            id: uuidv7(),
            designId: id,
            mediaId,
            productId: h.productId,
            kind: 'IMAGE_2D' as const,
            x: Math.round(h.x * 100_000) / 100_000,
            y: Math.round(h.y * 100_000) / 100_000,
            label: h.label || null,
          })),
        );
      }
      await this.backToDraft(em, design);
    });
    return this.detail(id);
  }

  async submit(userId: string, id: string): Promise<MyDesignDetailDto> {
    await this.db.transaction(async (em) => {
      const design = await this.requireOwn(em, userId, id, true);
      if (!ACTION_FROM.SUBMIT.includes(design.status)) {
        throw new AppException('INVALID_STATUS', 'Mẫu này đang chờ duyệt hoặc đã được duyệt.', HttpStatus.CONFLICT);
      }
      const media = await em.getRepository(DesignMediaEntity).findBy({ designId: id });
      const problems = submitProblems(design, media);
      if (problems.length) {
        throw new AppException('DESIGN_INCOMPLETE', problems[0].message, HttpStatus.UNPROCESSABLE_ENTITY, { problems });
      }
      await em.query(`UPDATE designs SET status = 'PENDING_REVIEW', submitted_at = now() WHERE id = $1`, [id]);
    });
    return this.detail(id);
  }

  /** Takes an approved design off the site without a new review later (nothing changed). */
  async hide(userId: string, id: string): Promise<MyDesignDetailDto> {
    return this.move(userId, id, 'HIDE', 'HIDDEN', 'Chỉ ẩn được mẫu đang hiển thị.');
  }

  async show(userId: string, id: string): Promise<MyDesignDetailDto> {
    return this.move(userId, id, 'SHOW', 'APPROVED', 'Chỉ hiện lại được mẫu đã ẩn.');
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.db.transaction(async (em) => {
      await this.requireOwn(em, userId, id, true);
      await em.query('UPDATE designs SET deleted_at = now() WHERE id = $1', [id]);
    });
  }

  /** Full editing view of one design (also the admin review view). */
  async detail(id: string): Promise<MyDesignDetailDto> {
    const design = await this.db.getRepository(DesignEntity).findOneBy({ id });
    if (!design) throw notFound();
    const [[summary], media, hotspots, designers] = await Promise.all([
      this.summaries([id]),
      this.db.getRepository(DesignMediaEntity).find({ where: { designId: id }, order: { kind: 'DESC', position: 'ASC', createdAt: 'ASC' } }),
      this.db.getRepository(DesignHotspotEntity).find({ where: { designId: id, kind: 'IMAGE_2D' }, order: { createdAt: 'ASC' } }),
      this.designs.designers([design.designerUserId]),
    ]);
    const products = await this.products.cards(hotspots.flatMap((h) => (h.productId ? [h.productId] : [])));
    return {
      ...summary,
      summary: design.summary,
      description: design.description,
      houseType: design.houseType,
      style: design.style,
      floors: design.floors,
      lotWidthM: design.lotWidthM,
      lotLengthM: design.lotLengthM,
      floorAreaM2: design.floorAreaM2,
      bedrooms: design.bedrooms,
      bathrooms: design.bathrooms,
      estCostMin: design.estCostMin,
      estCostMax: design.estCostMax,
      coverMediaId: design.coverMediaId,
      submittedAt: design.submittedAt?.toISOString() ?? null,
      reviewedAt: design.reviewedAt?.toISOString() ?? null,
      media: media.map((m) => ({
        id: m.id,
        kind: m.kind,
        title: m.title,
        mimeType: m.mimeType,
        sizeBytes: m.sizeBytes,
        url: m.kind === 'RENDER' ? this.media.url(m.displayKey ?? m.storageKey) : null,
        width: m.width,
        height: m.height,
        pageCount: m.pageCount,
        previewUrls: m.previewKeys.map((key) => this.media.url(key)!),
        processingStatus: m.processingStatus,
        processingLabel: PROCESSING_LABELS[m.processingStatus],
        hotspots: hotspots
          .filter((h) => h.mediaId === m.id)
          .map((h) => ({ id: h.id, x: h.x!, y: h.y!, label: h.label, product: (h.productId && products.get(h.productId)) || null })),
      })),
      submitProblems: design.status === 'DRAFT' || design.status === 'REJECTED' ? submitProblems(design, media) : [],
      editUnpublishes: editUnpublishes(design.status),
      actions: designerActions(design.status),
      designer: designers.get(design.designerUserId)!,
    };
  }

  async summaries(ids: string[]): Promise<MyDesignSummaryDto[]> {
    if (ids.length === 0) return [];
    const rows: (MyDesignSummaryDto & { cover_key: string | null; public_id: string; slug: string; updated_at: Date; review_note: string | null; status: DesignStatus })[] =
      await this.db.query(
        `SELECT d.id, d.public_id, d.slug, d.title, d.status, d.review_note, d.updated_at,
           (SELECT coalesce(m.display_key, m.storage_key) FROM design_media m WHERE m.design_id = d.id AND m.kind = 'RENDER'
             ORDER BY (m.id = d.cover_media_id) DESC, m.position, m.created_at LIMIT 1) AS cover_key,
           (SELECT count(*)::int FROM design_media m WHERE m.design_id = d.id AND m.kind = 'RENDER') AS "renderCount",
           (SELECT count(*)::int FROM design_media m WHERE m.design_id = d.id AND m.kind = 'DRAWING') AS "drawingCount",
           (SELECT count(*)::int FROM design_downloads dl WHERE dl.design_id = d.id) AS "downloadCount"
         FROM designs d WHERE d.id = ANY($1)`,
        [ids],
      );
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => {
      const row = byId.get(id);
      if (!row) return [];
      const publicId = Number(row.public_id);
      return [
        {
          id: row.id,
          publicId,
          path: designPath({ slug: row.slug, publicId }),
          title: row.title,
          coverUrl: this.media.url(row.cover_key),
          status: row.status,
          statusLabel: STATUS_LABELS[row.status],
          reviewNote: row.review_note,
          renderCount: row.renderCount,
          drawingCount: row.drawingCount,
          downloadCount: row.downloadCount,
          updatedAt: row.updated_at.toISOString(),
        },
      ];
    });
  }

  private async move(userId: string, id: string, action: DesignerAction, to: DesignStatus, message: string): Promise<MyDesignDetailDto> {
    await this.db.transaction(async (em) => {
      const design = await this.requireOwn(em, userId, id, true);
      if (!ACTION_FROM[action].includes(design.status)) throw new AppException('INVALID_STATUS', message, HttpStatus.CONFLICT);
      await em.query('UPDATE designs SET status = $2 WHERE id = $1', [id, to]);
    });
    return this.detail(id);
  }

  /** Any content change: back to draft, so it is reviewed again before the public sees it (Q23). */
  private async backToDraft(em: EntityManager, design: DesignEntity): Promise<void> {
    if (design.status === STATUS_AFTER_EDIT) {
      await em.query('UPDATE designs SET updated_at = now() WHERE id = $1', [design.id]);
      return;
    }
    await em.query('UPDATE designs SET status = $2, submitted_at = NULL WHERE id = $1', [design.id, STATUS_AFTER_EDIT]);
  }

  private async requireOwn(em: EntityManager, userId: string, id: string, lock = false): Promise<DesignEntity> {
    const design = await em.getRepository(DesignEntity).findOne({
      where: { id, designerUserId: userId },
      lock: lock ? { mode: 'pessimistic_write' } : undefined,
    });
    if (!design || design.deletedAt) throw notFound();
    return design;
  }

  private fields(body: DesignBody) {
    return {
      title: body.title,
      slug: slugify(body.title) || 'mau-nha',
      summary: body.summary || null,
      description: body.description,
      houseType: body.houseType,
      style: body.style || null,
      floors: body.floors,
      lotWidthM: body.lotWidthM ?? null,
      lotLengthM: body.lotLengthM ?? null,
      floorAreaM2: body.floorAreaM2 ?? null,
      bedrooms: body.bedrooms ?? null,
      bathrooms: body.bathrooms ?? null,
      estCostMin: body.estCostMin ?? null,
      estCostMax: body.estCostMax ?? null,
    };
  }

  private async validate(body: DesignBody, designId: string | null, em: EntityManager = this.db.manager): Promise<void> {
    const snapshot = await this.catalog.get();
    const fields: { field: string; message: string }[] = [];
    if (!snapshot.designHouseTypes.some((t) => t.code === body.houseType)) fields.push({ field: 'houseType', message: 'Kiểu nhà không hợp lệ.' });
    if (body.style && !snapshot.designStyles.some((s) => s.code === body.style)) fields.push({ field: 'style', message: 'Phong cách không hợp lệ.' });
    if (body.estCostMin != null && body.estCostMax != null && body.estCostMax < body.estCostMin) {
      fields.push({ field: 'estCostMax', message: 'Chi phí tối đa phải lớn hơn hoặc bằng chi phí tối thiểu.' });
    }
    if (body.coverMediaId) {
      const [cover]: unknown[] = designId
        ? await em.query(`SELECT 1 FROM design_media WHERE id = $1 AND design_id = $2 AND kind = 'RENDER'`, [body.coverMediaId, designId])
        : [];
      if (!cover) fields.push({ field: 'coverMediaId', message: 'Ảnh bìa phải là một ảnh render của mẫu.' });
    }
    if (fields.length) {
      throw new AppException('VALIDATION_ERROR', fields[0].message, HttpStatus.BAD_REQUEST, { fields });
    }
  }
}
