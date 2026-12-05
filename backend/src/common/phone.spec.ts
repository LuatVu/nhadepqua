import { VN_PHONE_PATTERN, normalizePhone } from './phone.js';

describe('normalizePhone', () => {
  it.each([
    ['0912345678', '0912345678'],
    ['0912 345 678', '0912345678'],
    ['0912.345.678', '0912345678'],
    ['+84 912 345 678', '0912345678'],
    ['84912345678', '0912345678'],
    ['(024) 3825-1234', '02438251234'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
    expect(VN_PHONE_PATTERN.test(normalizePhone(input))).toBe(true);
  });

  it.each(['12345', '0912abc678', '091234567890', ''])('rejects %s', (input) => {
    expect(VN_PHONE_PATTERN.test(normalizePhone(input))).toBe(false);
  });
});
