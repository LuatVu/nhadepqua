import type { TransactionType } from '../catalog/catalog.labels.js';
import type { CatalogSnapshot } from '../catalog/catalog.service.js';
import type { ListingKey } from './listing-lookup.js';

/**
 * URLs of the old site (PROJECT_CONTEXT 4.2). No data was migrated (Q10):
 * - listing pages /mua-ban-nha-dat/{province|type}/{ward}/{type}... -> 301 to the flat URL
 * - post details /{slug}-{13-digit millis}, /post/{id} and landing pages /du-an/{id} -> 410
 */
const LEGACY_LISTING_ROOTS: Record<string, TransactionType> = {
  'mua-ban-nha-dat': 'SELL',
  'cho-thue-nha-dat': 'RENT',
};

const LEGACY_POST_RE = /^[a-z0-9-]+-\d{13}$/;
const WARD_PREFIX_RE = /^(phuong|xa|dac-khu)-/;
const WARD_CODE_SUFFIX_RE = /-\d{4,6}$/;

export type LegacyMatch = { kind: 'listing'; key: ListingKey } | { kind: 'gone' } | null;

export function matchLegacyPath(segments: string[], catalog: CatalogSnapshot): LegacyMatch {
  if (segments.length === 1 && LEGACY_POST_RE.test(segments[0])) return { kind: 'gone' };
  if (segments.length === 2 && (segments[0] === 'post' || segments[0] === 'du-an')) {
    return { kind: 'gone' };
  }
  const transactionType = LEGACY_LISTING_ROOTS[segments[0]];
  if (!transactionType || segments.length < 2 || segments.length > 4) return null;

  const key: ListingKey = { transactionType, propertyType: null, provinceCode: null, wardCode: null };
  for (const segment of segments.slice(1)) {
    const type = catalog.propertyTypes.find((t) => t.slug === segment);
    if (type && !key.propertyType) {
      key.propertyType = type.code;
      continue;
    }
    const province = catalog.provinces.find((p) => p.slug === segment);
    if (province && !key.provinceCode) {
      key.provinceCode = province.code;
      continue;
    }
    if (key.provinceCode && !key.wardCode) {
      const ward = findWard(catalog, key.provinceCode, segment);
      if (ward) {
        key.wardCode = ward;
        continue;
      }
    }
    return null;
  }
  return { kind: 'listing', key };
}

/** Old ward segments may lack the phuong-/xa- prefix or the -{code} disambiguation suffix. */
function findWard(catalog: CatalogSnapshot, provinceCode: string, segment: string): string | null {
  const wards = catalog.wardsByProvince.get(provinceCode) ?? [];
  const exact = wards.find((w) => w.slug === segment);
  if (exact) return exact.code;
  const bare = (slug: string) => slug.replace(WARD_PREFIX_RE, '').replace(WARD_CODE_SUFFIX_RE, '');
  const target = bare(segment);
  const matches = wards.filter((w) => bare(w.slug) === target);
  return matches.length === 1 ? matches[0].code : null;
}
