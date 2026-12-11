import type { LandingFeeAction } from '../billing/fees.service.js';

/** Page kinds (L1, L2) and the URL code of each (T19): /{slug}-da{id}, -mg{id}, -dn{id}. */
export const LANDING_KINDS = ['PROJECT', 'AGENT_PAGE', 'BUSINESS_PAGE'] as const;
export type LandingKind = (typeof LANDING_KINDS)[number];

export const KIND_CODES: Record<LandingKind, 'da' | 'mg' | 'dn'> = { PROJECT: 'da', AGENT_PAGE: 'mg', BUSINESS_PAGE: 'dn' };
export const KIND_BY_CODE: Record<string, LandingKind> = { da: 'PROJECT', mg: 'AGENT_PAGE', dn: 'BUSINESS_PAGE' };
export const KIND_LABELS: Record<LandingKind, string> = {
  PROJECT: 'Dự án',
  AGENT_PAGE: 'Trang môi giới',
  BUSINESS_PAGE: 'Trang doanh nghiệp',
};
/** Listing roots: /du-an, /moi-gioi, /doanh-nghiep and /{root}-{province} (L6: province only). */
export const KIND_LISTING_ROOTS: Record<LandingKind, string> = { PROJECT: 'du-an', AGENT_PAGE: 'moi-gioi', BUSINESS_PAGE: 'doanh-nghiep' };
export const KIND_LISTING_LABELS: Record<LandingKind, string> = { PROJECT: 'Dự án', AGENT_PAGE: 'Môi giới', BUSINESS_PAGE: 'Doanh nghiệp' };

export const PUBLISH_FEES: Record<LandingKind, LandingFeeAction> = {
  PROJECT: 'PROJECT_PUBLISH',
  AGENT_PAGE: 'AGENT_PAGE_PUBLISH',
  BUSINESS_PAGE: 'BUSINESS_PAGE_PUBLISH',
};
export const RENEW_FEES: Record<LandingKind, LandingFeeAction> = {
  PROJECT: 'PROJECT_RENEW',
  AGENT_PAGE: 'AGENT_PAGE_RENEW',
  BUSINESS_PAGE: 'BUSINESS_PAGE_RENEW',
};

export const PROJECT_STATUSES = ['UPCOMING', 'SELLING', 'HANDED_OVER'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  UPCOMING: 'Sắp mở bán',
  SELLING: 'Đang mở bán',
  HANDED_OVER: 'Đã bàn giao',
};

export function landingPath(page: { kind: LandingKind; slug: string; publicId: number }): string {
  return `/${page.slug}-${KIND_CODES[page.kind]}${page.publicId}`;
}

export const MAX_SECTIONS = 30;
export const MAX_SECTION_IMAGES = 60;
export const MAX_GALLERY_IMAGES = 12;
export const MIN_GALLERY_IMAGES = 2;
export const MAX_TABLE_COLUMNS = 6;
export const MAX_TABLE_ROWS = 30;
export const MAX_AMENITIES = 24;

export const SECTION_TYPES = ['TEXT', 'IMAGE', 'TEXT_IMAGE', 'GALLERY', 'AMENITIES', 'PRICE_TABLE', 'VIDEO', 'MAP'] as const;
export type SectionType = (typeof SECTION_TYPES)[number];
export const SECTION_BACKGROUNDS = ['WHITE', 'SOFT', 'BRAND'] as const;
export type SectionBackground = (typeof SECTION_BACKGROUNDS)[number];
export const AMENITY_ICONS = [
  'POOL',
  'PARK',
  'SCHOOL',
  'HOSPITAL',
  'MALL',
  'SECURITY',
  'GYM',
  'PARKING',
  'PLAYGROUND',
  'TRANSPORT',
  'RESTAURANT',
  'OTHER',
] as const;
export type AmenityIcon = (typeof AMENITY_ICONS)[number];

/** A section as the editor sends it: images by upload id. Fields not used by the type are ignored. */
export interface SectionInput {
  type: SectionType;
  background?: SectionBackground;
  title?: string | null;
  body?: string | null;
  imageUploadId?: string | null;
  imageRight?: boolean;
  caption?: string | null;
  images?: { uploadId: string; caption?: string | null }[];
  items?: { icon: AmenityIcon; label: string }[];
  columns?: string[];
  rows?: string[][];
  videoUrl?: string | null;
}

export interface StoredImage {
  key: string;
  width: number | null;
  height: number | null;
  caption?: string | null;
}

/** A section as stored in landing_pages.sections. */
export interface StoredSection {
  type: SectionType;
  background: SectionBackground;
  title: string | null;
  body?: string | null;
  image?: StoredImage | null;
  imageRight?: boolean;
  images?: StoredImage[];
  items?: { icon: AmenityIcon; label: string }[];
  columns?: string[];
  rows?: string[][];
  videoId?: string;
}

export interface SectionProblem {
  field: string;
  message: string;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** youtube.com/watch?v=, youtu.be/, /embed/, /shorts/ -> the 11-character video id, or null. */
export function youtubeId(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.replace(/^(www|m)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = parsed.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') id = parsed.searchParams.get('v');
    else {
      const match = /^\/(embed|shorts|live)\/([^/]+)/.exec(parsed.pathname);
      id = match?.[2] ?? null;
    }
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/** Markdown links must stay on the site or use https (no javascript:, data:, http:). */
export function unsafeLinks(markdown: string): string[] {
  const targets = [...markdown.matchAll(/\]\(([^)\s]*)\)/g)].map((m) => m[1]);
  return targets.filter((href) => !(href.startsWith('/') && !href.startsWith('//')) && !href.startsWith('https://'));
}

/**
 * Upload ids used by the sections, in order (to check they are the owner's LANDING_IMAGE
 * uploads before saving).
 */
export function sectionUploadIds(sections: SectionInput[]): string[] {
  return sections.flatMap((s) => {
    if (s.type === 'IMAGE' || s.type === 'TEXT_IMAGE') return s.imageUploadId ? [s.imageUploadId] : [];
    if (s.type === 'GALLERY') return (s.images ?? []).map((i) => i.uploadId);
    return [];
  });
}

/** Problems the editor must fix; field paths like "sections.3.title". Empty = valid. */
export function checkSections(sections: SectionInput[]): SectionProblem[] {
  const problems: SectionProblem[] = [];
  const add = (index: number, field: string, message: string) => problems.push({ field: `sections.${index}.${field}`, message });
  if (sections.length > MAX_SECTIONS) problems.push({ field: 'sections', message: `Tối đa ${MAX_SECTIONS} khối.` });
  if (sectionUploadIds(sections).length > MAX_SECTION_IMAGES) {
    problems.push({ field: 'sections', message: `Tối đa ${MAX_SECTION_IMAGES} ảnh trong các khối.` });
  }
  if (sections.filter((s) => s.type === 'MAP').length > 1) problems.push({ field: 'sections', message: 'Chỉ có một khối bản đồ.' });
  sections.forEach((s, i) => {
    const text = (value: string | null | undefined) => (value ?? '').trim();
    switch (s.type) {
      case 'TEXT':
        if (!text(s.body)) add(i, 'body', 'Nhập nội dung.');
        break;
      case 'IMAGE':
        if (!s.imageUploadId) add(i, 'imageUploadId', 'Chọn ảnh.');
        break;
      case 'TEXT_IMAGE':
        if (!text(s.body)) add(i, 'body', 'Nhập nội dung.');
        if (!s.imageUploadId) add(i, 'imageUploadId', 'Chọn ảnh.');
        break;
      case 'GALLERY': {
        const count = s.images?.length ?? 0;
        if (count < MIN_GALLERY_IMAGES || count > MAX_GALLERY_IMAGES) {
          add(i, 'images', `Bộ ảnh cần từ ${MIN_GALLERY_IMAGES} đến ${MAX_GALLERY_IMAGES} ảnh.`);
        }
        break;
      }
      case 'AMENITIES': {
        const items = s.items ?? [];
        if (!items.length || items.length > MAX_AMENITIES) add(i, 'items', `Cần từ 1 đến ${MAX_AMENITIES} tiện ích.`);
        if (items.some((item) => !item.label.trim())) add(i, 'items', 'Tiện ích cần có tên.');
        break;
      }
      case 'PRICE_TABLE': {
        const columns = s.columns ?? [];
        const rows = s.rows ?? [];
        if (!columns.length || columns.length > MAX_TABLE_COLUMNS) add(i, 'columns', `Bảng cần từ 1 đến ${MAX_TABLE_COLUMNS} cột.`);
        if (!rows.length || rows.length > MAX_TABLE_ROWS) add(i, 'rows', `Bảng cần từ 1 đến ${MAX_TABLE_ROWS} dòng.`);
        if (rows.some((row) => row.length !== columns.length)) add(i, 'rows', 'Mỗi dòng phải có đủ số ô như số cột.');
        break;
      }
      case 'VIDEO':
        if (!s.videoUrl || !youtubeId(s.videoUrl)) add(i, 'videoUrl', 'Chỉ nhận link video YouTube (youtube.com hoặc youtu.be).');
        break;
      case 'MAP':
        break;
    }
    for (const [field, value] of [['body', s.body]] as const) {
      if (value && unsafeLinks(value).length) add(i, field, 'Link chỉ được là đường dẫn trong trang (/...) hoặc https://.');
    }
  });
  return problems;
}

/** Builds the stored form. `images` gives the stored image of every upload id used. */
export function storeSections(sections: SectionInput[], images: Map<string, StoredImage>): StoredSection[] {
  const text = (value: string | null | undefined) => {
    const trimmed = (value ?? '').trim();
    return trimmed ? trimmed : null;
  };
  return sections.map((s) => {
    const base: StoredSection = { type: s.type, background: s.background ?? 'WHITE', title: text(s.title) };
    switch (s.type) {
      case 'TEXT':
        return { ...base, body: text(s.body) };
      case 'IMAGE':
        return { ...base, image: { ...images.get(s.imageUploadId!)!, caption: text(s.caption) } };
      case 'TEXT_IMAGE':
        return { ...base, body: text(s.body), image: images.get(s.imageUploadId!)!, imageRight: s.imageRight ?? true };
      case 'GALLERY':
        return { ...base, images: (s.images ?? []).map((i) => ({ ...images.get(i.uploadId)!, caption: text(i.caption) })) };
      case 'AMENITIES':
        return { ...base, items: (s.items ?? []).map((item) => ({ icon: item.icon, label: item.label.trim() })) };
      case 'PRICE_TABLE':
        return { ...base, columns: (s.columns ?? []).map((c) => c.trim()), rows: (s.rows ?? []).map((row) => row.map((c) => c.trim())) };
      case 'VIDEO':
        return { ...base, videoId: youtubeId(s.videoUrl!)! };
      case 'MAP':
        return base;
    }
  });
}

/** Storage keys of every image in stored sections. */
export function storedImageKeys(sections: StoredSection[]): string[] {
  return sections.flatMap((s) => [...(s.image ? [s.image.key] : []), ...(s.images ?? []).map((i) => i.key)]);
}

/** Reads a Google Maps link and returns its point, or null (L-map: owners may paste a link). */
export function pointFromMapsLink(link: string): { latitude: number; longitude: number } | null {
  const patterns = [/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/, /[?&](?:q|ll|query)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/, /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/];
  for (const pattern of patterns) {
    const match = pattern.exec(decodeURIComponent(link));
    if (match) {
      const latitude = Number(match[1]);
      const longitude = Number(match[2]);
      if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) {
        return { latitude: Math.round(latitude * 1e6) / 1e6, longitude: Math.round(longitude * 1e6) / 1e6 };
      }
    }
  }
  return null;
}
