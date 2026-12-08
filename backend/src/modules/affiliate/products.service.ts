import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import type { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import { AdminAuditService } from '../admin/admin-audit.service.js';
import type { PageMetaDto } from '../posts/dto/post.dto.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { MERCHANT_LABELS, type Merchant } from './affiliate.labels.js';
import type {
  AdminProductDto,
  AdminProductQuery,
  ProductBody,
  ProductCardDto,
  ProductSearchQuery,
} from './dto/product.dto.js';

interface ProductRow {
  id: string;
  name: string;
  brand: string | null;
  description: string | null;
  category: string;
  category_label: string;
  image_key: string | null;
  ref_price: string | null;
  price_checked_at: Date | null;
  status: string;
  updated_at: Date;
}

interface LinkRow {
  id: string;
  product_id: string;
  merchant: Merchant;
  affiliate_url: string;
  original_url: string | null;
  is_primary: boolean;
  status: string;
  last_checked_at: Date | null;
}

const PRODUCT_COLUMNS = `p.id, p.name, p.brand, p.description, p.category, c.label AS category_label, p.image_key,
  p.ref_price, p.price_checked_at, p.status, p.updated_at`;

export const productNotFound = () =>
  new AppException('PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm nội thất.', HttpStatus.NOT_FOUND);

/** Furniture catalogue (UC-AFF-01). One product is reused by many designs. */
@Injectable()
export class ProductsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly media: MediaUrlService,
    private readonly uploads: UploadsService,
    private readonly audit: AdminAuditService,
  ) {}

  /** Public cards of ACTIVE products with their usable links (primary first). */
  async cards(ids: string[], em: EntityManager = this.db.manager): Promise<Map<string, ProductCardDto>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows: ProductRow[] = await em.query(
      `SELECT ${PRODUCT_COLUMNS} FROM furniture_products p JOIN furniture_categories c ON c.code = p.category
       WHERE p.id = ANY($1) AND p.status = 'ACTIVE'`,
      [unique],
    );
    const links = await this.links(rows.map((row) => row.id), true, em);
    return new Map(rows.map((row) => [row.id, this.card(row, links.get(row.id) ?? [])]));
  }

  /** Product picker of the furniture point editor (designers). */
  async search(query: ProductSearchQuery): Promise<{ data: ProductCardDto[]; meta: PageMetaDto }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { where, params } = this.filters({ q: query.q, category: query.category, status: 'ACTIVE' });
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT ${PRODUCT_COLUMNS} FROM furniture_products p JOIN furniture_categories c ON c.code = p.category
         WHERE ${where} ORDER BY p.name, p.id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, (page - 1) * pageSize],
      ) as Promise<ProductRow[]>,
      this.db.query(
        `SELECT count(*)::int AS total FROM furniture_products p WHERE ${where}`,
        params,
      ) as Promise<{ total: number }[]>,
    ]);
    const links = await this.links(rows.map((row) => row.id), true);
    return { data: rows.map((row) => this.card(row, links.get(row.id) ?? [])), meta: { page, pageSize, total } };
  }

  async adminList(query: AdminProductQuery): Promise<{ data: AdminProductDto[]; meta: PageMetaDto }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { where, params } = this.filters(query);
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT ${PRODUCT_COLUMNS} FROM furniture_products p JOIN furniture_categories c ON c.code = p.category
         WHERE ${where} ORDER BY p.updated_at DESC, p.id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, (page - 1) * pageSize],
      ) as Promise<ProductRow[]>,
      this.db.query(`SELECT count(*)::int AS total FROM furniture_products p WHERE ${where}`, params) as Promise<
        { total: number }[]
      >,
    ]);
    return { data: await this.adminDtos(rows), meta: { page, pageSize, total } };
  }

  async adminGet(id: string, em: EntityManager = this.db.manager): Promise<AdminProductDto> {
    const [row]: ProductRow[] = await em.query(
      `SELECT ${PRODUCT_COLUMNS} FROM furniture_products p JOIN furniture_categories c ON c.code = p.category WHERE p.id = $1`,
      [id],
    );
    if (!row) throw productNotFound();
    return (await this.adminDtos([row], em))[0];
  }

  async create(actorId: string, body: ProductBody): Promise<AdminProductDto> {
    return this.save(actorId, uuidv7(), body, true);
  }

  async update(actorId: string, id: string, body: ProductBody): Promise<AdminProductDto> {
    return this.save(actorId, id, body, false);
  }

  private async save(actorId: string, id: string, body: ProductBody, isNew: boolean): Promise<AdminProductDto> {
    const primaries = body.links.filter((link) => link.isPrimary).length;
    if (body.links.length > 0 && primaries !== 1) {
      throw new AppException('PRIMARY_LINK_REQUIRED', 'Chọn đúng một link chính cho sản phẩm.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const [category]: unknown[] = await this.db.query(
      'SELECT 1 FROM furniture_categories WHERE code = $1 AND is_active',
      [body.category],
    );
    if (!category) {
      throw new AppException('VALIDATION_ERROR', 'Loại nội thất không hợp lệ.', HttpStatus.BAD_REQUEST, {
        fields: [{ field: 'category', message: 'Loại nội thất không hợp lệ.' }],
      });
    }
    const image = body.imageUploadId
      ? (await this.uploads.requireUsable(actorId, [body.imageUploadId], 'PRODUCT_IMAGE'))[0]
      : null;

    return this.db.transaction(async (em) => {
      const before = isNew ? undefined : await this.adminGet(id, em);
      if (!isNew) await em.query('SELECT 1 FROM furniture_products WHERE id = $1 FOR UPDATE', [id]);
      const priceChanged = isNew ? body.refPrice != null : before!.refPrice !== (body.refPrice ?? null);
      if (isNew) {
        await em.query(
          `INSERT INTO furniture_products (id, name, category, brand, description, image_key, ref_price, price_checked_at, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $7::bigint IS NULL THEN NULL ELSE now() END, $8)`,
          [id, body.name.trim(), body.category, body.brand?.trim() || null, body.description?.trim() || null,
            image?.storageKey ?? null, body.refPrice ?? null, body.status ?? 'ACTIVE'],
        );
      } else {
        await em.query(
          `UPDATE furniture_products SET name = $2, category = $3, brand = $4, description = $5,
             image_key = COALESCE($6, image_key), ref_price = $7,
             price_checked_at = CASE WHEN $8 THEN now() ELSE price_checked_at END, status = $9
           WHERE id = $1`,
          [id, body.name.trim(), body.category, body.brand?.trim() || null, body.description?.trim() || null,
            image?.storageKey ?? null, body.refPrice ?? null, priceChanged, body.status ?? before!.status],
        );
      }
      if (image) {
        await em.query(`UPDATE uploads SET status = 'ATTACHED', attached_at = now() WHERE id = $1`, [image.id]);
      }
      // Links keep their ID when the URL stays, so click history stays attached.
      const existing: LinkRow[] = await em.query('SELECT * FROM product_links WHERE product_id = $1', [id]);
      const byKey = new Map(existing.map((link) => [`${link.merchant}|${link.affiliate_url}`, link]));
      const kept = new Set<string>();
      await em.query('UPDATE product_links SET is_primary = false WHERE product_id = $1', [id]);
      for (const link of body.links) {
        const match = byKey.get(`${link.merchant}|${link.affiliateUrl}`);
        if (match && !kept.has(match.id)) {
          kept.add(match.id);
          await em.query('UPDATE product_links SET original_url = $2, is_primary = $3 WHERE id = $1', [
            match.id, link.originalUrl ?? null, link.isPrimary,
          ]);
        } else {
          await em.query(
            `INSERT INTO product_links (id, product_id, merchant, affiliate_url, original_url, is_primary) VALUES ($1, $2, $3, $4, $5, $6)`,
            [uuidv7(), id, link.merchant, link.affiliateUrl, link.originalUrl ?? null, link.isPrimary],
          );
        }
      }
      const removed = existing.filter((link) => !kept.has(link.id)).map((link) => link.id);
      if (removed.length) {
        // Clicked links stay for the click history; they are marked broken instead.
        await em.query(
          `DELETE FROM product_links l WHERE l.id = ANY($1) AND NOT EXISTS (SELECT 1 FROM affiliate_clicks a WHERE a.link_id = l.id)`,
          [removed],
        );
        await em.query(`UPDATE product_links SET status = 'BROKEN', is_primary = false WHERE id = ANY($1)`, [removed]);
      }
      const after = await this.adminGet(id, em);
      await this.audit.log(em, {
        actorUserId: actorId,
        action: isNew ? 'PRODUCT_CREATE' : 'PRODUCT_UPDATE',
        targetType: 'FURNITURE_PRODUCT',
        targetId: id,
        before,
        after,
      });
      return after;
    });
  }

  private filters(query: { q?: string; category?: string; status?: string }): { where: string; params: unknown[] } {
    const clauses = ['true'];
    const params: unknown[] = [];
    if (query.q?.trim()) {
      params.push(`%${query.q.trim()}%`);
      clauses.push(`(f_search_text(p.name) ILIKE f_search_text($${params.length}) OR f_search_text(coalesce(p.brand, '')) ILIKE f_search_text($${params.length}))`);
    }
    if (query.category) {
      params.push(query.category);
      clauses.push(`p.category = $${params.length}`);
    }
    if (query.status) {
      params.push(query.status);
      clauses.push(`p.status = $${params.length}`);
    }
    return { where: clauses.join(' AND '), params };
  }

  private async links(productIds: string[], usableOnly: boolean, em: EntityManager = this.db.manager): Promise<Map<string, LinkRow[]>> {
    if (productIds.length === 0) return new Map();
    const rows: LinkRow[] = await em.query(
      `SELECT * FROM product_links WHERE product_id = ANY($1) ${usableOnly ? `AND status = 'OK'` : ''}
       ORDER BY is_primary DESC, created_at, id`,
      [productIds],
    );
    const map = new Map<string, LinkRow[]>();
    for (const row of rows) map.set(row.product_id, [...(map.get(row.product_id) ?? []), row]);
    return map;
  }

  private card(row: ProductRow, links: LinkRow[]): ProductCardDto {
    return {
      id: row.id,
      name: row.name,
      brand: row.brand,
      category: { code: row.category, label: row.category_label },
      imageUrl: this.media.url(row.image_key),
      refPrice: row.ref_price === null ? null : Number(row.ref_price),
      priceCheckedAt: row.price_checked_at?.toISOString() ?? null,
      links: links.map((link) => ({
        id: link.id,
        merchant: link.merchant,
        merchantLabel: MERCHANT_LABELS[link.merchant],
        isPrimary: link.is_primary,
      })),
    };
  }

  private async adminDtos(rows: ProductRow[], em: EntityManager = this.db.manager): Promise<AdminProductDto[]> {
    const ids = rows.map((row) => row.id);
    const [links, counts] = await Promise.all([
      this.links(ids, false, em),
      ids.length
        ? (em.query(
            'SELECT product_id, count(*)::int AS total FROM design_hotspots WHERE product_id = ANY($1) GROUP BY product_id',
            [ids],
          ) as Promise<{ product_id: string; total: number }[]>)
        : Promise.resolve([]),
    ]);
    const countById = new Map(counts.map((row) => [row.product_id, row.total]));
    return rows.map((row) => {
      const card = this.card(row, links.get(row.id) ?? []);
      return {
        ...card,
        description: row.description,
        status: row.status,
        hotspotCount: countById.get(row.id) ?? 0,
        updatedAt: row.updated_at.toISOString(),
        links: (links.get(row.id) ?? []).map((link) => ({
          id: link.id,
          merchant: link.merchant,
          merchantLabel: MERCHANT_LABELS[link.merchant],
          isPrimary: link.is_primary,
          affiliateUrl: link.affiliate_url,
          originalUrl: link.original_url,
          status: link.status,
          lastCheckedAt: link.last_checked_at?.toISOString() ?? null,
        })),
      };
    });
  }
}
