import type { Role } from '../users/roles.service.js';
import type { Bucket } from './object-storage.service.js';
import { MAX_IMAGE_BYTES } from './uploads.constants.js';

export const UPLOAD_PURPOSES = [
  'POST_IMAGE',
  'AVATAR',
  'PROFILE_COVER',
  'PROFILE_GALLERY',
  'LANDING_IMAGE',
  'DESIGN_RENDER',
  'DESIGN_DRAWING',
  'PRODUCT_IMAGE',
  'HERO_SLIDE',
] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

export const PDF_MIME_TYPE = 'application/pdf';

export interface PurposeRule {
  folder: string;
  bucket: Bucket;
  maxBytes: number;
  /** PDF accepted besides JPG/PNG/WebP */
  allowPdf: boolean;
  /** Who may upload; empty = any signed-in user */
  roles: Role[];
  /** Shown when the file is too large */
  sizeLabel: string;
}

/** What each kind of upload accepts and where it is stored (security.md, BR-D1). */
export const PURPOSE_RULES: Record<UploadPurpose, PurposeRule> = {
  POST_IMAGE: { folder: 'posts', bucket: 'PUBLIC', maxBytes: MAX_IMAGE_BYTES, allowPdf: false, roles: [], sizeLabel: '10 MB' },
  AVATAR: { folder: 'avatars', bucket: 'PUBLIC', maxBytes: MAX_IMAGE_BYTES, allowPdf: false, roles: [], sizeLabel: '10 MB' },
  PROFILE_COVER: { folder: 'profiles', bucket: 'PUBLIC', maxBytes: MAX_IMAGE_BYTES, allowPdf: false, roles: ['DESIGNER'], sizeLabel: '10 MB' },
  PROFILE_GALLERY: { folder: 'profiles', bucket: 'PUBLIC', maxBytes: MAX_IMAGE_BYTES, allowPdf: false, roles: ['DESIGNER'], sizeLabel: '10 MB' },
  // Landing page cover, avatar/logo and block images (UC-PROJECT-02)
  LANDING_IMAGE: { folder: 'landing', bucket: 'PUBLIC', maxBytes: MAX_IMAGE_BYTES, allowPdf: false, roles: [], sizeLabel: '10 MB' },
  // Renders from Blender are large PNGs; the worker makes the WebP shown on pages.
  DESIGN_RENDER: { folder: 'designs', bucket: 'PUBLIC', maxBytes: 25 * 1024 * 1024, allowPdf: false, roles: ['DESIGNER'], sizeLabel: '25 MB' },
  // Original drawings stay private; only watermarked previews are public.
  DESIGN_DRAWING: { folder: 'drawings', bucket: 'PRIVATE', maxBytes: 50 * 1024 * 1024, allowPdf: true, roles: ['DESIGNER'], sizeLabel: '50 MB' },
  PRODUCT_IMAGE: { folder: 'products', bucket: 'PUBLIC', maxBytes: MAX_IMAGE_BYTES, allowPdf: false, roles: ['ADMIN', 'MODERATOR'], sizeLabel: '10 MB' },
  // Home page backgrounds (UC-ADMIN-09): wide photos, larger than post images.
  HERO_SLIDE: { folder: 'hero', bucket: 'PUBLIC', maxBytes: 15 * 1024 * 1024, allowPdf: false, roles: ['ADMIN', 'MODERATOR'], sizeLabel: '15 MB' },
};

/** "%PDF-" at the start of the file. */
export function isPdf(bytes: Uint8Array): boolean {
  return bytes.length >= 5 && String.fromCharCode(...bytes.subarray(0, 5)) === '%PDF-';
}
