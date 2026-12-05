import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.validation.js';

/**
 * Turns stored image keys into URLs.
 * - absolute URL (https://...) or web path (/...): returned as is
 * - storage key: MEDIA_BASE_URL + key (Cloudflare R2 public bucket)
 */
@Injectable()
export class MediaUrlService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  url(key: string | null | undefined): string | null {
    if (!key) return null;
    if (/^https?:\/\//.test(key) || key.startsWith('/')) return key;
    return this.join(this.config.get('MEDIA_BASE_URL', { infer: true }), key);
  }

  /** Images uploaded by the old system (province pictures), still served from the old media domain. */
  legacyUrl(key: string): string {
    return this.join(this.config.get('LEGACY_MEDIA_BASE_URL', { infer: true }), key);
  }

  private join(base: string, key: string): string {
    return `${base.replace(/\/+$/, '')}/${key.replace(/^\/+/, '')}`;
  }
}
