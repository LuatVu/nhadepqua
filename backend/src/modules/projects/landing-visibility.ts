import { ownerActive } from '../../common/owner-active.js';

/**
 * SQL: a landing page is live under alias `a`: published, time left, not deleted, owner not
 * locked. Live pages appear in listings, the sitemap, on posts that belong to them, and
 * take consultation requests.
 */
export function landingLive(a: string): string {
  return `${a}.status = 'PUBLISHED' AND ${a}.expires_at > now() AND ${a}.deleted_at IS NULL AND ${ownerActive(`${a}.owner_user_id`)}`;
}

/** SQL: reachable at its URL: live, or expired (notice + noindex, L8). */
export function landingShown(a: string): string {
  return `${a}.status = 'PUBLISHED' AND ${a}.deleted_at IS NULL AND ${ownerActive(`${a}.owner_user_id`)}`;
}
