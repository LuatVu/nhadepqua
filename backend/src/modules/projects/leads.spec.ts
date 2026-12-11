import { MAX_MAIL_ATTEMPTS, retryDelayMinutes } from '../notifications/mail.service.js';
import { csvCell, leadEmailText } from './leads.service.js';

describe('csvCell', () => {
  it('quotes values and doubles inner quotes', () => {
    expect(csvCell('Nguyễn "An"')).toBe('"Nguyễn ""An"""');
  });

  it('defuses spreadsheet formulas typed into the form', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell('+84912345678')).toBe('"\'+84912345678"');
    expect(csvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(csvCell('0912345678')).toBe('"0912345678"');
  });
});

describe('leadEmailText', () => {
  it('names the page, the person, the need and links to the leads page', () => {
    const text = leadEmailText({
      pageTitle: 'Sông Hồng Garden',
      fullName: 'Trần Bình',
      phone: '0987654321',
      need: 'RENT',
      message: null,
      link: 'https://nhadepqua.com.vn/khach-dang-ky',
    });
    expect(text).toContain('Sông Hồng Garden');
    expect(text).toContain('Trần Bình');
    expect(text).toContain('0987654321');
    expect(text).toContain('Thuê');
    expect(text).toContain('https://nhadepqua.com.vn/khach-dang-ky');
  });
});

describe('mail retry', () => {
  it('waits longer after each failure', () => {
    const delays = Array.from({ length: MAX_MAIL_ATTEMPTS - 1 }, (_, i) => retryDelayMinutes(i + 1));
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(delays[0]).toBeGreaterThan(0);
  });
});
