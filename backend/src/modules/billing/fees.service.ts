import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { weightedPrice } from './pricing.js';

export type FeeAction =
  | 'POST_PUBLISH'
  | 'POST_RENEW'
  | 'POST_BUMP'
  | 'POST_UPGRADE'
  | 'PROJECT_PUBLISH'
  | 'PROJECT_RENEW'
  | 'AGENT_PAGE_PUBLISH'
  | 'AGENT_PAGE_RENEW'
  | 'BUSINESS_PAGE_PUBLISH'
  | 'BUSINESS_PAGE_RENEW';

export const FEE_ACTION_LABELS: Record<FeeAction, string> = {
  POST_PUBLISH: 'Đăng tin',
  POST_RENEW: 'Gia hạn tin',
  POST_BUMP: 'Đẩy tin',
  POST_UPGRADE: 'Nâng cấp VIP',
  PROJECT_PUBLISH: 'Xuất bản trang dự án',
  PROJECT_RENEW: 'Gia hạn trang dự án',
  AGENT_PAGE_PUBLISH: 'Xuất bản trang môi giới',
  AGENT_PAGE_RENEW: 'Gia hạn trang môi giới',
  BUSINESS_PAGE_PUBLISH: 'Xuất bản trang doanh nghiệp',
  BUSINESS_PAGE_RENEW: 'Gia hạn trang doanh nghiệp',
};

/** Landing page fees: one publish/renew pair per page kind (L10). */
export const LANDING_FEE_ACTIONS = [
  'PROJECT_PUBLISH',
  'PROJECT_RENEW',
  'AGENT_PAGE_PUBLISH',
  'AGENT_PAGE_RENEW',
  'BUSINESS_PAGE_PUBLISH',
  'BUSINESS_PAGE_RENEW',
] as const;
export type LandingFeeAction = (typeof LANDING_FEE_ACTIONS)[number];

/** Fees that set how long the item shows (days). */
export const FEES_WITH_DURATION: readonly FeeAction[] = ['POST_PUBLISH', 'POST_RENEW', ...LANDING_FEE_ACTIONS];

export const POST_FEE_ACTIONS = ['POST_PUBLISH', 'POST_RENEW', 'POST_BUMP', 'POST_UPGRADE'] as const;

export interface Fee {
  action: FeeAction;
  vipLevel: string | null;
  /** VND, already rounded to 1.000đ when weighted */
  amount: number;
  durationDays: number | null;
}

interface FeeRow {
  action: FeeAction;
  vip_level: string | null;
  amount: string | null;
  base_action: FeeAction | null;
  price_percent: string | null;
  duration_days: number | null;
}

const ACTIVE = 'active_from <= now() AND (active_to IS NULL OR active_to > now())';

/** Fees in force from fee_schedules (admin-managed). The server never takes a fee from the client. */
@Injectable()
export class FeesService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** The fee for one action and VIP level; 422 FEE_NOT_AVAILABLE when none is in force. */
  async fee(action: FeeAction, vipLevel: string | null, em?: EntityManager): Promise<Fee> {
    const fee = await this.find(action, vipLevel, em ?? this.db.manager, 0);
    if (!fee) {
      throw new AppException(
        'FEE_NOT_AVAILABLE',
        'Dịch vụ này hiện chưa áp dụng cho cấp tin đã chọn.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        { action, vipLevel },
      );
    }
    return fee;
  }

  /** Every fee in force for the given actions (price list for the UI). */
  async list(actions: readonly FeeAction[]): Promise<Fee[]> {
    const rows: { action: FeeAction; vip_level: string | null }[] = await this.db.query(
      `SELECT DISTINCT action, vip_level FROM fee_schedules WHERE action = ANY($1::text[]) AND ${ACTIVE}`,
      [actions],
    );
    const fees = await Promise.all(rows.map((row) => this.find(row.action, row.vip_level, this.db.manager, 0)));
    return fees.filter((fee): fee is Fee => fee !== null);
  }

  private async find(action: FeeAction, vipLevel: string | null, em: EntityManager, depth: number): Promise<Fee | null> {
    if (depth > 3) return null; // a cycle of weighted fees: treat as not configured
    const [row]: FeeRow[] = await em.query(
      `SELECT action, vip_level, amount, base_action, price_percent, duration_days
       FROM fee_schedules
       WHERE action = $1 AND vip_level IS NOT DISTINCT FROM $2 AND ${ACTIVE}
       ORDER BY active_from DESC LIMIT 1`,
      [action, vipLevel],
    );
    if (!row) return null;
    if (row.amount !== null) {
      return { action, vipLevel, amount: Number(row.amount), durationDays: row.duration_days };
    }
    const base = await this.find(row.base_action!, vipLevel, em, depth + 1);
    if (!base) return null;
    return {
      action,
      vipLevel,
      amount: weightedPrice(base.amount, 1, row.price_percent!),
      durationDays: row.duration_days ?? base.durationDays,
    };
  }
}
