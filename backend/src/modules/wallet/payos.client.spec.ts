import { payosSignatureText, signPayos, verifyPayosSignature } from './payos.client.js';

describe('PayOS signatures', () => {
  const key = 'test-checksum-key';
  const data = {
    orderCode: 123,
    amount: 3000,
    description: 'VQRIO123',
    accountNumber: '12345678',
    reference: 'TF230204212323',
    transactionDateTime: '2023-02-04 18:25:00',
    currency: 'VND',
    paymentLinkId: '124c33293c43417ab7879e14c8d9eb18',
    code: '00',
    desc: 'Thành công',
    counterAccountBankId: '',
    counterAccountBankName: '',
    counterAccountName: null,
    counterAccountNumber: undefined,
    virtualAccountName: '',
    virtualAccountNumber: '',
  };

  it('sorts fields by name and writes null/undefined as empty', () => {
    const text = payosSignatureText({ b: 2, a: 'x', c: null, d: undefined });
    expect(text).toBe('a=x&b=2&c=&d=');
  });

  it('accepts the signature made with the same key and data', () => {
    const signature = signPayos(key, data);
    expect(verifyPayosSignature(key, data, signature)).toBe(true);
  });

  it('rejects changed data, another key or a malformed signature', () => {
    const signature = signPayos(key, data);
    expect(verifyPayosSignature(key, { ...data, amount: 300000 }, signature)).toBe(false);
    expect(verifyPayosSignature('other', data, signature)).toBe(false);
    expect(verifyPayosSignature(key, data, 'abc')).toBe(false);
    expect(verifyPayosSignature('', data, signature)).toBe(false);
  });

  it('signs payment-link requests over the five documented fields', () => {
    const signed = { amount: 50000, cancelUrl: 'https://x/c', description: 'NDQ100001', orderCode: 100001, returnUrl: 'https://x/r' };
    expect(payosSignatureText(signed)).toBe(
      'amount=50000&cancelUrl=https://x/c&description=NDQ100001&orderCode=100001&returnUrl=https://x/r',
    );
  });
});
