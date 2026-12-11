import { ownerActive } from '../../common/owner-active.js';
import { createHash } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { Env } from '../../config/env.validation.js';
import type { GoTargetDto, GoTargetQuery } from './dto/product.dto.js';

export interface ClickContext {
  ip: string | undefined;
  userAgent: string | undefined;
}

/** Anonymous per-day visitor hash: no raw IP is stored (affiliate_clicks.session_hash). */
export function sessionHash(salt: string, context: ClickContext, now: Date): string {
  const day = now.toISOString().slice(0, 10);
  return createHash('sha256').update(`${salt}|${day}|${context.ip ?? ''}|${context.userAgent ?? ''}`).digest('hex').slice(0, 32);
}

/** Buy-link redirects (UC-AFF-04, BR-A1): count the click, hand back the merchant URL. */
@Injectable()
export class ClicksService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async target(linkId: string, query: GoTargetQuery, context: ClickContext): Promise<GoTargetDto> {
    const [link]: { affiliate_url: string; product_id: string }[] = await this.db.query(
      `SELECT l.affiliate_url, l.product_id FROM product_links l JOIN furniture_products p ON p.id = l.product_id
       WHERE l.id = $1 AND l.status = 'OK' AND p.status = 'ACTIVE'`,
      [linkId],
    );
    if (!link) throw new AppException('LINK_NOT_FOUND', 'Liên kết không còn hoạt động.', HttpStatus.NOT_FOUND);

    // The design and point are only recorded when they really show this product.
    const [source]: { design_id: string; hotspot_id: string | null }[] = query.design
      ? await this.db.query(
          `SELECT d.id AS design_id, h.id AS hotspot_id FROM designs d
           LEFT JOIN design_hotspots h ON h.design_id = d.id AND h.id = $2 AND h.product_id = $3
           WHERE d.public_id = $1 AND d.status = 'APPROVED' AND d.deleted_at IS NULL AND ${ownerActive('d.designer_user_id')}`,
          [query.design, query.hotspot ?? null, link.product_id],
        )
      : [];
    await this.db.query(
      `INSERT INTO affiliate_clicks (link_id, product_id, design_id, hotspot_id, session_hash, platform)
       VALUES ($1, $2, $3, $4, $5, 'WEB')`,
      [
        linkId,
        link.product_id,
        source?.design_id ?? null,
        source?.hotspot_id ?? null,
        sessionHash(this.config.get('CLICK_HASH_SALT'), context, new Date()),
      ],
    );
    return { url: link.affiliate_url };
  }
}
