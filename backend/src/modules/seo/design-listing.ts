import type { CatalogSnapshot } from '../catalog/catalog.service.js';
import { type Breadcrumb, ListingSlugCollisionError, OBJECT_PATH_RE } from './listing-lookup.js';

/** One design listing page (T19): /mau-nha, /mau-{house type}, /mau-nha-{style}. */
export interface DesignListingKey {
  houseType: string | null;
  style: string | null;
}

export const ALL_DESIGNS_SLUG = 'mau-nha';

export function designListingSlug(key: DesignListingKey, catalog: CatalogSnapshot): string {
  if (key.houseType) return `mau-${catalog.designHouseTypeByCode.get(key.houseType)?.slug ?? ''}`;
  if (key.style) return `mau-nha-${catalog.designStyleByCode.get(key.style)?.slug ?? ''}`;
  return ALL_DESIGNS_SLUG;
}

/** Every design listing page by slug. Throws on duplicate slugs, like the post listings. */
export function buildDesignListingLookup(catalog: CatalogSnapshot): Map<string, DesignListingKey> {
  const lookup = new Map<string, DesignListingKey>();
  const add = (key: DesignListingKey) => {
    const slug = designListingSlug(key, catalog);
    if (lookup.has(slug) || OBJECT_PATH_RE.test(slug)) {
      throw new ListingSlugCollisionError(`Design listing slug "${slug}" is used twice or looks like an object page`);
    }
    lookup.set(slug, key);
  };
  add({ houseType: null, style: null });
  // Turned-off entries keep their pages (UC-ADMIN-08).
  for (const code of catalog.designHouseTypeByCode.keys()) add({ houseType: code, style: null });
  for (const code of catalog.designStyleByCode.keys()) add({ houseType: null, style: code });
  return lookup;
}

export interface DesignListingTexts {
  h1: string;
  description: string;
  breadcrumbs: Breadcrumb[];
}

export function designListingTexts(key: DesignListingKey, catalog: CatalogSnapshot): DesignListingTexts {
  const root: Breadcrumb = { name: 'Mẫu nhà', path: `/${ALL_DESIGNS_SLUG}` };
  if (key.houseType) {
    const label = catalog.designHouseTypeByCode.get(key.houseType)?.label ?? '';
    return {
      h1: `Mẫu ${label.toLowerCase()} đẹp`,
      description: `Mẫu ${label.toLowerCase()} đẹp kèm ảnh phối cảnh, bản vẽ mặt bằng tải miễn phí và chi phí xây dựng ước tính. Lọc theo số tầng, kích thước đất, phong cách.`,
      breadcrumbs: [root, { name: label, path: `/${designListingSlug(key, catalog)}` }],
    };
  }
  if (key.style) {
    const label = catalog.designStyleByCode.get(key.style)?.label ?? '';
    return {
      h1: `Mẫu nhà phong cách ${label.toLowerCase()}`,
      description: `Mẫu nhà phong cách ${label.toLowerCase()} kèm ảnh phối cảnh, bản vẽ tải miễn phí và nội thất gợi ý.`,
      breadcrumbs: [root, { name: label, path: `/${designListingSlug(key, catalog)}` }],
    };
  }
  return {
    h1: 'Mẫu nhà đẹp',
    description:
      'Mẫu nhà ống, nhà phố, biệt thự, nhà cấp 4 đẹp kèm ảnh phối cảnh, bản vẽ mặt bằng tải miễn phí và chi phí xây dựng ước tính.',
    breadcrumbs: [root],
  };
}
