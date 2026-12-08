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
import type { AdminReportDto, AdminReportsQuery, CreateReportBody, DesignReportReason, ResolveReportBody } from './dto/report.dto.js';

export const REPORT_REASON_LABELS: Record<DesignReportReason, string> = {
  COPYRIGHT: 'Vi phạm bản quyền',
  INAPPROPRIATE: 'Nội dung không phù hợp',
  WRONG_INFO: 'Thông tin sai',
  OTHER: 'Lý do khác',
};

interface ReportRow {
  id: string;
  target_id: string;
  reason: DesignReportReason;
  detail: string | null;
  status: string;
  resolution_note: string | null;
  created_at: Date;
  handled_at: Date | null;
  reporter_name: string | null;
  public_id: string;
  title: string;
  slug: string;
  design_status: string;
  open_on_target: number;
}

/** Copyright and content reports on designs (UC-DESIGN-13). */
@Injectable()
export class ReportsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly designs: DesignsService,
    private readonly review: ReviewService,
    private readonly audit: AdminAuditService,
  ) {}

  /** One open report per person and design; sending again is accepted silently. */
  async create(userId: string, body: CreateReportBody): Promise<void> {
    const design = await this.designs.findVisible(body.targetPublicId);
    await this.db.query(
      `INSERT INTO content_reports (id, reporter_user_id, target_type, target_id, reason, detail)
       VALUES ($1, $2, 'DESIGN', $3, $4, $5)
       ON CONFLICT (reporter_user_id, target_type, target_id) WHERE status = 'OPEN' AND reporter_user_id IS NOT NULL DO NOTHING`,
      [uuidv7(), userId, design.id, body.reason, body.detail || null],
    );
  }

  async list(query: AdminReportsQuery): Promise<{ data: AdminReportDto[]; meta: PageMetaDto }> {
    const status = query.status ?? 'OPEN';
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT r.id, r.target_id, r.reason, r.detail, r.status, r.resolution_note, r.created_at, r.handled_at,
           u.display_name AS reporter_name, d.public_id, d.title, d.slug, d.status AS design_status,
           (SELECT count(*)::int FROM content_reports o WHERE o.target_type = r.target_type AND o.target_id = r.target_id AND o.status = 'OPEN') AS open_on_target
         FROM content_reports r JOIN designs d ON d.id = r.target_id LEFT JOIN users u ON u.id = r.reporter_user_id
         WHERE r.target_type = 'DESIGN' AND r.status = $1
         ORDER BY ${status === 'OPEN' ? 'r.created_at ASC' : 'r.handled_at DESC'}, r.id LIMIT $2 OFFSET $3`,
        [status, pageSize, (page - 1) * pageSize],
      ) as Promise<ReportRow[]>,
      this.db.query(`SELECT count(*)::int AS total FROM content_reports WHERE target_type = 'DESIGN' AND status = $1`, [status]) as Promise<
        { total: number }[]
      >,
    ]);
    return {
      data: rows.map((row) => {
        const publicId = Number(row.public_id);
        return {
          id: row.id,
          target: {
            type: 'DESIGN',
            id: row.target_id,
            publicId,
            title: row.title,
            path: designPath({ slug: row.slug, publicId }),
            status: row.design_status,
          },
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
   * TAKE_DOWN: the design is rejected with the note (the designer sees it) and every open
   * report on it is closed. DISMISS: only this report is closed.
   */
  async resolve(actorId: string, id: string, body: ResolveReportBody): Promise<void> {
    const [report]: { target_id: string; status: string }[] = await this.db.query(
      `SELECT target_id, status FROM content_reports WHERE id = $1 AND target_type = 'DESIGN'`,
      [id],
    );
    if (!report) throw new AppException('REPORT_NOT_FOUND', 'Không tìm thấy báo cáo.', HttpStatus.NOT_FOUND);
    if (report.status !== 'OPEN') throw new AppException('REPORT_CLOSED', 'Báo cáo đã được xử lý.', HttpStatus.CONFLICT);

    if (body.action === 'TAKE_DOWN') {
      const [design]: { status: string }[] = await this.db.query('SELECT status FROM designs WHERE id = $1', [report.target_id]);
      if (design && design.status !== 'REJECTED') {
        await this.review.reject(actorId, report.target_id, body.note, 'DESIGN_TAKEDOWN');
      }
    }
    await this.db.transaction(async (em) => {
      const closed: { id: string }[] = await em.query(
        `UPDATE content_reports SET status = $3, handled_by = $2, handled_at = now(), resolution_note = $4
         WHERE ${body.action === 'TAKE_DOWN' ? `target_type = 'DESIGN' AND target_id = (SELECT target_id FROM content_reports WHERE id = $1)` : 'id = $1'}
           AND status = 'OPEN' RETURNING id`,
        [id, actorId, body.action === 'TAKE_DOWN' ? 'RESOLVED' : 'DISMISSED', body.note],
      );
      await this.audit.log(em, {
        actorUserId: actorId,
        action: body.action === 'TAKE_DOWN' ? 'REPORT_TAKE_DOWN' : 'REPORT_DISMISS',
        targetType: 'CONTENT_REPORT',
        targetId: id,
        reason: body.note,
        after: { closed: closed.map((row) => row.id) },
      });
    });
  }
}
