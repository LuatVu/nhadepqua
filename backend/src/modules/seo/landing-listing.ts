import type { CatalogSnapshot } from '../catalog/catalog.service.js';
import { KIND_LISTING_LABELS, KIND_LISTING_ROOTS, LANDING_KINDS, type LandingKind } from '../projects/landing-rules.js';
import { type Breadcrumb, ListingSlugCollisionError, OBJECT_PATH_RE } from './listing-lookup.js';

/** One landing page listing (L6): /du-an, /du-an-{province}, /moi-gioi..., /doanh-nghiep... No ward pages. */
export interface LandingListingKey {
  kind: LandingKind;
  provinceCode: string | null;
}

export function landingListingSlug(key: LandingListingKey, catalog: CatalogSnapshot): string {
  const root = KIND_LISTING_ROOTS[key.kind];
  return key.provinceCode ? `${root}-${catalog.provinceByCode.get(key.provinceCode)?.slug ?? ''}` : root;
}

export function buildLandingListingLookup(catalog: CatalogSnapshot): Map<string, LandingListingKey> {
  const lookup = new Map<string, LandingListingKey>();
  const add = (key: LandingListingKey) => {
    const slug = landingListingSlug(key, catalog);
    if (lookup.has(slug) || OBJECT_PATH_RE.test(slug)) {
      throw new ListingSlugCollisionError(`Landing listing slug "${slug}" is used twice or looks like an object page`);
    }
    lookup.set(slug, key);
  };
  for (const kind of LANDING_KINDS) {
    add({ kind, provinceCode: null });
    for (const province of catalog.provinces) add({ kind, provinceCode: province.code });
  }
  return lookup;
}

const NOUNS: Record<LandingKind, string> = {
  PROJECT: 'Dự án bất động sản',
  AGENT_PAGE: 'Môi giới bất động sản',
  BUSINESS_PAGE: 'Doanh nghiệp bất động sản',
};

const DESCRIPTIONS: Record<LandingKind, (place: string) => string> = {
  PROJECT: (place) =>
    `Dự án căn hộ, nhà liền kề, biệt thự, đất nền ${place}: chủ đầu tư, giá bán, tiện ích, tình trạng mở bán và tin đăng trong dự án.`,
  AGENT_PAGE: (place) => `Môi giới bất động sản ${place}: khu vực hoạt động, tin đang đăng và liên hệ trực tiếp.`,
  BUSINESS_PAGE: (place) => `Doanh nghiệp, sàn giao dịch bất động sản ${place}: giới thiệu, dự án, tin đang đăng và liên hệ.`,
};

export interface LandingListingTexts {
  h1: string;
  description: string;
  breadcrumbs: Breadcrumb[];
}

export function landingListingTexts(key: LandingListingKey, catalog: CatalogSnapshot): LandingListingTexts {
  const root: Breadcrumb = { name: KIND_LISTING_LABELS[key.kind], path: `/${KIND_LISTING_ROOTS[key.kind]}` };
  const province = key.provinceCode ? catalog.provinceByCode.get(key.provinceCode) : undefined;
  if (province) {
    return {
      h1: `${NOUNS[key.kind]} tại ${province.name}`,
      description: DESCRIPTIONS[key.kind](`tại ${province.name}`),
      breadcrumbs: [root, { name: province.name, path: `/${landingListingSlug(key, catalog)}` }],
    };
  }
  return { h1: NOUNS[key.kind], description: DESCRIPTIONS[key.kind]('trên toàn quốc'), breadcrumbs: [root] };
}
