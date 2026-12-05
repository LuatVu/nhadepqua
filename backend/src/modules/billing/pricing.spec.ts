import { percentToBasisPoints, weightedPrice } from './pricing.js';

describe('weightedPrice (D6, D8)', () => {
  it('multiplies base, months and percent', () => {
    expect(weightedPrice(2_000_000, 1, '100.00')).toBe(2_000_000);
    expect(weightedPrice(2_000_000, 3, '95.00')).toBe(5_700_000);
    expect(weightedPrice(2_000_000, 6, '87.50')).toBe(10_500_000);
    expect(weightedPrice(800_000, 6, '87.5')).toBe(4_200_000);
  });

  it('rounds to the nearest 1.000đ, 500đ rounds up', () => {
    expect(weightedPrice(10_500, 1, '100')).toBe(11_000);
    expect(weightedPrice(10_499, 1, '100')).toBe(10_000);
    expect(weightedPrice(333_333, 1, '33.33')).toBe(111_000); // 111 099.89
    expect(weightedPrice(1_001, 1, '50')).toBe(1_000); // 500.5 → 1 000
    expect(weightedPrice(999, 1, '50')).toBe(0); // 499.5 → 0
  });

  it('accepts bigint and string bases (bigint columns)', () => {
    expect(weightedPrice('1000000', 3, '95.00')).toBe(2_850_000);
    expect(weightedPrice(1_000_000n, 1, 100)).toBe(1_000_000);
  });

  it('rejects malformed or out-of-range percents', () => {
    expect(() => percentToBasisPoints('0')).toThrow();
    expect(() => percentToBasisPoints('100.01')).toThrow();
    expect(() => percentToBasisPoints('12.345')).toThrow();
    expect(() => percentToBasisPoints('abc')).toThrow();
    expect(percentToBasisPoints('7.5')).toBe(750n);
  });
});
