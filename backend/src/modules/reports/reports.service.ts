import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import type { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { AdminAuditService } from '../admin/admin-audit.service.js';
import { designPath } from '../designs/design.entities.js';
import { DesignsService } from '../designs/designs.service.js';
import { ReviewService } from '../designs/review.service.js';
import type { PageMetaDto } from '../posts/dto/post.dto.js';
import { LandingPagesService } from '../projects/landing-pages.service.js';
import { type LandingKind, landingPath } from '../projects/landing-rules.js';
import { landingNotFound } from '../projects/my-landing-pages.service.js';
import {
  type AdminReportDto,
  type AdminReportsQuery,
  type CreateReportBody,
  REASONS_BY_TARGET,
  type ReportReason,
  type ReportTargetType,
  type ResolveReportBody,
} from './dto/report.dto.js';

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  COPYRIGHT: 'Vi phạm bản quyền',
  INAPPROPRIATE: 'Nội dung không phù hợp',
  WRONG_INFO: 'Thông tin sai',
  SCAM: 'Lừa đảo',
  OTHER: 'Lý do khác',
};

interface ReportRow {
  id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: ReportReason;
  detail: string | null;
  status: string;
  resolution_note: string | null;
  created_at: Date;
  handled_at: Date | null;
  reporter_name: string | null;
  public_id: string;
  title: string;
  slug: string;
  landing_kind: LandingKind | null;
  target_status: string;
  open_on_target: number;
}

/** Content reports on designs (UC-DESIGN-13) and landing pages (UC-PROJECT-01, L7). */
@Injectable()
export class ReportsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly designs: DesignsService,
    private readonly review: ReviewService,
    private readonly landings: LandingPagesService,
    private readonly audit: AdminAuditService,
  ) {}

  /** One open report per person and target; sending again is accepted silently. */
  async create(userId: string, body: CreateReportBody): Promise<void> {
    if (!REASONS_BY_TARGET[body.targetType].includes(body.reason)) {
      throw new AppException('VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', HttpStatus.BAD_REQUEST, {
        fields: [{ field: 'reason', message: 'Lý do không áp dụng cho đối tượng này.' }],
      });
    }
    let targetId: string;
    if (body.targetType === 'DESIGN') {
      targetId = (await this.designs.findVisible(body.targetPublicId)).id;
    } else {
      const page = await this.landings.findShownByPublicId(body.targetPublicId);
      if (!page) throw landingNotFound();
      targetId = page.id;
    }
    await this.db.query(
      `INSERT INTO content_reports (id, reporter_user_id, target_type, target_id, reason, detail)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (reporter_user_id, target_type, target_id) WHERE status = 'OPEN' AND reporter_user_id IS NOT NULL DO NOTHING`,
      [uuidv7(), userId, body.targetType, targetId, body.reason, body.detail || null],
    );
  }

  async list(query: AdminReportsQuery): Promise<{ data: AdminReportDto[]; meta: PageMetaDto }> {
    const status = query.status ?? 'OPEN';
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const params: unknown[] = [status];
    let where = `r.status = $1 AND r.target_type IN ('DESIGN','LANDING_PAGE')`;
    if (query.targetType) {
      params.push(query.targetType);
      where += ` AND r.target_type = $${params.length}`;
    }
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT r.id, r.target_type, r.target_id, r.reason, r.detail, r.status, r.resolution_note, r.created_at, r.handled_at,
           u.display_name AS reporter_name,
           coalesce(d.public_id, l.public_id) AS public_id, coalesce(d.title, l.title) AS title, coalesce(d.slug, l.slug) AS slug,
           l.kind AS landing_kind,
           CASE WHEN r.target_type = 'DESIGN' THEN d.status
                WHEN l.deleted_at IS NOT NULL THEN 'DELETED'
                WHEN l.status = 'PUBLISHED' AND l.expires_at <= now() THEN 'EXPIRED'
                ELSE l.status END AS target_status,
           (SELECT count(*)::int FROM content_reports o WHERE o.target_type = r.target_type AND o.target_id = r.target_id AND o.status = 'OPEN') AS open_on_target
         FROM content_reports r
         LEFT JOIN designs d ON r.target_type = 'DESIGN' AND d.id = r.target_id
         LEFT JOIN landing_pages l ON r.target_type = 'LANDING_PAGE' AND l.id = r.target_id
         LEFT JOIN users u ON u.id = r.reporter_user_id
         WHERE ${where} AND coalesce(d.id, l.id) IS NOT NULL
         ORDER BY ${status === 'OPEN' ? 'r.created_at ASC' : 'r.handled_at DESC'}, r.id
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, (page - 1) * pageSize],
      ) as Promise<ReportRow[]>,
      this.db.query(`SELECT count(*)::int AS total FROM content_reports r WHERE ${where}`, params) as Promise<{ total: number }[]>,
    ]);
    return {
      data: rows.map((row) => {
        const publicId = Number(row.public_id);
        const path =
          row.target_type === 'DESIGN'
            ? designPath({ slug: row.slug, publicId })
            : landingPath({ kind: row.landing_kind!, slug: row.slug, publicId });
        return {
          id: row.id,
          target: { type: row.target_type, id: row.target_id, publicId, title: row.title, path, status: row.target_status },
          reason: { code: row.reason, label: REPORT_REASON_LABELS[row.reason] ?? row.reason },
          detail: row.detail,
          reporterName: row.reporter_name,
          status: row.status,
          resolutionNote: row.resolution_note,
          createdAt: row.created_at.toISOString(),
          handledAt: row.handled_at?.toISOString() ?? null,
          openReportsOnTarget: row.open_on_target,
        };
      }),
      meta: { page, pageSize, total },
    };
  }

  /**
   * TAKE_DOWN: a design is rejected with the note (the designer sees it); a landing page is
   * removed with the note (the owner sees it, no refund, L11). Every open report on the
   * target is closed. DISMISS: only this report is closed.
   */
  async resolve(actorId: string, id: string, body: ResolveReportBody): Promise<void> {
    const [report]: { target_type: ReportTargetType; target_id: string; status: string }[] = await this.db.query(
      `SELECT target_type, target_id, status FROM content_reports WHERE id = $1 AND target_type IN ('DESIGN','LANDING_PAGE')`,
      [id],
    );
    if (!report) throw new AppException('REPORT_NOT_FOUND', 'Không tìm thấy báo cáo.', HttpStatus.NOT_FOUND);
    if (report.status !== 'OPEN') throw new AppException('REPORT_CLOSED', 'Báo cáo đã được xử lý.', HttpStatus.CONFLICT);

    if (body.action === 'TAKE_DOWN' && report.target_type === 'DESIGN') {
      const [design]: { status: string }[] = await this.db.query('SELECT status FROM designs WHERE id = $1', [report.target_id]);
      if (design && design.status !== 'REJECTED') {
        await this.review.reject(actorId, report.target_id, body.note, 'DESIGN_TAKEDOWN');
      }
    }
    await this.db.transaction(async (em) => {
      if (body.action === 'TAKE_DOWN' && report.target_type === 'LANDING_PAGE') {
        // UPDATE answers [rows, rowCount] in TypeORM
        const [, removed]: [unknown[], number] = await em.query(
          `UPDATE landing_pages SET status = 'REMOVED', removed_at = now(), removal_note = $2
           WHERE id = $1 AND status <> 'REMOVED' RETURNING id`,
          [report.target_id, body.note],
        );
        if (removed) {
          await this.audit.log(em, {
            actorUserId: actorId,
            action: 'LANDING_TAKE_DOWN',
            targetType: 'LANDING_PAGE',
            targetId: report.target_id,
            reason: body.note,
            after: { status: 'REMOVED' },
          });
        }
      }
      const takeDown = body.action === 'TAKE_DOWN';
      const [closed]: [{ id: string }[], number] = await em.query(
        `UPDATE content_reports SET status = $1, handled_by = $2, handled_at = now(), resolution_note = $3
         WHERE ${takeDown ? 'target_type = $4 AND target_id = $5' : 'id = $4'} AND status = 'OPEN' RETURNING id`,
        takeDown
          ? ['RESOLVED', actorId, body.note, report.target_type, report.target_id]
          : ['DISMISSED', actorId, body.note, id],
      );
      await this.audit.log(em, {
        actorUserId: actorId,
        action: takeDown ? 'REPORT_TAKE_DOWN' : 'REPORT_DISMISS',
        targetType: 'CONTENT_REPORT',
        targetId: id,
        reason: body.note,
        after: { closed: closed.map((row) => row.id) },
      });
    });
  }
}
