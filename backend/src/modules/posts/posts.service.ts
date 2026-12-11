import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { ownerActive } from '../../common/owner-active.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { KIND_LISTING_LABELS, landingPath, type LandingKind } from '../projects/landing-rules.js';
import { landingLive } from '../projects/landing-visibility.js';
import type { PostDetailDto, PostListResponseDto, PostOwnerPageDto, PostProjectRefDto, PostSummaryDto } from './dto/post.dto.js';
import type { PostSearchQuery, PostSort } from './dto/post-search.dto.js';
import { PostEntity, PostImageEntity } from './post.entities.js';
import { PostsMapper } from './posts.mapper.js';

const DEFAULT_PAGE_SIZE = 20;

type TextMode = 'none' | 'fulltext' | 'fuzzy';

/** Counts of visible posts per listing combination (sitemap, noindex threshold). */
export interface ListingCountRow {
  transactionType: 'SELL' | 'RENT';
  propertyType: string | null;
  provinceCode: string | null;
  wardCode: string | null;
  total: number;
  lastPublishedAt: Date;
}

@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(PostEntity) private readonly posts: Repository<PostEntity>,
    @InjectRepository(PostImageEntity) private readonly images: Repository<PostImageEntity>,
    private readonly catalog: CatalogService,
    private readonly mapper: PostsMapper,
  ) {}

  async search(query: PostSearchQuery): Promise<PostListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const text = query.q?.trim();
    // Full-text first; fuzzy title match only when it finds nothing (typos, e.g. "biet thuu").
    let result = await this.runSearch(query, text ? 'fulltext' : 'none', page, pageSize);
    if (text && result.total === 0) {
      result = await this.runSearch(query, 'fuzzy', page, pageSize);
    }
    const snapshot = await this.catalog.get();
    return {
      data: result.rows.map((row) => this.mapper.summary(row, snapshot)),
      meta: { page, pageSize, total: result.total },
    };
  }

  private async runSearch(
    query: PostSearchQuery,
    textMode: TextMode,
    page: number,
    pageSize: number,
  ): Promise<{ rows: PostEntity[]; total: number }> {
    const qb = this.visible();
    this.applyFilters(qb, query, textMode);
    this.applySort(qb, query.sort ?? 'default');
    qb.skip((page - 1) * pageSize).take(pageSize);
    const [rows, total] = await qb.getManyAndCount();
    return { rows, total };
  }

  /** VIP posts first, newest bump first. Used on the home page. */
  async featured(transactionType?: 'SELL' | 'RENT', limit = 8): Promise<PostSummaryDto[]> {
    const qb = this.visible();
    if (transactionType) qb.andWhere('p.transaction_type = :tx', { tx: transactionType });
    this.applySort(qb, 'default');
    const rows = await qb.take(limit).getMany();
    const snapshot = await this.catalog.get();
    return rows.map((row) => this.mapper.summary(row, snapshot));
  }

  /**
   * Visible posts shown on a landing page (UC-POST-10, UC-PROFILE-03): those attached to a
   * project and not hidden by its owner, or every post of an agent/business page owner.
   */
  async forLanding(
    filter: { projectId: string } | { userId: string },
    page: number,
    pageSize: number,
  ): Promise<PostListResponseDto> {
    const qb = this.visible();
    if ('projectId' in filter) {
      qb.andWhere('p.project_id = :projectId AND p.hidden_from_project = false', { projectId: filter.projectId });
    } else {
      qb.andWhere('p.user_id = :userId', { userId: filter.userId });
    }
    this.applySort(qb, 'default');
    const [rows, total] = await qb.skip((page - 1) * pageSize).take(pageSize).getManyAndCount();
    const snapshot = await this.catalog.get();
    return { data: rows.map((row) => this.mapper.summary(row, snapshot)), meta: { page, pageSize, total } };
  }

  /** A post its owner deleted (soft delete, BR-07). */
  async isDeleted(publicId: number): Promise<boolean> {
    return this.posts
      .createQueryBuilder('p')
      .where('p.public_id = :publicId AND p.deleted_at IS NOT NULL', { publicId })
      .getExists();
  }

  /** Published or expired post (expired pages stay visible with noindex); null otherwise. */
  async findPublic(publicId: number): Promise<PostDetailDto | null> {
    const post = await this.findPublicEntity(publicId);
    if (!post) return null;
    const [images, snapshot, project, ownerPage] = await Promise.all([
      this.images.find({ where: { postId: post.id }, order: { position: 'ASC' } }),
      this.catalog.get(),
      this.projectRef(post.projectId),
      this.ownerPage(post.userId),
    ]);
    return this.mapper.detail(post, images, snapshot, project, ownerPage);
  }

  /** The poster's live agent page, else their live business page (one of each per user). */
  private async ownerPage(userId: string): Promise<PostOwnerPageDto | null> {
    const [row]: { title: string; slug: string; public_id: string; kind: LandingKind; summary: string | null; avatar_key: string | null }[] =
      await this.posts.query(
        `SELECT l.title, l.slug, l.public_id, l.kind, l.summary, l.avatar_key FROM landing_pages l
         WHERE l.owner_user_id = $1 AND l.kind IN ('AGENT_PAGE', 'BUSINESS_PAGE') AND ${landingLive('l')}
         ORDER BY (l.kind = 'AGENT_PAGE') DESC LIMIT 1`,
        [userId],
      );
    if (!row) return null;
    return {
      kind: row.kind,
      kindLabel: KIND_LISTING_LABELS[row.kind],
      title: row.title,
      summary: row.summary,
      avatarUrl: this.mapper.mediaUrl(row.avatar_key),
      path: landingPath({ kind: row.kind, slug: row.slug, publicId: Number(row.public_id) }),
    };
  }

  /** Name and link of the post's project while that page is live; null otherwise. */
  private async projectRef(projectId: string | null): Promise<PostProjectRefDto | null> {
    if (!projectId) return null;
    const [row]: { title: string; slug: string; public_id: string; kind: LandingKind }[] = await this.posts.query(
      `SELECT l.title, l.slug, l.public_id, l.kind FROM landing_pages l WHERE l.id = $1 AND ${landingLive('l')}`,
      [projectId],
    );
    return row ? { title: row.title, path: landingPath({ kind: row.kind, slug: row.slug, publicId: Number(row.public_id) }) } : null;
  }

  async findPublicEntity(publicId: number): Promise<PostEntity | null> {
    if (!Number.isSafeInteger(publicId) || publicId <= 0) return null;
    return this.posts
      .createQueryBuilder('p')
      .where('p.public_id = :publicId', { publicId })
      .andWhere("p.status IN ('PUBLISHED', 'EXPIRED')")
      .andWhere('p.deleted_at IS NULL')
      .andWhere(ownerActive('p.user_id'))
      .getOne();
  }

  /** Visible posts per ward of one province, most posts first (internal links on listing pages). */
  async wardCounts(
    transactionType: 'SELL' | 'RENT',
    provinceCode: string,
    propertyType?: string,
  ): Promise<{ wardCode: string; total: number }[]> {
    const qb = this.visible()
      .select('p.ward_code', 'wardCode')
      .addSelect('count(*)::int', 'total')
      .andWhere('p.transaction_type = :tx', { tx: transactionType })
      .andWhere('p.province_code = :province', { province: provinceCode })
      .groupBy('p.ward_code')
      .orderBy('total', 'DESC')
      .addOrderBy('p.ward_code', 'ASC');
    if (propertyType) qb.andWhere('p.property_type = :type', { type: propertyType });
    return qb.getRawMany<{ wardCode: string; total: number }>();
  }

  /** Visible post counts for every listing combination that has at least one post. */
  async listingCounts(): Promise<ListingCountRow[]> {
    const rows: {
      transaction_type: 'SELL' | 'RENT';
      property_type: string | null;
      province_code: string | null;
      ward_code: string | null;
      total: string;
      last_published_at: Date;
    }[] = await this.posts.query(`
      SELECT transaction_type, property_type, province_code, ward_code,
             count(*) AS total, max(coalesce(bumped_at, published_at)) AS last_published_at
      FROM posts
      WHERE status = 'PUBLISHED' AND deleted_at IS NULL AND expires_at > now() AND ${ownerActive('posts.user_id')}
      GROUP BY GROUPING SETS (
        (transaction_type),
        (transaction_type, property_type),
        (transaction_type, province_code),
        (transaction_type, property_type, province_code),
        (transaction_type, province_code, ward_code),
        (transaction_type, property_type, province_code, ward_code)
      )`);
    return rows.map((r) => ({
      transactionType: r.transaction_type,
      propertyType: r.property_type,
      provinceCode: r.province_code,
      wardCode: r.ward_code,
      total: Number(r.total),
      lastPublishedAt: r.last_published_at,
    }));
  }

  /** Published posts for the sitemap, ordered by public id, one chunk at a time. */
  async sitemapChunk(
    offset: number,
    limit: number,
  ): Promise<{ slug: string; publicId: number; updatedAt: Date }[]> {
    const rows = await this.visible()
      .select(['p.slug', 'p.publicId', 'p.updatedAt'])
      .orderBy('p.public_id', 'ASC')
      .offset(offset)
      .limit(limit)
      .getMany();
    return rows.map(({ slug, publicId, updatedAt }) => ({ slug, publicId, updatedAt }));
  }

  async countVisible(): Promise<number> {
    return this.visible().getCount();
  }

  private visible(): SelectQueryBuilder<PostEntity> {
    return this.posts
      .createQueryBuilder('p')
      .where("p.status = 'PUBLISHED'")
      .andWhere('p.deleted_at IS NULL')
      .andWhere('p.expires_at > now()')
      .andWhere(ownerActive('p.user_id'));
  }

  private applyFilters(
    qb: SelectQueryBuilder<PostEntity>,
    q: PostSearchQuery,
    textMode: TextMode,
  ): void {
    if (q.transactionType) qb.andWhere('p.transaction_type = :tx', { tx: q.transactionType });
    if (q.propertyType) qb.andWhere('p.property_type = :type', { type: q.propertyType });
    if (q.provinceCode) qb.andWhere('p.province_code = :province', { province: q.provinceCode });
    if (q.wardCode) qb.andWhere('p.ward_code = :ward', { ward: q.wardCode });
    if (q.priceMin !== undefined) qb.andWhere('p.price >= :priceMin', { priceMin: q.priceMin });
    if (q.priceMax !== undefined) qb.andWhere('p.price <= :priceMax', { priceMax: q.priceMax });
    if (q.areaMin !== undefined) qb.andWhere('p.area_m2 >= :areaMin', { areaMin: q.areaMin });
    if (q.areaMax !== undefined) qb.andWhere('p.area_m2 <= :areaMax', { areaMax: q.areaMax });
    if (q.bedroomsMin !== undefined) {
      qb.andWhere('p.bedrooms >= :bedroomsMin', { bedroomsMin: q.bedroomsMin });
    }
    const text = q.q?.trim();
    if (text && textMode === 'fulltext') {
      qb.andWhere("p.search_vector @@ plainto_tsquery('simple', f_search_text(:text))", { text });
    } else if (text && textMode === 'fuzzy') {
      qb.andWhere('f_search_text(:text) <% f_search_text(p.title)', { text });
    }
  }

  private applySort(qb: SelectQueryBuilder<PostEntity>, sort: PostSort): void {
    switch (sort) {
      case 'newest':
        qb.orderBy('p.published_at', 'DESC');
        break;
      case 'price':
        qb.orderBy('p.price', 'ASC', 'NULLS LAST');
        break;
      case '-price':
        qb.orderBy('p.price', 'DESC', 'NULLS LAST');
        break;
      case 'area':
        qb.orderBy('p.area_m2', 'ASC');
        break;
      case '-area':
        qb.orderBy('p.area_m2', 'DESC');
        break;
      default:
        qb.orderBy('p.vip_rank', 'DESC').addOrderBy('p.bumped_at', 'DESC', 'NULLS LAST');
    }
    qb.addOrderBy('p.public_id', 'DESC');
  }
}
