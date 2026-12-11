import { describe, expect, it } from 'vitest';
import {
  type SectionInput,
  checkSections,
  landingPath,
  pointFromMapsLink,
  sectionUploadIds,
  storeSections,
  unsafeLinks,
  youtubeId,
} from './landing-rules.js';

const uid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

describe('landing rules', () => {
  it('builds the public path from kind, slug and public id', () => {
    expect(landingPath({ kind: 'PROJECT', slug: 'song-hong-garden', publicId: 45 })).toBe('/song-hong-garden-da45');
    expect(landingPath({ kind: 'AGENT_PAGE', slug: 'tran-van-binh', publicId: 7 })).toBe('/tran-van-binh-mg7');
    expect(landingPath({ kind: 'BUSINESS_PAGE', slug: 'dia-oc-abc', publicId: 9 })).toBe('/dia-oc-abc-dn9');
  });

  it('reads YouTube ids and refuses other sites', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://vimeo.com/123')).toBeNull();
    expect(youtubeId('javascript:alert(1)')).toBeNull();
    expect(youtubeId('https://youtu.be/short')).toBeNull();
  });

  it('allows only site paths and https links in Markdown', () => {
    expect(unsafeLinks('[a](/du-an) [b](https://x.vn)')).toEqual([]);
    expect(unsafeLinks('[a](javascript:alert(1)) [b](http://x.vn) [c](//evil.com)')).toEqual(['javascript:alert(1', 'http://x.vn', '//evil.com']);
  });

  it('reports what each block type needs', () => {
    const sections: SectionInput[] = [
      { type: 'TEXT', body: '  ' },
      { type: 'IMAGE' },
      { type: 'GALLERY', images: [{ uploadId: uid(1) }] },
      { type: 'AMENITIES', items: [] },
      { type: 'PRICE_TABLE', columns: ['Loại', 'Giá'], rows: [['2PN']] },
      { type: 'VIDEO', videoUrl: 'https://vimeo.com/1' },
      { type: 'MAP' },
      { type: 'MAP' },
    ];
    const fields = checkSections(sections).map((p) => p.field);
    expect(fields).toEqual([
      'sections',
      'sections.0.body',
      'sections.1.imageUploadId',
      'sections.2.images',
      'sections.3.items',
      'sections.4.rows',
      'sections.5.videoUrl',
    ]);
  });

  it('limits blocks and images', () => {
    const many: SectionInput[] = Array.from({ length: 31 }, () => ({ type: 'MAP' as const }));
    expect(checkSections(many).some((p) => p.message.includes('30 khối'))).toBe(true);
    const galleries: SectionInput[] = Array.from({ length: 6 }, (_, g) => ({
      type: 'GALLERY' as const,
      images: Array.from({ length: 11 }, (_, i) => ({ uploadId: uid(g * 100 + i) })),
    }));
    expect(sectionUploadIds(galleries)).toHaveLength(66);
    expect(checkSections(galleries).some((p) => p.message.includes('60 ảnh'))).toBe(true);
  });

  it('stores images by key, trims text and keeps the video id only', () => {
    const images = new Map([[uid(1), { key: 'landing/a.webp', width: 800, height: 600 }]]);
    const stored = storeSections(
      [
        { type: 'TEXT_IMAGE', title: ' Sống xanh ', body: 'Nội dung', imageUploadId: uid(1), imageRight: false, background: 'SOFT' },
        { type: 'VIDEO', videoUrl: 'https://youtu.be/dQw4w9WgXcQ', title: '' },
      ],
      images,
    );
    expect(stored).toEqual([
      {
        type: 'TEXT_IMAGE',
        background: 'SOFT',
        title: 'Sống xanh',
        body: 'Nội dung',
        image: { key: 'landing/a.webp', width: 800, height: 600 },
        imageRight: false,
      },
      { type: 'VIDEO', background: 'WHITE', title: null, videoId: 'dQw4w9WgXcQ' },
    ]);
  });

  it('reads the point of a Google Maps link', () => {
    expect(pointFromMapsLink('https://www.google.com/maps/place/X/@21.0452,105.8481,17z')).toEqual({ latitude: 21.0452, longitude: 105.8481 });
    expect(pointFromMapsLink('https://maps.google.com/?q=10.7769,106.7009')).toEqual({ latitude: 10.7769, longitude: 106.7009 });
    expect(pointFromMapsLink('https://www.google.com/maps/place/X/data=!3d21.03!4d105.85')).toEqual({ latitude: 21.03, longitude: 105.85 });
    expect(pointFromMapsLink('https://maps.app.goo.gl/abc')).toBeNull();
  });
});
