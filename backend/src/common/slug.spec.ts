import { slugify } from './slug.js';

describe('slugify', () => {
  it('removes Vietnamese accents and đ', () => {
    expect(slugify('Bán căn hộ 2PN Đống Đa')).toBe('ban-can-ho-2pn-dong-da');
    expect(slugify('Nhà riêng ở Quận Hoàn Kiếm, Hà Nội')).toBe('nha-rieng-o-quan-hoan-kiem-ha-noi');
  });

  it('collapses symbols and trims dashes', () => {
    expect(slugify('  --Giá 5,5 tỷ!!! (thương lượng)-- ')).toBe('gia-5-5-ty-thuong-luong');
  });

  it('cuts long text at a word boundary', () => {
    const slug = slugify('can ho cao cap view song sai gon '.repeat(10), 40);
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith('-')).toBe(false);
  });
});
