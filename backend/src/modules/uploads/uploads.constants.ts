/** 10 MB per image (docs/conventions/security.md). */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_POST_IMAGES = 20;
export const MIN_IMAGE_SIDE = 200;
export const MAX_IMAGE_SIDE = 12_000;
/** Image headers (JPEG EXIF can push the size marker far in). */
export const HEADER_BYTES = 256 * 1024;
