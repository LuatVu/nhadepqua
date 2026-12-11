import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CatalogService } from '../catalog/catalog.service.js';
import { designPath, designerPath } from '../designs/design.entities.js';
import { DesignersService } from '../designs/designers.service.js';
import { DesignsService } from '../designs/designs.service.js';
import { postPath } from '../posts/post.entities.js';
import { PostsService } from '../posts/posts.service.js';
import { LandingPagesService } from '../projects/landing-pages.service.js';
import { KIND_BY_CODE, landingPath } from '../projects/landing-rules.js';
import { type LandingListingKey, buildLandingListingLookup, landingListingSlug, landingListingTexts } from './landing-listing.js';
import { type DesignListingKey, buildDesignListingLookup, designListingSlug, designListingTexts } from './design-listing.js';
import { matchLegacyPath } from './legacy-paths.js';
import {
  type ListingKey,
  OBJECT_PATH_RE,
  buildListingLookup,
  listingSlug,
  listingTexts,
} from './listing-lookup.js';
import type { ResolveResultDto, SitemapEntryDto } from './seo.dto.js';
import { SeoRedirectEntity } from './seo.entities.js';

/** Listing pages need at least this many visible posts to be indexed (seo.md threshold). */
export const LISTING_INDEX_MIN_POSTS = 3;
/** Under the 50,000 URL limit of one sitemap file. */
export const SITEMAP_CHUNK_SIZE = 45_000;
/** Design listing pages are indexed once they show at least this many designs. */
export const DESIGN_LISTING_INDEX_MIN = 1;
/** Project, agent and business listings are indexed once they show at least this many pages. */
export const LANDING_LISTING_INDEX_MIN = 1;
/** The designer listing: one page, no province variants. */
export const DESIGNER_LISTING_SEGMENT = 'nha-thiet-ke';
export const DESIGNER_LISTING_INDEX_MIN = 1;
const DESIGNER_LISTING_TEXTS = {
  h1: 'Nhà thiết kế, kiến trúc sư',
  description: 'Nhà thiết kế, kiến trúc sư đang giới thiệu mẫu nhà trên Nhà Đẹp Quá: hồ sơ, mẫu nhà ống, nhà phố, biệt thự và liên hệ trực tiếp.',
  breadcrumbs: [{ name: 'Nhà thiết kế', path: `/${DESIGNER_LISTING_SEGMENT}` }],
};

/** Second path segment of a landing page's full post list. */
export const LANDING_POSTS_SEGMENT = 'tin-dang';

@Injectable()
export class SeoService {
  private readonly logger = new Logger(SeoService.name);
  private lookup: { version: number; map: Map<string, ListingKey> } | null = null;
  private designLookup: { version: number; map: Map<string, DesignListingKey> } | null = null;
  private landingLookup: { version: number; map: Map<string, LandingListingKey> } | null = null;

  constructor(
    private readonly catalog: CatalogService,
    private readonly posts: PostsService,
    private readonly designs: DesignsService,
    private readonly designers: DesignersService,
    private readonly landings: LandingPagesService,
    @InjectRepository(SeoRedirectEntity)
    private readonly redirects: Repository<SeoRedirectEntity>,
  ) {}

  async resolve(rawPath: string): Promise<ResolveResultDto> {
    const path = normalizePath(rawPath);
    const segments = path.split('/').filter(Boolean);
    const snapshot = await this.catalog.get();

    const page = await this.resolvePage(path);
    if (page) {
      const content =
        page.kind === 'listing' ||
        page.kind === 'design-listing' ||
        page.kind === 'landing-listing' ||
        page.kind === 'designer-listing'
          ? await this.pageContent(page.canonicalPath!)
          : null;
      if (page.listing) page.listing = withContent(page.listing, content);
      if (page.designListing) page.designListing = withContent(page.designListing, content);
      if (page.landingListing) page.landingListing = withContent(page.landingListing, content);
      if (page.designerListing) page.designerListing = withContent(page.designerListing, content);
      return page;
    }

    const redirect = await this.redirects.findOneBy({ fromPath: path });
    if (redirect) {
      void this.redirects.increment({ fromPath: path }, 'hits', 1).catch(() => undefined);
      return redirect.statusCode === 410 || !redirect.toPath
        ? { kind: 'gone' }
        : { kind: 'redirect', location: redirect.toPath, statusCode: redirect.statusCode };
    }

    const legacy = matchLegacyPath(segments, snapshot);
    if (legacy?.kind === 'gone') return { kind: 'gone' };
    if (legacy?.kind === 'listing') {
      return {
        kind: 'redirect',
        location: `/${listingSlug(legacy.key, snapshot)}`,
        statusCode: 301,
      };
    }
    return { kind: 'not_found' };
  }

  /**
   * A live page at this path (listing, design listing, post, design, designer, or their
   * canonical redirect), without custom SEO content; null when the path is no page.
   * Redirects and legacy paths are not looked at (admin checks use this too).
   */
  async resolvePage(rawPath: string): Promise<ResolveResultDto | null> {
    const path = normalizePath(rawPath);
    const segments = path.split('/').filter(Boolean);
    if (segments.length === 2 && segments[1] === LANDING_POSTS_SEGMENT) {
      const object = OBJECT_PATH_RE.exec(segments[0]);
      if (!object || !KIND_BY_CODE[object[2]]) return null;
      const result = await this.resolveLanding(object[1], object[2], Number(object[3]), 'posts');
      return result.kind === 'not_found' ? null : result;
    }
    if (segments.length !== 1) return null;
    const [segment] = segments;
    const snapshot = await this.catalog.get();
    const object = OBJECT_PATH_RE.exec(segment);
    if (object) {
      const result = await this.resolveObject(object[1], object[2], Number(object[3]));
      return result.kind === 'not_found' ? null : result;
    }

    if (segment === DESIGNER_LISTING_SEGMENT) {
      return {
        kind: 'designer-listing',
        canonicalPath: `/${segment}`,
        designerListing: {
          ...DESIGNER_LISTING_TEXTS,
          title: DESIGNER_LISTING_TEXTS.h1,
          intro: null,
          indexMin: DESIGNER_LISTING_INDEX_MIN,
        },
      };
    }

    const landingKey = (await this.landingListingLookup()).get(segment);
    if (landingKey) {
      const texts = landingListingTexts(landingKey, snapshot);
      return {
        kind: 'landing-listing',
        canonicalPath: `/${segment}`,
        landingListing: { ...landingKey, ...texts, title: texts.h1, intro: null, indexMin: LANDING_LISTING_INDEX_MIN },
      };
    }

    const designKey = (await this.designListingLookup()).get(segment);
    if (designKey) {
      const texts = designListingTexts(designKey, snapshot);
      return {
        kind: 'design-listing',
        canonicalPath: `/${segment}`,
        designListing: { ...designKey, ...texts, title: texts.h1, intro: null, indexMinDesigns: DESIGN_LISTING_INDEX_MIN },
      };
    }

    const key = (await this.listingLookup()).get(segment);
    if (key) {
      const texts = listingTexts(key, snapshot);
      return {
        kind: 'listing',
        canonicalPath: `/${segment}`,
        listing: { ...key, ...texts, title: texts.h1, intro: null, indexMinPosts: LISTING_INDEX_MIN_POSTS },
      };
    }
    return null;
  }

  /** Custom title, description and intro of a listing page (UC-ADMIN-06), or null. */
  private async pageContent(path: string): Promise<SeoPageContent | null> {
    const [row]: { meta_title: string | null; meta_description: string | null; intro: string | null }[] = await this.redirects.query(
      'SELECT meta_title, meta_description, intro FROM seo_page_contents WHERE path = $1',
      [path],
    );
    return row ? { metaTitle: row.meta_title, metaDescription: row.meta_description, intro: row.intro } : null;
  }

  /** Listing pages with enough posts, for the sitemap. */
  async sitemapListings(): Promise<SitemapEntryDto[]> {
    const snapshot = await this.catalog.get();
    const counts = await this.posts.listingCounts();
    return counts
      .filter((row) => row.total >= LISTING_INDEX_MIN_POSTS)
      .map((row) => ({
        path: `/${listingSlug(row, snapshot)}`,
        lastModified: row.lastPublishedAt.toISOString(),
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  async sitemapPostChunks(): Promise<number> {
    return Math.ceil((await this.posts.countVisible()) / SITEMAP_CHUNK_SIZE);
  }

  async sitemapPosts(chunk: number): Promise<SitemapEntryDto[]> {
    const rows = await this.posts.sitemapChunk(chunk * SITEMAP_CHUNK_SIZE, SITEMAP_CHUNK_SIZE);
    return rows.map((row) => ({ path: postPath(row), lastModified: row.updatedAt.toISOString() }));
  }

  private async resolveObject(
    slug: string,
    code: string,
    publicId: number,
  ): Promise<ResolveResultDto> {
    if (code === 'md') {
      const design = await this.designs.findAny(publicId);
      if (!design) return { kind: 'not_found' };
      // Deleted by its designer: gone for good. Draft, waiting or rejected: may come back.
      if (design.deletedAt) return { kind: 'gone' };
      if (!(await this.designs.isVisible(publicId))) return { kind: 'not_found' };
      const canonicalPath = designPath(design);
      if (slug !== design.slug) return { kind: 'redirect', location: canonicalPath, statusCode: 301 };
      return { kind: 'design', canonicalPath, design: { publicId } };
    }
    if (code === 'tk') {
      const designer = await this.designers.findPublic(publicId);
      if (!designer) return { kind: 'not_found' };
      const canonicalPath = designerPath(designer);
      if (slug !== designer.slug) return { kind: 'redirect', location: canonicalPath, statusCode: 301 };
      return { kind: 'designer', canonicalPath, designer: { publicId } };
    }
    if (KIND_BY_CODE[code]) return this.resolveLanding(slug, code, publicId, 'page');
    if (code !== 'pr') return { kind: 'not_found' };
    const post = await this.posts.findPublicEntity(publicId);
    // Deleted by its owner: gone for good (410). Hidden or draft: may come back (404).
    if (!post) return (await this.posts.isDeleted(publicId)) ? { kind: 'gone' } : { kind: 'not_found' };
    const canonicalPath = postPath(post);
    if (slug !== post.slug) return { kind: 'redirect', location: canonicalPath, statusCode: 301 };
    return { kind: 'post', canonicalPath, post: { publicId: post.publicId, status: post.status } };
  }

  /**
   * Landing pages (UC-PROJECT-01): deleted 410, draft/removed/locked owner 404, wrong slug 301,
   * expired pages stay reachable (notice + noindex, L8).
   */
  private async resolveLanding(slug: string, code: string, publicId: number, view: 'page' | 'posts'): Promise<ResolveResultDto> {
    const kind = KIND_BY_CODE[code];
    const page = await this.landings.findAny(kind, publicId);
    if (!page) return { kind: 'not_found' };
    if (page.deletedAt) return { kind: 'gone' };
    if (!(await this.landings.findShown(kind, publicId))) return { kind: 'not_found' };
    const base = landingPath(page);
    const canonicalPath = view === 'posts' ? `${base}/${LANDING_POSTS_SEGMENT}` : base;
    if (slug !== page.slug) return { kind: 'redirect', location: canonicalPath, statusCode: 301 };
    const expired = page.expiresAt !== null && page.expiresAt <= new Date();
    return { kind: 'landing', canonicalPath, landing: { kind, publicId, status: expired ? 'EXPIRED' : 'PUBLISHED', view } };
  }

  /** Landing listings with enough live pages and every live landing page. */
  async sitemapLandings(): Promise<SitemapEntryDto[]> {
    const snapshot = await this.catalog.get();
    const [counts, pages] = await Promise.all([this.landings.listingCounts(), this.landings.sitemap()]);
    return [
      ...counts
        .filter((row) => row.total >= LANDING_LISTING_INDEX_MIN)
        .map((row) => ({ path: `/${landingListingSlug(row, snapshot)}`, lastModified: row.lastPublishedAt.toISOString() }))
        .sort((a, b) => a.path.localeCompare(b.path)),
      ...pages.map((p) => ({ path: p.path, lastModified: p.updatedAt.toISOString() })),
    ];
  }

  private async landingListingLookup(): Promise<Map<string, LandingListingKey>> {
    const snapshot = await this.catalog.get();
    if (this.landingLookup?.version !== snapshot.version) {
      this.landingLookup = { version: snapshot.version, map: buildLandingListingLookup(snapshot) };
    }
    return this.landingLookup.map;
  }

  /** Design listings with enough designs, every approved design, the designer listing and every designer with designs. */
  async sitemapDesigns(): Promise<SitemapEntryDto[]> {
    const snapshot = await this.catalog.get();
    const [counts, designs, designers] = await Promise.all([
      this.designs.listingCounts(),
      this.designs.sitemap(),
      this.designers.sitemap(),
    ]);
    const listings = new Map<string, { total: number; last: Date }>();
    const bump = (key: DesignListingKey, total: number, last: Date) => {
      const slug = designListingSlug(key, snapshot);
      const current = listings.get(slug) ?? { total: 0, last };
      listings.set(slug, { total: current.total + total, last: last > current.last ? last : current.last });
    };
    for (const row of counts) {
      bump({ houseType: null, style: null }, row.total, row.last);
      if (snapshot.designHouseTypeByCode.get(row.houseType)?.isActive) bump({ houseType: row.houseType, style: null }, row.total, row.last);
      if (row.style && snapshot.designStyleByCode.get(row.style)?.isActive) bump({ houseType: null, style: row.style }, row.total, row.last);
    }
    return [
      ...[...listings.entries()]
        .filter(([, value]) => value.total >= DESIGN_LISTING_INDEX_MIN)
        .map(([slug, value]) => ({ path: `/${slug}`, lastModified: value.last.toISOString() }))
        .sort((a, b) => a.path.localeCompare(b.path)),
      ...designs.map((d) => ({ path: designPath(d), lastModified: d.updatedAt.toISOString() })),
      ...(designers.length >= DESIGNER_LISTING_INDEX_MIN
        ? [
            {
              path: `/${DESIGNER_LISTING_SEGMENT}`,
              lastModified: new Date(Math.max(...designers.map((d) => d.updatedAt.getTime()))).toISOString(),
            },
          ]
        : []),
      ...designers.map((d) => ({ path: d.path, lastModified: d.updatedAt.toISOString() })),
    ];
  }

  private async designListingLookup(): Promise<Map<string, DesignListingKey>> {
    const snapshot = await this.catalog.get();
    if (this.designLookup?.version !== snapshot.version) {
      this.designLookup = { version: snapshot.version, map: buildDesignListingLookup(snapshot) };
    }
    return this.designLookup.map;
  }

  private async listingLookup(): Promise<Map<string, ListingKey>> {
    const snapshot = await this.catalog.get();
    if (this.lookup?.version !== snapshot.version) {
      const started = Date.now();
      this.lookup = { version: snapshot.version, map: buildListingLookup(snapshot) };
      this.logger.log(
        `Listing lookup built: ${this.lookup.map.size} slugs in ${Date.now() - started} ms`,
      );
    }
    return this.lookup.map;
  }
}

export interface SeoPageContent {
  metaTitle: string | null;
  metaDescription: string | null;
  intro: string | null;
}

/** Custom values replace the automatic title and description; the intro is added. */
function withContent<T extends { title: string; description: string; intro: string | null }>(texts: T, content: SeoPageContent | null): T {
  if (!content) return texts;
  return {
    ...texts,
    title: content.metaTitle || texts.title,
    description: content.metaDescription || texts.description,
    intro: content.intro || null,
  };
}

/** Decodes, drops the trailing slash and collapses repeated slashes. */
export function normalizePath(raw: string): string {
  let path: string;
  try {
    path = decodeURIComponent(raw);
  } catch {
    path = raw;
  }
  path = `/${path.split('/').filter(Boolean).join('/')}`;
  return path;
}
