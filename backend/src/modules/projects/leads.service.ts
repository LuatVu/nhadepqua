import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import type { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { Env } from '../../config/env.validation.js';
import { MailService } from '../notifications/mail.service.js';
import type { PageMetaDto } from '../posts/dto/post.dto.js';
import type { CreateLeadBody, LeadDto, LeadsQuery, UpdateLeadBody } from './dto/lead.dto.js';
import type { LeadNeed, LeadStatus } from './landing.entities.js';
import { type LandingKind, landingPath } from './landing-rules.js';
import { landingLive } from './landing-visibility.js';

export const NEED_LABELS: Record<LeadNeed, string> = { BUY: 'Mua', RENT: 'Thuê', ADVICE: 'Tư vấn chung' };
export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: 'Mới',
  CONTACTED: 'Đã liên hệ',
  CLOSED: 'Bỏ qua',
  SPAM: 'Spam',
};

/** The same phone on the same page within this window updates the first request (no new row, no e-mail). */
export const LEAD_MERGE_HOURS = 24;
/** Sends per phone per page within the merge window. */
export const LEAD_MAX_SENDS_PER_DAY = 3;
/** Owner leads page on the web (link in the e-mail). */
export const LEADS_WEB_PATH = '/khach-dang-ky';
const EXPORT_LIMIT = 10_000;

interface LeadRow {
  id: string;
  full_name: string;
  phone: string;
  need: LeadNeed | null;
  message: string | null;
  status: LeadStatus;
  owner_note: string | null;
  submit_count: number;
  created_at: Date;
  last_submitted_at: Date;
  landing_page_id: string;
  page_title: string;
  page_kind: LandingKind;
  page_slug: string;
  page_public_id: string;
}

const SELECT = `SELECT ld.id, ld.full_name, ld.phone, ld.need, ld.message, ld.status, ld.owner_note, ld.submit_count,
  ld.created_at, ld.last_submitted_at, ld.landing_page_id,
  l.title AS page_title, l.kind AS page_kind, l.slug AS page_slug, l.public_id AS page_public_id
  FROM leads ld JOIN landing_pages l ON l.id = ld.landing_page_id`;

/** Consultation requests on landing pages (UC-PROJECT-04). Only the page owner reads them. */
@Injectable()
export class LeadsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly mail: MailService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Saves a request on a live page. A repeat from the same phone within 24 hours updates
   * the first one (no e-mail); more than 3 sends a day: 429. The honeypot drops bots quietly.
   * A new request e-mails the owner (outbox, same transaction).
   */
  async create(kind: LandingKind, publicId: number, body: CreateLeadBody): Promise<void> {
    if (body.website) return;
    await this.db.transaction(async (em) => {
      const [page]: { id: string; title: string; owner_user_id: string; owner_email: string | null }[] = await em.query(
        `SELECT l.id, l.title, l.owner_user_id, u.email AS owner_email
         FROM landing_pages l JOIN users u ON u.id = l.owner_user_id
         WHERE l.kind = $1 AND l.public_id = $2 AND ${landingLive('l')}`,
        [kind, publicId],
      );
      if (!page) {
        throw new AppException('LANDING_NOT_FOUND', 'Trang này hiện không nhận đăng ký tư vấn.', HttpStatus.NOT_FOUND);
      }
      // One writer per page and phone, so two quick sends merge instead of racing.
      await em.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`lead:${page.id}:${body.phone}`]);
      const [recent]: { id: string; submit_count: number }[] = await em.query(
        `SELECT id, submit_count FROM leads
         WHERE landing_page_id = $1 AND phone = $2 AND created_at > now() - make_interval(hours => $3)
         ORDER BY created_at DESC LIMIT 1`,
        [page.id, body.phone, LEAD_MERGE_HOURS],
      );
      if (recent) {
        if (recent.submit_count >= LEAD_MAX_SENDS_PER_DAY) {
          throw new AppException(
            'TOO_MANY_LEADS',
            'Bạn đã gửi đăng ký cho trang này nhiều lần trong hôm nay. Chủ trang sẽ liên hệ lại sớm.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        await em.query(
          `UPDATE leads SET full_name = $2, need = $3, message = coalesce($4, message), submit_count = submit_count + 1,
             last_submitted_at = now(), status = CASE WHEN status = 'CLOSED' THEN 'NEW' ELSE status END
           WHERE id = $1`,
          [recent.id, body.fullName, body.need, body.message ?? null],
        );
        return;
      }
      const id = uuidv7();
      await em.query(
        `INSERT INTO leads (id, target_type, landing_page_id, owner_user_id, full_name, phone, need, message)
         VALUES ($1, 'LANDING_PAGE', $2, $3, $4, $5, $6, $7)`,
        [id, page.id, page.owner_user_id, body.fullName, body.phone, body.need, body.message ?? null],
      );
      if (page.owner_email) {
        await this.mail.enqueue(em, {
          to: page.owner_email,
          subject: `Khách mới đăng ký tư vấn: ${page.title}`,
          text: leadEmailText({ pageTitle: page.title, fullName: body.fullName, phone: body.phone, need: body.need, message: body.message, link: `${this.webBase()}${LEADS_WEB_PATH}` }),
          ref: { type: 'LEAD', id },
        });
      }
    });
  }

  async list(userId: string, query: LeadsQuery): Promise<{ data: LeadDto[]; meta: PageMetaDto }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { where, params } = this.filter(userId, query);
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(`${SELECT} WHERE ${where} ORDER BY ld.last_submitted_at DESC, ld.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [
        ...params,
        pageSize,
        (page - 1) * pageSize,
      ]) as Promise<LeadRow[]>,
      this.db.query(`SELECT count(*)::int AS total FROM leads ld JOIN landing_pages l ON l.id = ld.landing_page_id WHERE ${where}`, params) as Promise<
        { total: number }[]
      >,
    ]);
    return { data: rows.map(toDto), meta: { page, pageSize, total } };
  }

  async newCount(userId: string): Promise<number> {
    const [{ total }]: { total: number }[] = await this.db.query(
      `SELECT count(*)::int AS total FROM leads ld JOIN landing_pages l ON l.id = ld.landing_page_id
       WHERE ld.owner_user_id = $1 AND ld.status = 'NEW' AND l.deleted_at IS NULL`,
      [userId],
    );
    return total;
  }

  async update(userId: string, id: string, body: UpdateLeadBody): Promise<LeadDto> {
    const sets: string[] = [];
    const params: unknown[] = [id, userId];
    if (body.status !== undefined) {
      params.push(body.status);
      sets.push(`status = $${params.length}`);
    }
    if (body.ownerNote !== undefined) {
      params.push(body.ownerNote);
      sets.push(`owner_note = $${params.length}`);
    }
    if (sets.length) {
      await this.db.query(`UPDATE leads SET ${sets.join(', ')} WHERE id = $1 AND owner_user_id = $2`, params);
    }
    const [row]: LeadRow[] = await this.db.query(`${SELECT} WHERE ld.id = $1 AND ld.owner_user_id = $2 AND l.deleted_at IS NULL`, [id, userId]);
    if (!row) throw new AppException('LEAD_NOT_FOUND', 'Không tìm thấy khách đăng ký.', HttpStatus.NOT_FOUND);
    return toDto(row);
  }

  /** CSV (UTF-8 with BOM so Excel shows Vietnamese) of my leads, newest first. */
  async exportCsv(userId: string, landingPageId?: string): Promise<string> {
    const { where, params } = this.filter(userId, { landingPageId });
    const rows: LeadRow[] = await this.db.query(`${SELECT} WHERE ${where} ORDER BY ld.last_submitted_at DESC LIMIT ${EXPORT_LIMIT}`, params);
    const header = ['Thời gian', 'Họ tên', 'Số điện thoại', 'Nhu cầu', 'Ghi chú của khách', 'Trạng thái', 'Ghi chú riêng', 'Landing page'];
    const lines = rows.map((r) =>
      [
        formatVnTime(r.last_submitted_at),
        r.full_name,
        r.phone,
        r.need ? NEED_LABELS[r.need] : '',
        r.message ?? '',
        LEAD_STATUS_LABELS[r.status],
        r.owner_note ?? '',
        r.page_title,
      ]
        .map(csvCell)
        .join(','),
    );
    return `﻿${[header.map(csvCell).join(','), ...lines].join('\r\n')}\r\n`;
  }

  /** Retention (UC-PROJECT-04): 12 months, or 30 days after the page was deleted. */
  async purge(batch: number): Promise<number> {
    // DELETE answers [rows, rowCount] in TypeORM
    const [, deleted]: [unknown[], number] = await this.db.query(
      `DELETE FROM leads WHERE id IN (
         SELECT ld.id FROM leads ld LEFT JOIN landing_pages l ON l.id = ld.landing_page_id
         WHERE ld.target_type = 'LANDING_PAGE'
           AND (ld.created_at < now() - interval '12 months' OR l.deleted_at < now() - interval '30 days')
         LIMIT $1)
       RETURNING id`,
      [batch],
    );
    return deleted;
  }

  private filter(userId: string, query: { landingPageId?: string; status?: LeadStatus }) {
    const params: unknown[] = [userId];
    const where = ['ld.owner_user_id = $1', 'l.owner_user_id = $1', 'l.deleted_at IS NULL'];
    if (query.landingPageId) {
      params.push(query.landingPageId);
      where.push(`ld.landing_page_id = $${params.length}`);
    }
    if (query.status) {
      params.push(query.status);
      where.push(`ld.status = $${params.length}`);
    } else {
      where.push(`ld.status <> 'SPAM'`);
    }
    return { where: where.join(' AND '), params };
  }

  private webBase(): string {
    return this.config.get('WEB_BASE_URL', { infer: true }).replace(/\/+$/, '');
  }
}

function toDto(row: LeadRow): LeadDto {
  const publicId = Number(row.page_public_id);
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    need: row.need ? { code: row.need, label: NEED_LABELS[row.need] } : null,
    message: row.message,
    status: { code: row.status, label: LEAD_STATUS_LABELS[row.status] },
    ownerNote: row.owner_note,
    submitCount: row.submit_count,
    landingPage: { id: row.landing_page_id, title: row.page_title, path: landingPath({ kind: row.page_kind, slug: row.page_slug, publicId }) },
    createdAt: row.created_at.toISOString(),
    lastSubmittedAt: row.last_submitted_at.toISOString(),
  };
}

/** Plain-text e-mail to the page owner about a new request. */
export function leadEmailText(lead: {
  pageTitle: string;
  fullName: string;
  phone: string;
  need: LeadNeed;
  message?: string | null;
  link: string;
}): string {
  return [
    `Có khách vừa đăng ký tư vấn trên landing page "${lead.pageTitle}".`,
    '',
    `Họ tên: ${lead.fullName}`,
    `Số điện thoại: ${lead.phone}`,
    `Nhu cầu: ${NEED_LABELS[lead.need]}`,
    ...(lead.message ? [`Ghi chú: ${lead.message}`] : []),
    '',
    `Xem và cập nhật trạng thái: ${lead.link}`,
    '',
    'Khách đã đồng ý để bạn liên hệ lại. Chỉ dùng thông tin này để tư vấn cho khách.',
    'Nhà Đẹp Quá - nhadepqua.com.vn',
  ].join('\n');
}

/** Quotes a CSV cell; a leading =, +, - or @ is defused so spreadsheets do not run it. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatVnTime(date: Date): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
