import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { AdminAuditService } from '../admin/admin-audit.service.js';
import type { PageMetaDto } from '../posts/dto/post.dto.js';
import { DesignEntity, DesignMediaEntity } from './design.entities.js';
import { DesignsService } from './designs.service.js';
import type { MyDesignDetailDto, ReviewItemDto, ReviewQueueQuery } from './dto/design.dto.js';
import { MyDesignsService } from './my-designs.service.js';

const notFound = () => new AppException('DESIGN_NOT_FOUND', 'Không tìm thấy mẫu nhà.', HttpStatus.NOT_FOUND);

/** Admin review of designs before they go public (UC-DESIGN-06, Q23) and take-downs (UC-DESIGN-13). */
@Injectable()
export class ReviewService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly myDesigns: MyDesignsService,
    private readonly designs: DesignsService,
    private readonly audit: AdminAuditService,
  ) {}

  async queue(query: ReviewQueueQuery): Promise<{ data: ReviewItemDto[]; meta: PageMetaDto }> {
    const status = query.status ?? 'PENDING_REVIEW';
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    // Oldest submission first while waiting; latest decision first afterwards.
    const order = status === 'PENDING_REVIEW' ? 'd.submitted_at ASC, d.id' : 'd.reviewed_at DESC NULLS LAST, d.id';
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT d.id, d.designer_user_id, d.submitted_at, d.reviewed_at FROM designs d
         WHERE d.status = $1 AND d.deleted_at IS NULL ORDER BY ${order} LIMIT $2 OFFSET $3`,
        [status, pageSize, (page - 1) * pageSize],
      ) as Promise<{ id: string; designer_user_id: string; submitted_at: Date | null; reviewed_at: Date | null }[]>,
      this.db.query(`SELECT count(*)::int AS total FROM designs d WHERE d.status = $1 AND d.deleted_at IS NULL`, [status]) as Promise<
        { total: number }[]
      >,
    ]);
    const [summaries, designers] = await Promise.all([
      this.myDesigns.summaries(rows.map((row) => row.id)),
      this.designs.designers(rows.map((row) => row.designer_user_id)),
    ]);
    const byId = new Map(summaries.map((s) => [s.id, s]));
    return {
      data: rows.flatMap((row) => {
        const summary = byId.get(row.id);
        if (!summary) return [];
        return [
          {
            ...summary,
            designer: designers.get(row.designer_user_id)!,
            submittedAt: row.submitted_at?.toISOString() ?? null,
            resubmitted: status === 'PENDING_REVIEW' && summary.reviewNote !== null,
          },
        ];
      }),
      meta: { page, pageSize, total },
    };
  }

  async get(id: string): Promise<MyDesignDetailDto> {
    const design = await this.db.getRepository(DesignEntity).findOneBy({ id });
    if (!design || design.deletedAt) throw notFound();
    return this.myDesigns.detail(id);
  }

  async approve(actorId: string, id: string): Promise<MyDesignDetailDto> {
    await this.db.transaction(async (em) => {
      const design = await em.getRepository(DesignEntity).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!design || design.deletedAt) throw notFound();
      if (design.status !== 'PENDING_REVIEW') {
        throw new AppException('INVALID_STATUS', 'Mẫu không ở trạng thái chờ duyệt.', HttpStatus.CONFLICT);
      }
      const media = await em.getRepository(DesignMediaEntity).findBy({ designId: id });
      if (media.some((m) => m.processingStatus !== 'READY')) {
        throw new AppException('MEDIA_NOT_READY', 'Còn tệp chưa xử lý xong, chưa duyệt được.', HttpStatus.CONFLICT);
      }
      await em.query(
        `UPDATE designs SET status = 'APPROVED', review_note = NULL, reviewed_by = $2, reviewed_at = now(),
           published_at = coalesce(published_at, now()) WHERE id = $1`,
        [id, actorId],
      );
      await this.audit.log(em, {
        actorUserId: actorId,
        action: 'DESIGN_APPROVE',
        targetType: 'DESIGN',
        targetId: id,
        before: { status: design.status },
        after: { status: 'APPROVED' },
      });
    });
    return this.myDesigns.detail(id);
  }

  /** Rejects a design waiting for review, or takes down a public one, with a reason the designer sees. */
  async reject(actorId: string, id: string, reason: string, action = 'DESIGN_REJECT'): Promise<MyDesignDetailDto> {
    await this.db.transaction(async (em) => {
      const design = await em.getRepository(DesignEntity).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!design || design.deletedAt) throw notFound();
      if (!['PENDING_REVIEW', 'APPROVED', 'HIDDEN'].includes(design.status)) {
        throw new AppException('INVALID_STATUS', 'Chỉ từ chối được mẫu đang chờ duyệt, đang hiển thị hoặc đã ẩn.', HttpStatus.CONFLICT);
      }
      await em.query(
        `UPDATE designs SET status = 'REJECTED', review_note = $3, reviewed_by = $2, reviewed_at = now() WHERE id = $1`,
        [id, actorId, reason],
      );
      await this.audit.log(em, {
        actorUserId: actorId,
        action,
        targetType: 'DESIGN',
        targetId: id,
        reason,
        before: { status: design.status },
        after: { status: 'REJECTED' },
      });
    });
    return this.myDesigns.detail(id);
  }
}
