import { IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class ResolveQuery {
  /** Path without query string, starting with "/" */
  @IsString() @MaxLength(500) @Matches(/^\//) path: string;
}

export class SitemapPostsQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) chunk?: number;
}

export class BreadcrumbDto {
  name: string;
  path: string;
}

export class ResolvedListingDto {
  transactionType: string;
  /** Property type code, null = all types */
  propertyType: string | null;
  provinceCode: string | null;
  wardCode: string | null;
  h1: string;
  /** Page title: the custom one (UC-ADMIN-06) or the h1 */
  title: string;
  description: string;
  /** Custom intro in limited Markdown, shown under the list on page 1 */
  intro: string | null;
  breadcrumbs: BreadcrumbDto[];
  /** Listing pages with fewer visible posts than this are noindex and left out of the sitemap */
  indexMinPosts: number;
}

export class ResolvedDesignListingDto {
  /** Design house type code, null = every type */
  houseType: string | null;
  style: string | null;
  h1: string;
  /** Page title: the custom one (UC-ADMIN-06) or the h1 */
  title: string;
  description: string;
  /** Custom intro in limited Markdown, shown under the list on page 1 */
  intro: string | null;
  breadcrumbs: BreadcrumbDto[];
  /** Design listing pages with fewer approved designs than this are noindex */
  indexMinDesigns: number;
}

export class ResolvedLandingListingDto {
  /** PROJECT, AGENT_PAGE or BUSINESS_PAGE */
  kind: string;
  provinceCode: string | null;
  h1: string;
  /** Page title: the custom one (UC-ADMIN-06) or the h1 */
  title: string;
  description: string;
  /** Custom intro in limited Markdown, shown under the list on page 1 */
  intro: string | null;
  breadcrumbs: BreadcrumbDto[];
  /** Listing pages with fewer live pages than this are noindex and left out of the sitemap */
  indexMin: number;
}

export class ResolvedDesignerListingDto {
  h1: string;
  /** Page title: the custom one (UC-ADMIN-06) or the h1 */
  title: string;
  description: string;
  /** Custom intro in limited Markdown, shown under the list on page 1 */
  intro: string | null;
  breadcrumbs: BreadcrumbDto[];
  /** With fewer listed designers than this the page is noindex and left out of the sitemap */
  indexMin: number;
}

export class ResolvedLandingDto {
  /** PROJECT, AGENT_PAGE or BUSINESS_PAGE */
  kind: string;
  publicId: number;
  /** PUBLISHED or EXPIRED (notice + noindex) */
  status: string;
  /** page: the landing page; posts: its full post list /{slug}-da{id}/tin-dang */
  view: 'page' | 'posts';
}

export class ResolvedObjectDto {
  publicId: number;
}

export class ResolvedPostDto {
  publicId: number;
  /** PUBLISHED or EXPIRED */
  status: string;
}

/**
 * What a public root path is (seo.md "Thứ tự xử lý"). The web proxy turns it into a status code:
 * listing/post = 200, redirect = 301/308 to location, gone = 410, not_found = 404.
 */
export class ResolveResultDto {
  kind:
    | 'listing'
    | 'post'
    | 'design-listing'
    | 'design'
    | 'designer'
    | 'designer-listing'
    | 'landing-listing'
    | 'landing'
    | 'redirect'
    | 'gone'
    | 'not_found';
  canonicalPath?: string;
  listing?: ResolvedListingDto;
  post?: ResolvedPostDto;
  designListing?: ResolvedDesignListingDto;
  /** kind design */
  design?: ResolvedObjectDto;
  /** kind designer */
  designer?: ResolvedObjectDto;
  /** kind designer-listing (/nha-thiet-ke) */
  designerListing?: ResolvedDesignerListingDto;
  /** kind landing-listing */
  landingListing?: ResolvedLandingListingDto;
  /** kind landing */
  landing?: ResolvedLandingDto;
  location?: string;
  statusCode?: number;
}

export class ResolveResponseDto {
  data: ResolveResultDto;
}

export class SitemapEntryDto {
  path: string;
  lastModified: string;
}

export class SitemapIndexDto {
  /** Number of post sitemap chunks (0..n-1) */
  postChunks: number;
}

export class SitemapIndexResponseDto {
  data: SitemapIndexDto;
}

export class SitemapEntriesResponseDto {
  data: SitemapEntryDto[];
}
