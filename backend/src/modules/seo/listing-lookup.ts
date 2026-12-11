import { TRANSACTION_TYPES, type TransactionType } from '../catalog/catalog.labels.js';
import type { CatalogSnapshot } from '../catalog/catalog.service.js';

/** One listing page (T19): /{tx}-{type|nha-dat}[-{province}[-{ward}]] */
export interface ListingKey {
  transactionType: TransactionType;
  propertyType: string | null;
  provinceCode: string | null;
  wardCode: string | null;
}

export const ALL_TYPES_SLUG = 'nha-dat';

/** Object pages end with -{code}{public_id} (seo.md); listing slugs must never look like that. */
export const OBJECT_PATH_RE = /^(.+)-(pr|md|da|mg|dn|tk)(\d+)$/;

export class ListingSlugCollisionError extends Error {}

export function listingSlug(key: ListingKey, catalog: CatalogSnapshot): string {
  const parts: string[] = [TRANSACTION_TYPES[key.transactionType].urlPrefix];
  parts.push(
    key.propertyType ? (catalog.propertyTypeByCode.get(key.propertyType)?.slug ?? '') : ALL_TYPES_SLUG,
  );
  if (key.provinceCode) parts.push(catalog.provinceByCode.get(key.provinceCode)?.slug ?? '');
  if (key.wardCode) parts.push(catalog.wardByCode.get(key.wardCode)?.slug ?? '');
  return parts.join('-');
}

export function listingKeyId(key: ListingKey): string {
  return [key.transactionType, key.propertyType, key.provinceCode, key.wardCode].join('|');
}

/**
 * Every valid listing combination, keyed by slug (about 2 x 9 x 3,356 = 60k entries).
 * Throws when two combinations produce the same slug or a slug looks like an object page:
 * fix the catalog slugs instead of guessing (seo.md).
 */
export function buildListingLookup(catalog: CatalogSnapshot): Map<string, ListingKey> {
  const lookup = new Map<string, ListingKey>();
  // Turned-off types keep their pages (UC-ADMIN-08): old links and indexed URLs do not break.
  const typeCodes: (string | null)[] = [null, ...catalog.propertyTypeByCode.keys()];
  const add = (key: ListingKey) => {
    const slug = listingSlug(key, catalog);
    const existing = lookup.get(slug);
    if (existing) {
      throw new ListingSlugCollisionError(
        `Listing slug "${slug}" is produced by ${listingKeyId(existing)} and ${listingKeyId(key)}`,
      );
    }
    if (OBJECT_PATH_RE.test(slug)) {
      throw new ListingSlugCollisionError(`Listing slug "${slug}" looks like an object page`);
    }
    lookup.set(slug, key);
  };
  for (const transactionType of Object.keys(TRANSACTION_TYPES) as TransactionType[]) {
    for (const propertyType of typeCodes) {
      add({ transactionType, propertyType, provinceCode: null, wardCode: null });
      for (const province of catalog.provinces) {
        add({ transactionType, propertyType, provinceCode: province.code, wardCode: null });
        for (const ward of catalog.wardsByProvince.get(province.code) ?? []) {
          add({ transactionType, propertyType, provinceCode: province.code, wardCode: ward.code });
        }
      }
    }
  }
  return lookup;
}

export interface Breadcrumb {
  name: string;
  path: string;
}

export interface ListingTexts {
  h1: string;
  description: string;
  breadcrumbs: Breadcrumb[];
}

/** Heading, meta description and breadcrumbs of a listing page. */
export function listingTexts(key: ListingKey, catalog: CatalogSnapshot): ListingTexts {
  const tx = TRANSACTION_TYPES[key.transactionType].label;
  const type = key.propertyType ? catalog.propertyTypeByCode.get(key.propertyType) : undefined;
  const typeLabel = type ? type.label.toLowerCase() : 'nhà đất';
  const province = key.provinceCode ? catalog.provinceByCode.get(key.provinceCode) : undefined;
  const ward = key.wardCode ? catalog.wardByCode.get(key.wardCode) : undefined;
  const place = ward
    ? `${ward.fullName}, ${province?.name ?? ''}`
    : province
      ? province.name
      : 'toàn quốc';
  const where = ward || province ? `tại ${place}` : place;
  const h1 = `${tx} ${typeLabel} ${where}`;
  const action = key.transactionType === 'SELL' ? 'mua bán' : 'cho thuê';
  const description =
    `Tin ${action} ${typeLabel} ${where} mới nhất: giá, diện tích, hình ảnh thật, ` +
    `liên hệ trực tiếp chủ nhà và môi giới trên Nhà Đẹp Quá.`;

  const crumb = (k: ListingKey, name: string) => ({ name, path: `/${listingSlug(k, catalog)}` });
  const base = { transactionType: key.transactionType, propertyType: key.propertyType };
  const breadcrumbs: Breadcrumb[] = [{ name: 'Trang chủ', path: '/' }];
  breadcrumbs.push(
    crumb({ ...base, provinceCode: null, wardCode: null }, `${tx} ${typeLabel}`),
  );
  if (province) {
    breadcrumbs.push(
      crumb({ ...base, provinceCode: province.code, wardCode: null }, province.name),
    );
  }
  if (ward && province) {
    breadcrumbs.push(crumb({ ...base, provinceCode: province.code, wardCode: ward.code }, ward.fullName));
  }
  return { h1, description, breadcrumbs };
}
