import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { REASON_LABELS, SOURCE_LABELS } from '../wallet/wallet-entry.js';
import { VN_DAY_START } from './audit-log.service.js';
import type { CodeAmountDto, DashboardDto, MetricDto } from './dto/admin-dashboard.dto.js';

export const DASHBOARD_MAX_DAYS = 366;
const DAY_MS = 86_400_000;

/** [start, end) of a range of Vietnam calendar days, as SQL over params $1 (from) and $2 (to). */
const IN_RANGE = (column: string) => `${column} >= ${VN_DAY_START('$1')} AND ${column} < ${VN_DAY_START('$2')} + interval '1 day'`;

/** Day arithmetic on YYYY-MM-DD strings (no time zone involved). */
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * Admin dashboard (UC-ADMIN-05): users, posts, money, designs over a range of days, each
 * compared with the range just before. Computed from the source tables, read only.
 */
@Injectable()
export class AdminDashboardService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly catalog: CatalogService,
  ) {}

  async get(fromInput: string, toInput: string, includeMoney: boolean): Promise<DashboardDto> {
    const from = fromInput.slice(0, 10);
    const to = toInput.slice(0, 10);
    const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
    if (days < 1 || days > DASHBOARD_MAX_DAYS) {
      throw new AppException(
        'INVALID_RANGE',
        `Khoảng thời gian phải từ 1 đến ${DASHBOARD_MAX_DAYS} ngày.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const previousTo = addDays(from, -1);
    const previousFrom = addDays(previousTo, -(days - 1));
    const snapshot = await this.catalog.get();

    const count = async (sql: string): Promise<MetricDto> => {
      const [[current], [previous]] = (await Promise.all([
        this.db.query(sql, [from, to]),
        this.db.query(sql, [previousFrom, previousTo]),
      ])) as [{ n: string | null }[], { n: string | null }[]];
      return { value: Number(current.n ?? 0), previous: Number(previous.n ?? 0) };
    };
    const now = async (sql: string): Promise<number> => {
      const [row]: { n: string | null }[] = await this.db.query(sql);
      return Number(row.n ?? 0);
    };
    const grouped = async (sql: string, label: (code: string) => string): Promise<CodeAmountDto[]> => {
      const rows: { code: string; n: string }[] = await this.db.query(sql, [from, to]);
      return rows.map((row) => ({ code: row.code, label: label(row.code), value: Number(row.n) }));
    };
    const vipLabel = (code: string) => snapshot.vipLevels.find((v) => v.code === code)?.label ?? code;

    const [
      newUsers,
      activeUsers,
      totalUsers,
      newPosts,
      visiblePosts,
      expiredPosts,
      newPostsByVip,
      downloads,
      furnitureClicks,
      pendingDesigns,
      openReports,
      frozenWallets,
      failedJobs,
      dayRows,
    ] = await Promise.all([
      count(`SELECT count(*) AS n FROM users WHERE ${IN_RANGE('created_at')}`),
      count(`SELECT count(*) AS n FROM users WHERE ${IN_RANGE('last_login_at')}`),
      // Accounts existing at the end of the range ($1 is unused but typed so both ranges share the call).
      count(
        `SELECT count(*) AS n FROM users WHERE created_at < ${VN_DAY_START('$2')} + interval '1 day'
           AND (deleted_at IS NULL OR deleted_at >= ${VN_DAY_START('$2')} + interval '1 day') AND $1::date IS NOT NULL`,
      ),
      count(`SELECT count(*) AS n FROM posts WHERE ${IN_RANGE('published_at')}`),
      now(`SELECT count(*) AS n FROM posts WHERE status = 'PUBLISHED' AND deleted_at IS NULL AND expires_at > now()`),
      count(`SELECT count(*) AS n FROM posts WHERE published_at IS NOT NULL AND expires_at < now() AND ${IN_RANGE('expires_at')}`),
      grouped(
        `SELECT p.vip_level AS code, count(*) AS n FROM posts p JOIN vip_levels v ON v.code = p.vip_level
         WHERE ${IN_RANGE('p.published_at')} GROUP BY p.vip_level, v.rank ORDER BY v.rank DESC`,
        vipLabel,
      ),
      count(`SELECT count(*) AS n FROM design_downloads WHERE ${IN_RANGE('created_at')}`),
      count(`SELECT count(*) AS n FROM affiliate_clicks WHERE ${IN_RANGE('created_at')}`),
      now(`SELECT count(*) AS n FROM designs WHERE status = 'PENDING_REVIEW' AND deleted_at IS NULL`),
      now(`SELECT count(*) AS n FROM content_reports WHERE status = 'OPEN'`),
      now(`SELECT count(*) AS n FROM wallets WHERE is_frozen`),
      this.db.query(
        `SELECT job_name, finished_at, error FROM job_runs WHERE status = 'FAILED' AND started_at > now() - interval '24 hours'
         ORDER BY started_at DESC LIMIT 10`,
      ) as Promise<{ job_name: string; finished_at: Date | null; error: string | null }[]>,
      this.db.query(
        `WITH d AS (SELECT generate_series($1::date, $2::date, interval '1 day')::date AS day),
         u AS (SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*) AS n FROM users WHERE ${IN_RANGE('created_at')} GROUP BY 1),
         p AS (SELECT (published_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*) AS n FROM posts WHERE ${IN_RANGE('published_at')} GROUP BY 1),
         t AS (SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, sum(amount) AS n FROM wallet_entries
               WHERE reason = 'TOPUP' AND ${IN_RANGE('created_at')} GROUP BY 1)
         SELECT to_char(d.day, 'YYYY-MM-DD') AS day, coalesce(u.n, 0) AS users, coalesce(p.n, 0) AS posts, coalesce(t.n, 0) AS topups
         FROM d LEFT JOIN u USING (day) LEFT JOIN p USING (day) LEFT JOIN t USING (day) ORDER BY d.day`,
        [from, to],
      ) as Promise<{ day: string; users: string; posts: string; topups: string }[]>,
    ]);

    let money: DashboardDto['money'] = null;
    if (includeMoney) {
      const [topups, topupsByChannel, usage, usageByReason] = await Promise.all([
        count(`SELECT sum(amount) AS n FROM wallet_entries WHERE reason = 'TOPUP' AND ${IN_RANGE('created_at')}`),
        grouped(
          `SELECT source AS code, sum(amount) AS n FROM wallet_entries WHERE reason = 'TOPUP' AND ${IN_RANGE('created_at')}
           GROUP BY source ORDER BY n DESC`,
          (code) => SOURCE_LABELS[code] ?? code,
        ),
        count(
          `SELECT -sum(amount) AS n FROM wallet_entries WHERE source = 'SPEND' AND balance_type = 'MAIN' AND ${IN_RANGE('created_at')}`,
        ),
        grouped(
          `SELECT reason AS code, -sum(amount) AS n FROM wallet_entries
           WHERE source = 'SPEND' AND balance_type = 'MAIN' AND ${IN_RANGE('created_at')} GROUP BY reason ORDER BY n DESC`,
          (code) => REASON_LABELS[code] ?? code,
        ),
      ]);
      money = { topups, topupsByChannel, usage, usageByReason };
    }

    return {
      from,
      to,
      previousFrom,
      previousTo,
      users: { newUsers, activeUsers, totalUsers },
      posts: { newPosts, visiblePosts: { value: visiblePosts, previous: null }, expiredPosts, newPostsByVip },
      money,
      designs: { pendingReview: pendingDesigns, openReports, downloads, furnitureClicks },
      attention: {
        pendingDesigns,
        openReports,
        frozenWallets,
        failedJobs: failedJobs.map((job) => ({
          jobName: job.job_name,
          finishedAt: job.finished_at?.toISOString() ?? null,
          error: job.error,
        })),
      },
      days: dayRows.map((row) => ({
        date: row.day,
        newUsers: Number(row.users),
        newPosts: Number(row.posts),
        topups: includeMoney ? Number(row.topups) : null,
      })),
    };
  }
}
