import { describe, expect, it } from 'vitest';
import { buildDesignListingLookup, designListingSlug, designListingTexts } from './design-listing.js';
import { makeCatalog } from './test-catalog.js';

describe('design listings', () => {
  const catalog = makeCatalog();

  it('maps /mau-nha, /mau-{house type} and /mau-nha-{style} (seo.md)', () => {
    const lookup = buildDesignListingLookup(catalog);
    expect(lookup.get('mau-nha')).toEqual({ houseType: null, style: null });
    expect(lookup.get('mau-nha-ong')).toEqual({ houseType: 'NHA_ONG', style: null });
    expect(lookup.get('mau-biet-thu')).toEqual({ houseType: 'BIET_THU', style: null });
    expect(lookup.get('mau-nha-hien-dai')).toEqual({ houseType: null, style: 'HIEN_DAI' });
    expect(lookup.size).toBe(4);
  });

  it('refuses a style slug that collides with a house type page', () => {
    const clash = makeCatalog();
    clash.designStyles.push({ code: 'ONG', label: 'Ống', slug: 'ong', sortOrder: 9, isActive: true });
    clash.designStyleByCode.set('ONG', clash.designStyles.at(-1)!);
    expect(() => buildDesignListingLookup(clash)).toThrow(/mau-nha-ong/);
  });

  it('builds headings and breadcrumbs', () => {
    const texts = designListingTexts({ houseType: 'NHA_ONG', style: null }, catalog);
    expect(texts.h1).toBe('Mẫu nhà ống đẹp');
    expect(texts.breadcrumbs.map((b) => b.path)).toEqual(['/mau-nha', '/mau-nha-ong']);
    expect(designListingSlug({ houseType: null, style: 'HIEN_DAI' }, catalog)).toBe('mau-nha-hien-dai');
  });
});
