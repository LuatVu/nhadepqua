import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CatalogService } from '../catalog/catalog.service.js';
import { designPath, designerPath } from '../designs/design.entities.js';
import { DesignersService } from '../designs/designers.service.js';
import { DesignsService } from '../designs/designs.service.js';
import { postPath } from '../posts/post.entities.js';
import { PostsService } from '../posts/posts.service.js';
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

@Injectable()
export class SeoService {
  private readonly logger = new Logger(SeoService.name);
  private lookup: { version: number; map: Map<string, ListingKey> } | null = null;
  private designLookup: { version: number; map: Map<string, DesignListingKey> } | null = null;

  constructor(
    private readonly catalog: CatalogService,
    private readonly posts: PostsService,
    private readonly designs: DesignsService,
    private readonly designers: DesignersService,
    @InjectRepository(SeoRedirectEntity)
    private readonly redirects: Repository<SeoRedirectEntity>,
  ) {}

  async resolve(rawPath: string): Promise<ResolveResultDto> {
    const path = normalizePath(rawPath);
    const segments = path.split('/').filter(Boolean);
    const snapshot = await this.catalog.get();

    if (segments.length === 1) {
      const [segment] = segments;
      const object = OBJECT_PATH_RE.exec(segment);
      if (object) return this.resolveObject(object[1], object[2], Number(object[3]));

      const designKey = (await this.designListingLookup()).get(segment);
      if (designKey) {
        return {
          kind: 'design-listing',
          canonicalPath: `/${segment}`,
          designListing: { ...designKey, ...designListingTexts(designKey, snapshot), indexMinDesigns: DESIGN_LISTING_INDEX_MIN },
        };
      }

      const key = (await this.listingLookup()).get(segment);
      if (key) {
        const texts = listingTexts(key, snapshot);
        return {
          kind: 'listing',
          canonicalPath: `/${segment}`,
          listing: { ...key, ...texts, indexMinPosts: LISTING_INDEX_MIN_POSTS },
        };
      }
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
      if (design.status !== 'APPROVED') return { kind: 'not_found' };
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
    // da/mg/dn pages come with their modules.
    if (code !== 'pr') return { kind: 'not_found' };
    const post = await this.posts.findPublicEntity(publicId);
    // Deleted by its owner: gone for good (410). Hidden or draft: may come back (404).
    if (!post) return (await this.posts.isDeleted(publicId)) ? { kind: 'gone' } : { kind: 'not_found' };
    const canonicalPath = postPath(post);
    if (slug !== post.slug) return { kind: 'redirect', location: canonicalPath, statusCode: 301 };
    return { kind: 'post', canonicalPath, post: { publicId: post.publicId, status: post.status } };
  }

  /** Design listings with enough designs, every approved design and every designer with designs. */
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
