import { matchLegacyPath } from './legacy-paths.js';
import { normalizePath } from './seo.service.js';
import { makeCatalog } from './test-catalog.js';

const catalog = makeCatalog();
const match = (path: string) => matchLegacyPath(normalizePath(path).split('/').filter(Boolean), catalog);

describe('old site URLs', () => {
  it.each([
    ['/mua-ban-nha-dat/ha-noi', { propertyType: null, provinceCode: '01', wardCode: null }],
    ['/mua-ban-nha-dat/can-ho-chung-cu', { propertyType: 'CHCC', provinceCode: null, wardCode: null }],
    ['/mua-ban-nha-dat/ha-noi/phuong-ba-dinh', { provinceCode: '01', wardCode: '00004' }],
    ['/mua-ban-nha-dat/ha-noi/ba-dinh/can-ho-chung-cu', { propertyType: 'CHCC', wardCode: '00004' }],
    ['/cho-thue-nha-dat/ha-noi/nha-rieng/', { transactionType: 'RENT', propertyType: 'NHA_RIENG' }],
  ])('%s maps to a flat listing', (path, expected) => {
    const result = match(path);
    expect(result?.kind).toBe('listing');
    expect(result?.kind === 'listing' && result.key).toMatchObject(expected);
  });

  it('old post and landing details are gone (410)', () => {
    expect(match('/ban-nha-dep-quan-ba-dinh-1712345678901')).toEqual({ kind: 'gone' });
    expect(match('/post/123')).toEqual({ kind: 'gone' });
    expect(match('/du-an/abc')).toEqual({ kind: 'gone' });
  });

  it('ambiguous or unknown segments are not guessed', () => {
    expect(match('/cho-thue-nha-dat/ho-chi-minh/ba-to')).toBeNull(); // two wards
    expect(match('/mua-ban-nha-dat/ha-noi/khong-co')).toBeNull();
    expect(match('/mua-ban-nha-dat/ha-noi/ha-noi')).toBeNull();
    expect(match('/tin-tuc/abc')).toBeNull();
  });

  it('normalizes paths', () => {
    expect(normalizePath('//mua-ban-nha-dat//ha-noi/')).toBe('/mua-ban-nha-dat/ha-noi');
    expect(normalizePath('/%E1%BA%A1')).toBe('/ạ');
  });
});
