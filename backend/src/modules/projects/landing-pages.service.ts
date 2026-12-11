import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, SelectQueryBuilder } from 'typeorm';
import { CatalogService } from '../catalog/catalog.service.js';
import type { PostListResponseDto } from '../posts/dto/post.dto.js';
import { PostsService } from '../posts/posts.service.js';
import type {
  LandingListResponseDto,
  LandingPageDto,
  LandingProvinceDto,
  LandingSearchQuery,
  ProjectOptionDto,
} from './dto/landing.dto.js';
import { LandingPageEntity } from './landing.entities.js';
import { LandingMapper, effectiveLandingStatus } from './landing.mapper.js';
import { landingLive, landingShown } from './landing-visibility.js';
import { type LandingKind, landingPath } from './landing-rules.js';
import { landingNotFound } from './my-landing-pages.service.js';

const LIVE = landingLive('l');
const SHOWN = landingShown('l');
const PROJECT_OPTION_LIMIT = 20;
const BUSINESS_PROJECTS_LIMIT = 12;

export interface LandingListingCount {
  kind: LandingKind;
  provinceCode: string | null;
  total: number;
  lastPublishedAt: Date;
}

/** Public reads of landing pages (UC-PROJECT-01, UC-PROFILE-03). */
@Injectable()
export class LandingPagesService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly catalog: CatalogService,
    private readonly posts: PostsService,
    private readonly mapper: LandingMapper,
  ) {}

  /** Any page with this kind and public id, deleted or not (SEO resolve decides 404/410). */
  async findAny(kind: LandingKind, publicId: number): Promise<LandingPageEntity | null> {
    if (!Number.isSafeInteger(publicId) || publicId <= 0) return null;
    return this.db.getRepository(LandingPageEntity).findOneBy({ kind, publicId });
  }

  /** Reachable at its URL (live or expired); null for drafts, removed pages and locked owners. */
  async findShown(kind: LandingKind, publicId: number): Promise<LandingPageEntity | null> {
    if (!Number.isSafeInteger(publicId) || publicId <= 0) return null;
    return this.query().where(SHOWN).andWhere('l.kind = :kind AND l.public_id = :publicId', { kind, publicId }).getOne();
  }

  /** Reachable page by public id, whatever its kind (public ids are unique across kinds). */
  async findShownByPublicId(publicId: number): Promise<LandingPageEntity | null> {
    if (!Number.isSafeInteger(publicId) || publicId <= 0) return null;
    return this.query().where(SHOWN).andWhere('l.public_id = :publicId', { publicId }).getOne();
  }

  async detail(kind: LandingKind, publicId: number): Promise<LandingPageDto> {
    const page = await this.findShown(kind, publicId);
    if (!page) throw landingNotFound();
    const snapshot = await this.catalog.get();
    const [posts, projects] = await Promise.all([
      this.posts.forLanding(this.postFilter(page), 1, 1),
      page.kind === 'BUSINESS_PAGE'
        ? this.query()
            .where(LIVE)
            .andWhere("l.kind = 'PROJECT' AND l.owner_user_id = :owner", { owner: page.ownerUserId })
            .orderBy('l.published_at', 'DESC')
            .take(BUSINESS_PROJECTS_LIMIT)
            .getMany()
        : Promise.resolve([]),
    ]);
    return {
      ...this.mapper.card(page, snapshot),
      status: effectiveLandingStatus(page),
      address: page.address,
      contactPhone: page.contactPhone,
      zaloPhone: page.zaloPhone,
      point: this.mapper.point(page),
      sections: this.mapper.sections(page.sections),
      postCount: posts.meta.total,
      projects: projects.map((p) => this.mapper.card(p, snapshot)),
      updatedAt: page.updatedAt.toISOString(),
    };
  }

  /** Posts shown on a page: attached to the project, or the agent/business owner's posts. */
  async pagePosts(kind: LandingKind, publicId: number, page: number, pageSize: number): Promise<PostListResponseDto> {
    const landing = await this.findShown(kind, publicId);
    if (!landing) throw landingNotFound();
    return this.posts.forLanding(this.postFilter(landing), page, pageSize);
  }

  /** Listing pages /du-an, /du-an-{province}, /moi-gioi... (L6): newest publish first. */
  async search(query: LandingSearchQuery): Promise<LandingListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 24;
    const qb = this.query().where(LIVE).andWhere('l.kind = :kind', { kind: query.kind });
    if (query.provinceCode) qb.andWhere('l.province_code = :province', { province: query.provinceCode });
    if (query.kind === 'PROJECT' && query.propertyType) qb.andWhere(':type = ANY(l.property_types)', { type: query.propertyType });
    if (query.kind === 'PROJECT' && query.projectStatus) qb.andWhere('l.project_status = :ps', { ps: query.projectStatus });
    const text = query.q?.trim();
    if (text) qb.andWhere("l.search_vector @@ plainto_tsquery('simple', f_search_text(:text))", { text });
    qb.orderBy('l.published_at', 'DESC').addOrderBy('l.public_id', 'DESC').skip((page - 1) * pageSize).take(pageSize);
    const [rows, total] = await qb.getManyAndCount();
    const snapshot = await this.catalog.get();
    return { data: rows.map((row) => this.mapper.card(row, snapshot)), meta: { page, pageSize, total } };
  }

  /** "Thuộc dự án" choices: live projects of the province, matching the typed name (UC-POST-10). */
  async projectOptions(provinceCode: string, q?: string): Promise<ProjectOptionDto[]> {
    const qb = this.query().where(LIVE).andWhere("l.kind = 'PROJECT' AND l.province_code = :province", { province: provinceCode });
    const text = q?.trim();
    if (text) qb.andWhere("(l.search_vector @@ plainto_tsquery('simple', f_search_text(:text)) OR f_search_text(l.title) LIKE '%' || f_search_text(:text) || '%')", { text });
    const rows = await qb.orderBy('l.published_at', 'DESC').take(PROJECT_OPTION_LIMIT).getMany();
    const snapshot = await this.catalog.get();
    return rows.map((row) => {
      const ward = row.wardCode ? snapshot.wardByCode.get(row.wardCode)?.name : undefined;
      const province = row.provinceCode ? snapshot.provinceByCode.get(row.provinceCode)?.name : undefined;
      const place = [ward, province].filter(Boolean).join(', ');
      return {
        publicId: row.publicId,
        title: row.title,
        place: row.investor ? `${place} · ${row.investor}` : place,
        coverUrl: this.mapper.card(row, snapshot).coverUrl,
      };
    });
  }

  /** A live project by public id, for attaching a post (same province only). */
  async liveProject(publicId: number): Promise<LandingPageEntity | null> {
    return this.query().where(LIVE).andWhere("l.kind = 'PROJECT' AND l.public_id = :publicId", { publicId }).getOne();
  }

  /** A post's project for its owner's form: name and whether the page is still live. */
  async projectForPost(projectId: string): Promise<{ publicId: number; title: string; live: boolean } | null> {
    const [row]: { public_id: string; title: string; live: boolean }[] = await this.db.query(
      `SELECT l.public_id, l.title, (${LIVE}) AS live FROM landing_pages l WHERE l.id = $1 AND l.kind = 'PROJECT'`,
      [projectId],
    );
    return row ? { publicId: Number(row.public_id), title: row.title, live: row.live } : null;
  }

  /** Provinces with live pages of a kind, in catalog order (province links on the listings). */
  async provinces(kind: LandingKind): Promise<LandingProvinceDto[]> {
    const [snapshot, counts] = await Promise.all([this.catalog.get(), this.listingCounts()]);
    const totals = new Map(counts.filter((c) => c.kind === kind && c.provinceCode).map((c) => [c.provinceCode!, c.total]));
    return snapshot.provinces.flatMap((province) => {
      const total = totals.get(province.code);
      return total ? [{ code: province.code, name: province.name, slug: province.slug, total }] : [];
    });
  }

  /** Live pages per kind, and per kind and province (sitemap, noindex threshold). */
  async listingCounts(): Promise<LandingListingCount[]> {
    const rows: { kind: LandingKind; province_code: string | null; total: number; last: Date }[] = await this.db.query(`
      SELECT l.kind, l.province_code, count(*)::int AS total, max(l.published_at) AS last
      FROM landing_pages l WHERE ${LIVE}
      GROUP BY GROUPING SETS ((l.kind), (l.kind, l.province_code))
      HAVING NOT (GROUPING(l.province_code) = 0 AND l.province_code IS NULL)`);
    return rows.map((r) => ({ kind: r.kind, provinceCode: r.province_code, total: r.total, lastPublishedAt: r.last }));
  }

  /** Every live page for the sitemap. */
  async sitemap(): Promise<{ path: string; updatedAt: Date }[]> {
    const rows = await this.query().where(LIVE).orderBy('l.public_id', 'ASC').getMany();
    return rows.map((row) => ({ path: landingPath(row), updatedAt: row.updatedAt }));
  }

  /** Newest live projects with a cover (home page block). */
  async featuredProjects(limit: number) {
    const rows = await this.query()
      .where(LIVE)
      .andWhere("l.kind = 'PROJECT' AND l.cover_image_key IS NOT NULL")
      .orderBy('l.published_at', 'DESC')
      .take(limit)
      .getMany();
    const snapshot = await this.catalog.get();
    return rows.map((row) => this.mapper.card(row, snapshot));
  }

  /** One view of a live page (counted by the web after the page loads). */
  async countView(kind: LandingKind, publicId: number): Promise<void> {
    await this.db.query(
      `UPDATE landing_pages l SET view_count = view_count + 1 WHERE l.kind = $1 AND l.public_id = $2 AND ${LIVE}`,
      [kind, publicId],
    );
  }

  private postFilter(page: LandingPageEntity): { projectId: string } | { userId: string } {
    return page.kind === 'PROJECT' ? { projectId: page.id } : { userId: page.ownerUserId };
  }

  private query(): SelectQueryBuilder<LandingPageEntity> {
    return this.db.getRepository(LandingPageEntity).createQueryBuilder('l');
  }
}
