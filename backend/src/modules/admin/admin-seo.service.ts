import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { PageMetaDto } from '../posts/dto/post.dto.js';
import { SeoService, normalizePath } from '../seo/seo.service.js';
import { AdminAuditService } from './admin-audit.service.js';
import type { SeoPageBody, SeoPageDto, SeoRedirectBody, SeoRedirectDto } from './dto/admin-content.dto.js';

const PAGE_SIZE = 50;
const LIVE_KINDS = new Set(['listing', 'design-listing', 'landing-listing', 'designer-listing', 'post', 'design', 'designer', 'landing']);

const invalid = (field: string, message: string) =>
  new AppException('VALIDATION_ERROR', message, HttpStatus.BAD_REQUEST, { fields: [{ field, message }] });

interface ContentRow {
  path: string;
  meta_title: string | null;
  meta_description: string | null;
  intro: string | null;
  updated_by_name: string | null;
  updated_at: Date | null;
}

interface RedirectRow {
  from_path: string;
  to_path: string | null;
  status_code: number;
  hits: string;
  created_at: Date;
}

/** Custom SEO text of listing pages and redirects (UC-ADMIN-06, A9–A11). */
@Injectable()
export class AdminSeoService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly seo: SeoService,
    private readonly audit: AdminAuditService,
  ) {}

  async listPages(q: string | undefined, page: number): Promise<{ data: SeoPageDto[]; meta: PageMetaDto }> {
    const filter = q?.trim() ? `WHERE c.path ILIKE $1` : '';
    const params = q?.trim() ? [`%${q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`] : [];
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT c.*, u.display_name AS updated_by_name FROM seo_page_contents c LEFT JOIN users u ON u.id = c.updated_by
         ${filter} ORDER BY c.updated_at DESC LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
        params,
      ) as Promise<ContentRow[]>,
      this.db.query(`SELECT count(*)::int AS total FROM seo_page_contents c ${filter}`, params) as Promise<{ total: number }[]>,
    ]);
    return { data: await Promise.all(rows.map((row) => this.dto(row.path, row))), meta: { page, pageSize: PAGE_SIZE, total } };
  }

  /** The page's automatic and custom texts; 422 when the path is no listing page. */
  async getPage(rawPath: string): Promise<SeoPageDto> {
    const path = await this.listingPath(rawPath);
    const [row]: ContentRow[] = await this.db.query(
      `SELECT c.*, u.display_name AS updated_by_name FROM seo_page_contents c LEFT JOIN users u ON u.id = c.updated_by WHERE c.path = $1`,
      [path],
    );
    return this.dto(path, row ?? null);
  }

  /** Saves custom texts; all empty removes them (the page goes back to automatic texts). */
  async savePage(actorId: string, body: SeoPageBody): Promise<SeoPageDto> {
    const path = await this.listingPath(body.path);
    const metaTitle = body.metaTitle?.trim() || null;
    const metaDescription = body.metaDescription?.trim() || null;
    const intro = body.intro?.trim() || null;
    if (intro && /<\/?[a-z!]/i.test(intro)) throw invalid('intro', 'Đoạn giới thiệu không được chứa thẻ HTML, chỉ dùng Markdown.');
    if (intro && /\]\(\s*(javascript|data|vbscript):/i.test(intro)) throw invalid('intro', 'Liên kết không hợp lệ.');
    await this.db.transaction(async (em) => {
      const [before]: ContentRow[] = await em.query('SELECT * FROM seo_page_contents WHERE path = $1 FOR UPDATE', [path]);
      if (!metaTitle && !metaDescription && !intro) {
        await em.query('DELETE FROM seo_page_contents WHERE path = $1', [path]);
      } else {
        await em.query(
          `INSERT INTO seo_page_contents (path, meta_title, meta_description, intro, updated_by, updated_at)
           VALUES ($1, $2, $3, $4, $5, now())
           ON CONFLICT (path) DO UPDATE SET meta_title = $2, meta_description = $3, intro = $4, updated_by = $5, updated_at = now()`,
          [path, metaTitle, metaDescription, intro, actorId],
        );
      }
      await this.audit.log(em, {
        actorUserId: actorId,
        action: metaTitle || metaDescription || intro ? 'SEO_CONTENT_UPSERT' : 'SEO_CONTENT_DELETE',
        targetType: 'SEO_PAGE',
        targetId: path,
        before: before ? { metaTitle: before.meta_title, metaDescription: before.meta_description, intro: before.intro } : null,
        after: { metaTitle, metaDescription, intro },
      });
    });
    return this.getPage(path);
  }

  async deletePage(actorId: string, rawPath: string): Promise<void> {
    await this.savePage(actorId, { path: rawPath, metaTitle: null, metaDescription: null, intro: null });
  }

  async listRedirects(q: string | undefined, page: number): Promise<{ data: SeoRedirectDto[]; meta: PageMetaDto }> {
    const filter = q?.trim() ? `WHERE from_path ILIKE $1 OR to_path ILIKE $1` : '';
    const params = q?.trim() ? [`%${q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`] : [];
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT * FROM seo_redirects ${filter} ORDER BY created_at DESC, from_path LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
        params,
      ) as Promise<RedirectRow[]>,
      this.db.query(`SELECT count(*)::int AS total FROM seo_redirects ${filter}`, params) as Promise<{ total: number }[]>,
    ]);
    return { data: rows.map(redirectDto), meta: { page, pageSize: PAGE_SIZE, total } };
  }

  /**
   * Adds or replaces a redirect. The old path must not be a live page (it would never be
   * reached); the target is a path on this site; no loops.
   */
  async saveRedirect(actorId: string, body: SeoRedirectBody): Promise<SeoRedirectDto> {
    const fromPath = normalizePath(body.fromPath);
    const toPath = body.statusCode === 410 ? null : body.toPath ? normalizePath(body.toPath) : null;
    if (body.statusCode !== 410 && !toPath) throw invalid('toPath', 'Nhập đường dẫn đích.');
    if (fromPath === '/') throw invalid('fromPath', 'Không chuyển hướng trang chủ.');
    if (toPath === fromPath) throw invalid('toPath', 'Đường dẫn đích phải khác đường dẫn cũ.');
    const live = await this.seo.resolvePage(fromPath);
    if (live && LIVE_KINDS.has(live.kind)) {
      throw new AppException('PATH_IS_LIVE', 'Đường dẫn cũ đang là một trang hoạt động, không thể chuyển hướng.', HttpStatus.CONFLICT);
    }
    return this.db.transaction(async (em) => {
      await em.query(`SELECT pg_advisory_xact_lock(hashtext('seo_redirects'))`);
      if (toPath) {
        // Follow the chain from the target; reaching fromPath again would loop.
        let next: string | null = toPath;
        for (let hop = 0; next && hop < 10; hop += 1) {
          if (next === fromPath) throw new AppException('REDIRECT_LOOP', 'Chuyển hướng này tạo vòng lặp.', HttpStatus.CONFLICT);
          const [row]: { to_path: string | null }[] = await em.query('SELECT to_path FROM seo_redirects WHERE from_path = $1', [next]);
          next = row?.to_path ?? null;
        }
      }
      const [before]: RedirectRow[] = await em.query('SELECT * FROM seo_redirects WHERE from_path = $1 FOR UPDATE', [fromPath]);
      const [row]: RedirectRow[] = await em.query(
        `INSERT INTO seo_redirects (from_path, to_path, status_code) VALUES ($1, $2, $3)
         ON CONFLICT (from_path) DO UPDATE SET to_path = $2, status_code = $3 RETURNING *`,
        [fromPath, toPath, body.statusCode],
      );
      await this.audit.log(em, {
        actorUserId: actorId,
        action: 'SEO_REDIRECT_SAVE',
        targetType: 'SEO_REDIRECT',
        targetId: fromPath,
        before: before ? { toPath: before.to_path, statusCode: before.status_code } : null,
        after: { toPath, statusCode: body.statusCode },
      });
      return redirectDto(row);
    });
  }

  async deleteRedirect(actorId: string, rawPath: string): Promise<void> {
    const fromPath = normalizePath(rawPath);
    await this.db.transaction(async (em) => {
      // DELETE ... RETURNING answers [rows, rowCount] in TypeORM
      const [[row]]: [RedirectRow[], number] = await em.query(
        'DELETE FROM seo_redirects WHERE from_path = $1 RETURNING *',
        [fromPath],
      );
      if (!row) throw new AppException('REDIRECT_NOT_FOUND', 'Không tìm thấy chuyển hướng.', HttpStatus.NOT_FOUND);
      await this.audit.log(em, {
        actorUserId: actorId,
        action: 'SEO_REDIRECT_DELETE',
        targetType: 'SEO_REDIRECT',
        targetId: fromPath,
        before: { toPath: row.to_path, statusCode: row.status_code },
      });
    });
  }

  /** The canonical path of a listing page (posts, designs, landing pages), or 422. */
  private async listingPath(rawPath: string): Promise<string> {
    const page = await this.seo.resolvePage(rawPath);
    const isListing =
      page?.kind === 'listing' ||
      page?.kind === 'design-listing' ||
      page?.kind === 'landing-listing' ||
      page?.kind === 'designer-listing';
    if (!page || !isListing || page.canonicalPath !== normalizePath(rawPath)) {
      throw invalid('path', 'Đường dẫn không phải trang danh sách (tin, mẫu nhà, nhà thiết kế, dự án, môi giới, doanh nghiệp).');
    }
    return page.canonicalPath;
  }

  private async dto(path: string, row: ContentRow | null): Promise<SeoPageDto> {
    const page = await this.seo.resolvePage(path);
    const texts = page?.listing ?? page?.designListing ?? page?.landingListing;
    return {
      path,
      metaTitle: row?.meta_title ?? null,
      metaDescription: row?.meta_description ?? null,
      intro: row?.intro ?? null,
      autoTitle: texts?.h1 ?? '',
      autoDescription: texts?.description ?? '',
      updatedBy: row?.updated_by_name ?? null,
      updatedAt: row?.updated_at?.toISOString() ?? null,
    };
  }
}

const redirectDto = (row: RedirectRow): SeoRedirectDto => ({
  fromPath: row.from_path,
  toPath: row.to_path,
  statusCode: row.status_code,
  hits: Number(row.hits),
  createdAt: row.created_at.toISOString(),
});
