"use client";

/**
 * Full page load after the session changes (sign-in, sign-out, account deletion). The
 * client router keeps pages prefetched under the old session, e.g. the header's
 * "Đăng tin" link prefetched as a redirect to /dang-nhap; a full load drops them.
 */
export function hardNavigate(path: string): void {
  window.location.href = new URL(path, window.location.origin).href;
}
