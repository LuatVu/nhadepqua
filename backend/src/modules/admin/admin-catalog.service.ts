import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { slugify } from '../../common/slug.js';
import { CatalogService, type CatalogSnapshot } from '../catalog/catalog.service.js';
import { buildDesignListingLookup, designListingSlug } from '../seo/design-listing.js';
import { ListingSlugCollisionError, buildListingLookup, listingSlug } from '../seo/listing-lookup.js';
import { AdminAuditService } from './admin-audit.service.js';
import type { CatalogItemDto, CatalogKind, CreateCatalogItemBody, UpdateCatalogItemBody } from './dto/admin-content.dto.js';

interface KindSpec {
  table: string;
  hasSlug: boolean;
  /** Rows using an entry (not deleted) */
  usageSql: string;
}

const KINDS: Record<CatalogKind, KindSpec> = {
  'property-types': {
    table: 'property_types',
    hasSlug: true,
    usageSql: 'SELECT property_type AS code, count(*)::int AS n FROM posts WHERE deleted_at IS NULL GROUP BY 1',
  },
  'house-types': {
    table: 'design_house_types',
    hasSlug: true,
    usageSql: 'SELECT house_type AS code, count(*)::int AS n FROM designs WHERE deleted_at IS NULL GROUP BY 1',
  },
  'design-styles': {
    table: 'design_styles',
    hasSlug: true,
    usageSql: 'SELECT style AS code, count(*)::int AS n FROM designs WHERE deleted_at IS NULL AND style IS NOT NULL GROUP BY 1',
  },
  'furniture-categories': {
    table: 'furniture_categories',
    hasSlug: false,
    usageSql: 'SELECT category AS code, count(*)::int AS n FROM furniture_products GROUP BY 1',
  },
};

interface ItemRow {
  code: string;
  label: string;
  slug?: string;
  sort_order: number;
  is_active: boolean;
}

const conflict = (code: string, message: string) => new AppException(code, message, HttpStatus.CONFLICT);
const notFound = () => new AppException('CATALOG_ITEM_NOT_FOUND', 'Không tìm thấy mục danh mục.', HttpStatus.NOT_FOUND);

/**
 * Admin-managed catalogs (UC-ADMIN-08, D3, A13): add, rename, reorder, turn on/off.
 * Slugs are in public URLs, so they are fixed once created and checked against every
 * listing URL before saving; entries in use are turned off, never deleted.
 */
@Injectable()
export class AdminCatalogService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly catalog: CatalogService,
    private readonly audit: AdminAuditService,
  ) {}

  async list(kind: CatalogKind): Promise<CatalogItemDto[]> {
    const spec = KINDS[kind];
    const [rows, usage, snapshot] = await Promise.all([
      this.db.query(`SELECT * FROM ${spec.table} ORDER BY sort_order, code`) as Promise<ItemRow[]>,
      this.db.query(spec.usageSql) as Promise<{ code: string; n: number }[]>,
      this.catalog.get(),
    ]);
    const used = new Map(usage.map((u) => [u.code, u.n]));
    return rows.map((row) => ({
      code: row.code,
      label: row.label,
      slug: spec.hasSlug ? (row.slug ?? null) : null,
      path: this.path(kind, row.code, snapshot),
      sortOrder: row.sort_order,
      isActive: row.is_active,
      usage: used.get(row.code) ?? 0,
    }));
  }

  async create(actorId: string, kind: CatalogKind, body: CreateCatalogItemBody): Promise<CatalogItemDto[]> {
    const spec = KINDS[kind];
    const label = body.label.trim();
    const code = body.code ?? codeFrom(label);
    const slug = spec.hasSlug ? (body.slug ?? slugify(label, 60)) : null;
    if (spec.hasSlug && !slug) throw new AppException('VALIDATION_ERROR', 'Không tạo được đường dẫn từ tên này.', HttpStatus.BAD_REQUEST);
    await this.db.transaction(async (em) => {
      await em.query(`LOCK TABLE ${spec.table} IN SHARE ROW EXCLUSIVE MODE`);
      const [taken]: unknown[] = await em.query(`SELECT 1 FROM ${spec.table} WHERE code = $1`, [code]);
      if (taken) throw conflict('CATALOG_CODE_TAKEN', 'Mã này đã có trong danh mục.');
      if (slug) {
        const [slugTaken]: unknown[] = await em.query(`SELECT 1 FROM ${spec.table} WHERE slug = $1`, [slug]);
        if (slugTaken) throw conflict('CATALOG_SLUG_TAKEN', 'Đường dẫn này đã được dùng.');
        this.catalog.invalidate();
        this.assertUrlsFree(kind, { code, label, slug }, await this.catalog.get());
      }
      const [{ next }]: { next: number }[] = await em.query(`SELECT coalesce(max(sort_order), 0) + 1 AS next FROM ${spec.table}`);
      if (slug) {
        await em.query(`INSERT INTO ${spec.table} (code, label, slug, sort_order, is_active) VALUES ($1, $2, $3, $4, true)`, [
          code,
          label,
          slug,
          next,
        ]);
      } else {
        await em.query(`INSERT INTO ${spec.table} (code, label, sort_order, is_active) VALUES ($1, $2, $3, true)`, [code, label, next]);
      }
      await this.log(em, actorId, 'CATALOG_CREATE', kind, code, null, { label, slug });
    });
    return this.changed(kind);
  }

  async update(actorId: string, kind: CatalogKind, code: string, body: UpdateCatalogItemBody): Promise<CatalogItemDto[]> {
    const spec = KINDS[kind];
    await this.db.transaction(async (em) => {
      const [row]: ItemRow[] = await em.query(`SELECT * FROM ${spec.table} WHERE code = $1 FOR UPDATE`, [code]);
      if (!row) throw notFound();
      const label = body.label?.trim() ?? row.label;
      const isActive = body.isActive ?? row.is_active;
      if (kind === 'property-types' && !isActive && row.is_active) {
        const [{ active }]: { active: number }[] = await em.query(`SELECT count(*)::int AS active FROM property_types WHERE is_active AND code <> $1`, [code]);
        if (active === 0) throw conflict('LAST_ACTIVE_ITEM', 'Cần ít nhất một loại nhà đất đang bật.');
      }
      await em.query(`UPDATE ${spec.table} SET label = $2, is_active = $3 WHERE code = $1`, [code, label, isActive]);
      await this.log(em, actorId, body.isActive !== undefined && body.isActive !== row.is_active ? 'CATALOG_TOGGLE' : 'CATALOG_UPDATE', kind, code, {
        label: row.label,
        isActive: row.is_active,
      }, { label, isActive });
    });
    return this.changed(kind);
  }

  async reorder(actorId: string, kind: CatalogKind, codes: string[]): Promise<CatalogItemDto[]> {
    const spec = KINDS[kind];
    await this.db.transaction(async (em) => {
      const rows: { code: string }[] = await em.query(`SELECT code FROM ${spec.table} ORDER BY sort_order, code FOR UPDATE`);
      const existing = rows.map((r) => r.code);
      if (codes.length !== existing.length || new Set(codes).size !== codes.length || !codes.every((c) => existing.includes(c))) {
        throw new AppException('CATALOG_ORDER_MISMATCH', 'Danh sách sắp xếp không khớp danh mục hiện tại. Tải lại trang rồi thử lại.', HttpStatus.CONFLICT);
      }
      for (const [index, code] of codes.entries()) {
        await em.query(`UPDATE ${spec.table} SET sort_order = $2 WHERE code = $1`, [code, index + 1]);
      }
      await this.log(em, actorId, 'CATALOG_REORDER', kind, kind, { codes: existing }, { codes });
    });
    return this.changed(kind);
  }

  /** Only entries never used (A13): the rest are turned off instead. */
  async remove(actorId: string, kind: CatalogKind, code: string): Promise<CatalogItemDto[]> {
    const spec = KINDS[kind];
    await this.db.transaction(async (em) => {
      const [row]: ItemRow[] = await em.query(`SELECT * FROM ${spec.table} WHERE code = $1 FOR UPDATE`, [code]);
      if (!row) throw notFound();
      const usage: { code: string; n: number }[] = await em.query(`SELECT * FROM (${spec.usageSql}) u WHERE u.code = $1`, [code]);
      if ((usage[0]?.n ?? 0) > 0) throw conflict('CATALOG_ITEM_IN_USE', 'Mục đang được dùng, chỉ có thể tắt.');
      if (kind === 'property-types' && row.is_active) {
        const [{ active }]: { active: number }[] = await em.query(`SELECT count(*)::int AS active FROM property_types WHERE is_active AND code <> $1`, [code]);
        if (active === 0) throw conflict('LAST_ACTIVE_ITEM', 'Cần ít nhất một loại nhà đất đang bật.');
      }
      await em.query(`DELETE FROM ${spec.table} WHERE code = $1`, [code]);
      await this.log(em, actorId, 'CATALOG_DELETE', kind, code, { label: row.label, slug: row.slug ?? null }, null);
    });
    return this.changed(kind);
  }

  /** Throws 409 when the new slug would give a listing URL already used by another page. */
  private assertUrlsFree(kind: CatalogKind, item: { code: string; label: string; slug: string }, snapshot: CatalogSnapshot): void {
    const entity = { ...item, sortOrder: 0, isActive: true };
    try {
      if (kind === 'property-types') {
        buildListingLookup({ ...snapshot, propertyTypeByCode: new Map([...snapshot.propertyTypeByCode, [item.code, entity]]) });
      } else if (kind === 'house-types') {
        buildDesignListingLookup({ ...snapshot, designHouseTypeByCode: new Map([...snapshot.designHouseTypeByCode, [item.code, entity]]) });
      } else if (kind === 'design-styles') {
        buildDesignListingLookup({ ...snapshot, designStyleByCode: new Map([...snapshot.designStyleByCode, [item.code, entity]]) });
      }
    } catch (error) {
      if (error instanceof ListingSlugCollisionError) {
        throw conflict('CATALOG_SLUG_CONFLICT', 'Đường dẫn này trùng với một trang đã có. Chọn đường dẫn khác.');
      }
      throw error;
    }
  }

  private path(kind: CatalogKind, code: string, snapshot: CatalogSnapshot): string | null {
    if (kind === 'property-types' && snapshot.propertyTypeByCode.has(code)) {
      return `/${listingSlug({ transactionType: 'SELL', propertyType: code, provinceCode: null, wardCode: null }, snapshot)}`;
    }
    if (kind === 'house-types' && snapshot.designHouseTypeByCode.has(code)) {
      return `/${designListingSlug({ houseType: code, style: null }, snapshot)}`;
    }
    if (kind === 'design-styles' && snapshot.designStyleByCode.has(code)) {
      return `/${designListingSlug({ houseType: null, style: code }, snapshot)}`;
    }
    return null;
  }

  /** Reload the catalog now (URL lookup, forms) and return the fresh list. */
  private async changed(kind: CatalogKind): Promise<CatalogItemDto[]> {
    this.catalog.invalidate();
    return this.list(kind);
  }

  private log(em: EntityManager, actorId: string, action: string, kind: CatalogKind, code: string, before: unknown, after: unknown) {
    return this.audit.log(em, { actorUserId: actorId, action, targetType: `CATALOG:${kind}`, targetId: code, before, after });
  }
}

/** "Wabi-sabi" -> "WABI_SABI"; starts with a letter. */
export function codeFrom(label: string): string {
  const code = slugify(label, 38).replace(/-/g, '_').toUpperCase();
  return /^[A-Z]/.test(code) ? code : `C_${code}`;
}
