import { bigintTransformer, numericTransformer } from './transformers.js';

describe('bigintTransformer', () => {
  it('converts a pg bigint string to a number', () => {
    expect(bigintTransformer.from('4200000000')).toBe(4_200_000_000);
  });

  it('keeps null', () => {
    expect(bigintTransformer.from(null)).toBeNull();
  });

  it('makes money add up instead of concatenating', () => {
    const a = bigintTransformer.from('500000') as number;
    const b = bigintTransformer.from('200000') as number;
    expect(a + b).toBe(700_000);
  });

  it('rejects values outside the safe integer range', () => {
    expect(() => bigintTransformer.from('9007199254740993')).toThrow(RangeError);
  });
});

describe('numericTransformer', () => {
  it('converts a pg numeric string to a number', () => {
    expect(numericTransformer.from('68.50')).toBe(68.5);
  });

  it('keeps null', () => {
    expect(numericTransformer.from(null)).toBeNull();
  });
});
