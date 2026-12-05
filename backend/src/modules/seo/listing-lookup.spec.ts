import {
  ListingSlugCollisionError,
  buildListingLookup,
  listingSlug,
  listingTexts,
} from './listing-lookup.js';
import { makeCatalog } from './test-catalog.js';

describe('listing lookup (T19 flat URLs)', () => {
  const catalog = makeCatalog();

  it('contains every combination: 2 tx x (1 + types) x (1 + provinces + wards)', () => {
    const lookup = buildListingLookup(catalog);
    expect(lookup.size).toBe(2 * 3 * (1 + 2 + 4));
  });

  it('maps slugs to keys and back', () => {
    const lookup = buildListingLookup(catalog);
    const key = lookup.get('mua-ban-can-ho-chung-cu-ha-noi-phuong-ba-dinh');
    expect(key).toEqual({
      transactionType: 'SELL',
      propertyType: 'CHCC',
      provinceCode: '01',
      wardCode: '00004',
    });
    expect(listingSlug(key!, catalog)).toBe('mua-ban-can-ho-chung-cu-ha-noi-phuong-ba-dinh');
    expect(lookup.get('cho-thue-nha-dat')).toMatchObject({ transactionType: 'RENT', propertyType: null });
  });

  it('stops on duplicate slugs instead of guessing', () => {
    const clash = makeCatalog([
      { code: '1', provinceCode: '01', name: 'A', fullName: 'Phường A', slug: 'phuong-a' },
      { code: '2', provinceCode: '01', name: 'Ă', fullName: 'Phường Ă', slug: 'phuong-a' },
    ]);
    expect(() => buildListingLookup(clash)).toThrow(ListingSlugCollisionError);
  });

  it('rejects slugs that look like object pages', () => {
    const bad = makeCatalog([
      { code: '1', provinceCode: '01', name: 'X', fullName: 'Phường X', slug: 'phuong-pr12' },
    ]);
    expect(() => buildListingLookup(bad)).toThrow(/object page/);
  });

  it('writes Vietnamese heading and breadcrumbs', () => {
    const texts = listingTexts(
      { transactionType: 'RENT', propertyType: 'NHA_RIENG', provinceCode: '01', wardCode: '00004' },
      catalog,
    );
    expect(texts.h1).toBe('Cho thuê nhà riêng tại Phường Ba Đình, Hà Nội');
    expect(texts.breadcrumbs.map((b) => b.path)).toEqual([
      '/',
      '/cho-thue-nha-rieng',
      '/cho-thue-nha-rieng-ha-noi',
      '/cho-thue-nha-rieng-ha-noi-phuong-ba-dinh',
    ]);
    expect(
      listingTexts({ transactionType: 'SELL', propertyType: null, provinceCode: null, wardCode: null }, catalog).h1,
    ).toBe('Mua bán nhà đất toàn quốc');
  });
});
