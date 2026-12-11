import { ownerActive } from '../../common/owner-active.js';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import { ProductsService } from '../affiliate/products.service.js';
import type { ProductCardDto } from '../affiliate/dto/product.dto.js';
import { CatalogService, type CatalogSnapshot } from '../catalog/catalog.service.js';
import { ObjectStorageService } from '../uploads/object-storage.service.js';
import {
  DesignEntity,
  DesignHotspotEntity,
  DesignMediaEntity,
  designPath,
  designerPath,
} from './design.entities.js';
import {
  DOWNLOAD_LINK_TTL_SECONDS,
  LOT_LENGTH_TOLERANCE_M,
  LOT_WIDTH_TOLERANCE_M,
  parseLot,
} from './design-rules.js';
import type {
  DesignDetailDto,
  DesignDownloadDto,
  DesignSearchQuery,
  DesignSummaryDto,
  DesignerSummaryDto,
} from './dto/design.dto.js';

const MAX_FAVORITES = 500;

export const designNotFound = () => new AppException('DESIGN_NOT_FOUND', 'Không tìm thấy mẫu nhà.', HttpStatus.NOT_FOUND);

/** Visible to the public: approved, not deleted (Q23). */
const VISIBLE = `d.status = 'APPROVED' AND d.deleted_at IS NULL AND ${ownerActive('d.designer_user_id')}`;

interface DesignerRow {
  user_id: string;
  public_id: string;
  slug: string;
  display_name: string;
  avatar_key: string | null;
}

/** Public reads of designs (UC-DESIGN-01, 02, 09, 11). */
@Injectable()
export class DesignsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly catalog: CatalogService,
    private readonly media: MediaUrlService,
    private readonly products: ProductsService,
    private readonly storage: ObjectStorageService,
  ) {}

  async search(query: DesignSearchQuery) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 24;
    const params: unknown[] = [];
    const where = [VISIBLE];
    const add = (sql: (n: string) => string, value: unknown) => {
      params.push(value);
      where.push(sql(`$${params.length}`));
    };
    if (query.houseType) add((n) => `d.house_type = ${n}`, query.houseType);
    if (query.style) add((n) => `d.style = ${n}`, query.style);
    if (query.floors) add((n) => `d.floors = ${n}`, query.floors);
    if (query.bedrooms) add((n) => `d.bedrooms >= ${n}`, query.bedrooms);
    if (query.costMax !== undefined) add((n) => `coalesce(d.est_cost_min, d.est_cost_max) <= ${n}`, query.costMax);
    if (query.designer) add((n) => `d.designer_user_id = (SELECT user_id FROM professional_profiles WHERE public_id = ${n})`, query.designer);
    if (query.q?.trim()) add((n) => `d.search_vector @@ plainto_tsquery('simple', f_search_text(${n}))`, query.q.trim());
    const lot = query.lot ? parseLot(query.lot) : null;
    if (lot) {
      add((n) => `d.lot_width_m BETWEEN ${n}::numeric - ${LOT_WIDTH_TOLERANCE_M} AND ${n}::numeric + ${LOT_WIDTH_TOLERANCE_M}`, lot.width);
      add((n) => `d.lot_length_m BETWEEN ${n}::numeric - ${LOT_LENGTH_TOLERANCE_M} AND ${n}::numeric + ${LOT_LENGTH_TOLERANCE_M}`, lot.length);
    }
    const order =
      query.sort === 'popular'
        ? `(SELECT count(*) FROM design_downloads dl WHERE dl.design_id = d.id) DESC, d.published_at DESC, d.id`
        : `d.published_at DESC, d.id`;
    const sqlWhere = where.join(' AND ');
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT d.id FROM designs d WHERE ${sqlWhere} ORDER BY ${order} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, (page - 1) * pageSize],
      ) as Promise<{ id: string }[]>,
      this.db.query(`SELECT count(*)::int AS total FROM designs d WHERE ${sqlWhere}`, params) as Promise<{ total: number }[]>,
    ]);
    return { data: await this.summaries(rows.map((row) => row.id)), meta: { page, pageSize, total } };
  }

  /** Public summaries in the order of `ids` (skips designs no longer visible). */
  async summaries(ids: string[]): Promise<DesignSummaryDto[]> {
    if (ids.length === 0) return [];
    const [designs, snapshot] = await Promise.all([
      this.db.getRepository(DesignEntity).createQueryBuilder('d').where('d.id IN (:...ids)', { ids }).andWhere(VISIBLE).getMany(),
      this.catalog.get(),
    ]);
    const live = designs;
    const [covers, designers] = await Promise.all([this.covers(live), this.designers(live.map((d) => d.designerUserId))]);
    const byId = new Map(live.map((d) => [d.id, d]));
    return ids.flatMap((id) => {
      const design = byId.get(id);
      return design ? [this.summary(design, snapshot, covers.get(design.id) ?? null, designers.get(design.designerUserId)!)] : [];
    });
  }

  async detail(publicId: number): Promise<DesignDetailDto> {
    const design = await this.findVisible(publicId);
    const [snapshot, media, hotspots, designers] = await Promise.all([
      this.catalog.get(),
      this.db.getRepository(DesignMediaEntity).find({
        where: { designId: design.id, processingStatus: 'READY' },
        order: { position: 'ASC', createdAt: 'ASC' },
      }),
      this.db.getRepository(DesignHotspotEntity).find({ where: { designId: design.id, kind: 'IMAGE_2D' }, order: { createdAt: 'ASC' } }),
      this.designers([design.designerUserId]),
    ]);
    const products = await this.products.cards(hotspots.flatMap((h) => (h.productId ? [h.productId] : [])));
    const renders = media.filter((m) => m.kind === 'RENDER');
    const drawings = media.filter((m) => m.kind === 'DRAWING');
    const cover = renders.find((m) => m.id === design.coverMediaId) ?? renders[0] ?? null;
    const shown = new Map<string, ProductCardDto>();
    return {
      ...this.summary(design, snapshot, cover ? this.media.url(cover.displayKey) : null, designers.get(design.designerUserId)!),
      summary: design.summary,
      description: design.description,
      renders: renders.map((render) => ({
        id: render.id,
        title: render.title,
        url: this.media.url(render.displayKey)!,
        width: render.width,
        height: render.height,
        hotspots: hotspots
          .filter((h) => h.mediaId === render.id && h.productId && products.has(h.productId))
          .map((h) => {
            const product = products.get(h.productId!)!;
            shown.set(product.id, product);
            return { id: h.id, x: h.x!, y: h.y!, label: h.label, product };
          }),
      })),
      drawings: drawings.map((drawing) => ({
        id: drawing.id,
        title: drawing.title,
        pageCount: drawing.pageCount,
        previewUrls: drawing.previewKeys.map((key) => this.media.url(key)!),
      })),
      drawingFileCount: drawings.length,
      drawingTotalBytes: drawings.reduce((sum, d) => sum + (d.sizeBytes ?? 0), 0),
      products: [...shown.values()],
      updatedAt: design.updatedAt.toISOString(),
    };
  }

  /**
   * Signed links to every drawing of an approved design (UC-DESIGN-11): free, signed-in
   * users only, each download recorded. The files carry the source stamp (worker).
   */
  async downloads(userId: string, publicId: number): Promise<DesignDownloadDto[]> {
    const design = await this.findVisible(publicId);
    const drawings = await this.db.getRepository(DesignMediaEntity).find({
      where: { designId: design.id, kind: 'DRAWING', processingStatus: 'READY' },
      order: { position: 'ASC', createdAt: 'ASC' },
    });
    if (drawings.length === 0) {
      throw new AppException('NO_DRAWINGS', 'Mẫu này chưa có bản vẽ để tải.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const expiresAt = new Date(Date.now() + DOWNLOAD_LINK_TTL_SECONDS * 1000).toISOString();
    const links = await Promise.all(
      drawings.map(async (drawing, index) => {
        const extension = drawing.downloadKey!.split('.').pop();
        const title = drawing.title ?? `Bản vẽ ${index + 1}`;
        const fileName = `${design.slug}-md${design.publicId}-${index + 1}.${extension}`;
        return {
          title,
          fileName,
          url: await this.storage.presignGet(drawing.downloadKey!, fileName, DOWNLOAD_LINK_TTL_SECONDS),
          sizeBytes: drawing.sizeBytes,
          expiresAt,
        };
      }),
    );
    await this.db.query(
      `INSERT INTO design_downloads (design_id, media_id, user_id, platform) SELECT $1, unnest($2::uuid[]), $3, 'WEB'`,
      [design.id, drawings.map((d) => d.id), userId],
    );
    return links;
  }

  async addFavorite(userId: string, publicId: number): Promise<void> {
    const design = await this.findVisible(publicId);
    const [{ total }]: { total: number }[] = await this.db.query(
      'SELECT count(*)::int AS total FROM design_favorites WHERE user_id = $1',
      [userId],
    );
    if (total >= MAX_FAVORITES) {
      throw new AppException('FAVORITES_FULL', `Bạn chỉ lưu được tối đa ${MAX_FAVORITES} mẫu.`, HttpStatus.UNPROCESSABLE_ENTITY);
    }
    await this.db.query('INSERT INTO design_favorites (user_id, design_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
      userId,
      design.id,
    ]);
  }

  async removeFavorite(userId: string, publicId: number): Promise<void> {
    await this.db.query(
      'DELETE FROM design_favorites f USING designs d WHERE f.design_id = d.id AND f.user_id = $1 AND d.public_id = $2',
      [userId, publicId],
    );
  }

  async favoriteIds(userId: string): Promise<number[]> {
    const rows: { public_id: string }[] = await this.db.query(
      `SELECT d.public_id FROM design_favorites f JOIN designs d ON d.id = f.design_id WHERE f.user_id = $1 AND d.deleted_at IS NULL`,
      [userId],
    );
    return rows.map((row) => Number(row.public_id));
  }

  /** Saved designs still visible, most recently saved first. */
  async favorites(userId: string, page: number, pageSize: number) {
    const visible = `f.user_id = $1 AND ${VISIBLE}`;
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT d.id FROM design_favorites f JOIN designs d ON d.id = f.design_id WHERE ${visible}
         ORDER BY f.created_at DESC, d.id LIMIT $2 OFFSET $3`,
        [userId, pageSize, (page - 1) * pageSize],
      ) as Promise<{ id: string }[]>,
      this.db.query(`SELECT count(*)::int AS total FROM design_favorites f JOIN designs d ON d.id = f.design_id WHERE ${visible}`, [
        userId,
      ]) as Promise<{ total: number }[]>,
    ]);
    return { data: await this.summaries(rows.map((row) => row.id)), meta: { page, pageSize, total } };
  }

  async findVisible(publicId: number): Promise<DesignEntity> {
    const design = await this.db
      .getRepository(DesignEntity)
      .createQueryBuilder('d')
      .where('d.public_id = :publicId', { publicId })
      .andWhere(VISIBLE)
      .getOne();
    if (!design) throw designNotFound();
    return design;
  }

  /** Approved, not deleted, and its designer's account is active. */
  async isVisible(publicId: number): Promise<boolean> {
    const rows: unknown[] = await this.db.query(`SELECT 1 FROM designs d WHERE d.public_id = $1 AND ${VISIBLE}`, [publicId]);
    return rows.length > 0;
  }

  /** For the URL resolver: the design whatever its state, or null. */
  findAny(publicId: number): Promise<DesignEntity | null> {
    return this.db.getRepository(DesignEntity).findOneBy({ publicId });
  }

  /** Approved designs for the sitemap. */
  async sitemap(): Promise<{ slug: string; publicId: number; updatedAt: Date }[]> {
    const rows: { slug: string; public_id: string; updated_at: Date }[] = await this.db.query(
      `SELECT d.slug, d.public_id, d.updated_at FROM designs d WHERE ${VISIBLE} ORDER BY d.public_id`,
    );
    return rows.map((row) => ({ slug: row.slug, publicId: Number(row.public_id), updatedAt: row.updated_at }));
  }

  /** Approved designs per house type and style, for the listing sitemap. */
  async listingCounts(): Promise<{ houseType: string; style: string | null; total: number; last: Date }[]> {
    const rows: { house_type: string; style: string | null; total: number; last: Date }[] = await this.db.query(
      `SELECT d.house_type, d.style, count(*)::int AS total, max(d.published_at) AS last FROM designs d WHERE ${VISIBLE}
       GROUP BY d.house_type, d.style`,
    );
    return rows.map((row) => ({ houseType: row.house_type, style: row.style, total: row.total, last: row.last }));
  }

  async designers(userIds: string[]): Promise<Map<string, DesignerSummaryDto>> {
    const unique = [...new Set(userIds)];
    if (unique.length === 0) return new Map();
    const rows: DesignerRow[] = await this.db.query(
      `SELECT pp.user_id, pp.public_id, pp.slug, pp.display_name, coalesce(pp.avatar_key, u.avatar_key) AS avatar_key
       FROM professional_profiles pp JOIN users u ON u.id = pp.user_id WHERE pp.user_id = ANY($1)`,
      [unique],
    );
    const found = new Map(
      rows.map((row) => {
        const publicId = Number(row.public_id);
        return [
          row.user_id,
          {
            publicId,
            path: designerPath({ slug: row.slug, publicId }),
            displayName: row.display_name,
            avatarUrl: this.media.url(row.avatar_key),
          },
        ];
      }),
    );
    // A designer always has a profile (granted with the role); keep the page working if not.
    for (const id of unique) {
      if (!found.has(id)) found.set(id, { publicId: 0, path: '/mau-nha', displayName: 'Nhà thiết kế', avatarUrl: null });
    }
    return found;
  }

  private async covers(designs: DesignEntity[]): Promise<Map<string, string | null>> {
    if (designs.length === 0) return new Map();
    const rows: { design_id: string; display_key: string }[] = await this.db.query(
      `SELECT DISTINCT ON (m.design_id) m.design_id, m.display_key FROM design_media m
       JOIN designs d ON d.id = m.design_id
       WHERE m.design_id = ANY($1) AND m.kind = 'RENDER' AND m.processing_status = 'READY'
       ORDER BY m.design_id, (m.id = d.cover_media_id) DESC, m.position, m.created_at`,
      [designs.map((d) => d.id)],
    );
    return new Map(rows.map((row) => [row.design_id, this.media.url(row.display_key)]));
  }

  private summary(
    design: DesignEntity,
    snapshot: CatalogSnapshot,
    coverUrl: string | null,
    designer: DesignerSummaryDto,
  ): DesignSummaryDto {
    const houseType = snapshot.designHouseTypeByCode.get(design.houseType);
    const style = design.style ? snapshot.designStyleByCode.get(design.style) : undefined;
    return {
      publicId: design.publicId,
      path: designPath(design),
      title: design.title,
      coverUrl,
      houseType: { code: design.houseType, label: houseType?.label ?? design.houseType },
      style: design.style ? { code: design.style, label: style?.label ?? design.style } : null,
      floors: design.floors,
      lotWidthM: design.lotWidthM,
      lotLengthM: design.lotLengthM,
      floorAreaM2: design.floorAreaM2,
      bedrooms: design.bedrooms,
      bathrooms: design.bathrooms,
      estCostMin: design.estCostMin,
      estCostMax: design.estCostMax,
      designer,
      publishedAt: (design.publishedAt ?? design.createdAt).toISOString(),
    };
  }
}
