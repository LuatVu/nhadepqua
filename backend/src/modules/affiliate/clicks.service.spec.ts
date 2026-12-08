import { describe, expect, it } from 'vitest';
import { sessionHash } from './clicks.service.js';

describe('sessionHash', () => {
  const day = new Date('2026-12-08T10:00:00Z');

  it('is stable for one visitor on one day and keeps no raw IP', () => {
    const a = sessionHash('salt', { ip: '1.2.3.4', userAgent: 'UA' }, day);
    expect(sessionHash('salt', { ip: '1.2.3.4', userAgent: 'UA' }, new Date('2026-12-08T23:00:00Z'))).toBe(a);
    expect(a).not.toContain('1.2.3.4');
    expect(a).toHaveLength(32);
  });

  it('changes with the day, the visitor and the salt', () => {
    const a = sessionHash('salt', { ip: '1.2.3.4', userAgent: 'UA' }, day);
    expect(sessionHash('salt', { ip: '1.2.3.4', userAgent: 'UA' }, new Date('2026-12-09T10:00:00Z'))).not.toBe(a);
    expect(sessionHash('salt', { ip: '1.2.3.5', userAgent: 'UA' }, day)).not.toBe(a);
    expect(sessionHash('other', { ip: '1.2.3.4', userAgent: 'UA' }, day)).not.toBe(a);
  });
});
