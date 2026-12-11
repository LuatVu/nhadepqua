import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import { slugify } from '../../common/slug.js';
import { ChargeService, type ChargeResult } from '../billing/charge.service.js';
import { FeesService } from '../billing/fees.service.js';
import { CatalogService, type CatalogSnapshot } from '../catalog/catalog.service.js';
import type { PaymentInfoDto } from '../my-posts/dto/my-post.dto.js';
import { postPath } from '../posts/post.entities.js';
import { UploadEntity } from '../uploads/upload.entity.js';
import { UploadsService } from '../uploads/uploads.service.js';
import type {
  LandingFeeDto,
  LandingPageBody,
  MyLandingDetailDto,
  MyLandingSummaryDto,
  MyProjectPostsResponseDto,
} from './dto/landing.dto.js';
import { LandingPageEntity } from './landing.entities.js';
import { LANDING_STATUS_LABELS, LandingMapper, effectiveLandingStatus } from './landing.mapper.js';
import {
  KIND_LABELS,
  LANDING_KINDS,
  type LandingKind,
  PUBLISH_FEES,
  RENEW_FEES,
  type SectionInput,
  type StoredImage,
  checkSections,
  landingPath,
  pointFromMapsLink,
  sectionUploadIds,
  storeSections,
  storedImageKeys,
} from './landing-rules.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DURATION_DAYS = 90;

export const landingNotFound = () => new AppException('LANDING_NOT_FOUND', 'Không tìm thấy landing page.', HttpStatus.NOT_FOUND);

const invalid = (fields: { field: string; message: string }[]) =>
  new AppException('VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', HttpStatus.BAD_REQUEST, { fields });

const paymentInfo = (charge: ChargeResult): PaymentInfoDto => ({
  paidBy: charge.paidBy,
  amount: charge.amount,
  promo: charge.promo,
  main: charge.main,
  replayed: charge.replayed,
});
const REPLAYED: PaymentInfoDto = { paidBy: 'WALLET', amount: 0, promo: 0, main: 0, replayed: true };

/** Fields a page needs before it can be published (UC-PROJECT-03). */
const REQUIRED_TO_PUBLISH: { field: keyof LandingPageEntity; name: string; label: string }[] = [
  { field: 'summary', name: 'summary', label: 'Mô tả ngắn' },
  { field: 'coverImageKey', name: 'coverUploadId', label: 'Ảnh bìa' },
  { field: 'provinceCode', name: 'provinceCode', label: 'Tỉnh/thành' },
  { field: 'wardCode', name: 'wardCode', label: 'Phường/xã' },
  { field: 'contactPhone', name: 'contactPhone', label: 'Số điện thoại' },
];

export interface LandingActionResult {
  data: MyLandingDetailDto;
  payment: PaymentInfoDto;
}

/**
 * The signed-in user's landing pages (UC-PROJECT-02, 03, UC-PROFILE-03). Ownership is part
 * of every query; someone else's page answers 404. Fees are paid from the wallet only.
 */
@Injectable()
export class MyLandingPagesService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly catalog: CatalogService,
    private readonly uploads: UploadsService,
    private readonly charges: ChargeService,
    private readonly fees: FeesService,
    private readonly mapper: LandingMapper,
    private readonly media: MediaUrlService,
  ) {}

  async list(userId: string): Promise<MyLandingSummaryDto[]> {
    const pages = await this.db
      .getRepository(LandingPageEntity)
      .createQueryBuilder('l')
      .where('l.owner_user_id = :userId AND l.deleted_at IS NULL', { userId })
      .orderBy('l.updated_at', 'DESC')
      .getMany();
    const counts: { landing_page_id: string; total: number; fresh: number }[] = pages.length
      ? await this.db.query(
          `SELECT landing_page_id, count(*)::int AS total, count(*) FILTER (WHERE status = 'NEW')::int AS fresh
           FROM leads WHERE owner_user_id = $1 AND landing_page_id = ANY($2::uuid[]) GROUP BY landing_page_id`,
          [userId, pages.map((p) => p.id)],
        )
      : [];
    const byPage = new Map(counts.map((c) => [c.landing_page_id, c]));
    return pages.map((page) => {
      const status = effectiveLandingStatus(page);
      return {
        id: page.id,
        publicId: page.publicId,
        kind: { code: page.kind, label: KIND_LABELS[page.kind] },
        path: landingPath(page),
        title: page.title,
        status: { code: status, label: LANDING_STATUS_LABELS[status] },
        coverUrl: this.media.url(page.coverImageKey),
        viewCount: page.viewCount,
        leadCount: byPage.get(page.id)?.total ?? 0,
        newLeadCount: byPage.get(page.id)?.fresh ?? 0,
        removalNote: page.removalNote,
        publishedAt: page.publishedAt?.toISOString() ?? null,
        expiresAt: page.expiresAt?.toISOString() ?? null,
        updatedAt: page.updatedAt.toISOString(),
      };
    });
  }

  /** Fees in force per page kind (shown before paying; the server charges its own figure). */
  async feeList(): Promise<LandingFeeDto[]> {
    const fees = await this.fees.list([...Object.values(PUBLISH_FEES), ...Object.values(RENEW_FEES)]);
    const find = (action: string) => fees.find((fee) => fee.action === action);
    return LANDING_KINDS.map((kind) => ({
      kind: { code: kind, label: KIND_LABELS[kind] },
      publishAmount: find(PUBLISH_FEES[kind])?.amount ?? null,
      publishDays: find(PUBLISH_FEES[kind])?.durationDays ?? null,
      renewAmount: find(RENEW_FEES[kind])?.amount ?? null,
      renewDays: find(RENEW_FEES[kind])?.durationDays ?? null,
    }));
  }

  async detail(userId: string, id: string): Promise<MyLandingDetailDto> {
    const page = await this.db.getRepository(LandingPageEntity).findOneBy({ id, ownerUserId: userId, deletedAt: IsNull() });
    if (!page) throw landingNotFound();
    return this.toDetail(this.db.manager, page);
  }

  async create(userId: string, body: LandingPageBody): Promise<MyLandingDetailDto> {
    const snapshot = await this.catalog.get();
    return this.db.transaction(async (em) => {
      await em.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
      await this.assertKindFree(em, userId, body.kind, null);
      const content = await this.content(em, userId, body, snapshot, new Set());
      const id = uuidv7();
      await em.insert(LandingPageEntity, {
        id,
        ownerUserId: userId,
        kind: body.kind,
        ...content,
        status: 'DRAFT',
        publishedAt: null,
        expiresAt: null,
        removedAt: null,
        removalNote: null,
        deletedAt: null,
      });
      return this.toDetail(em, await em.findOneByOrFail(LandingPageEntity, { id }));
    });
  }

  /** Saves the content; a live page changes at once and nothing is charged. */
  async update(userId: string, id: string, body: LandingPageBody): Promise<MyLandingDetailDto> {
    const snapshot = await this.catalog.get();
    return this.db.transaction(async (em) => {
      const page = await this.lockOwn(em, userId, id);
      if (page.status === 'REMOVED') throw removed();
      if (body.kind !== page.kind) {
        if (page.publishedAt) {
          throw new AppException('LANDING_KIND_LOCKED', 'Không đổi được loại trang sau khi đã xuất bản.', HttpStatus.CONFLICT);
        }
        await em.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
        await this.assertKindFree(em, userId, body.kind, id);
      }
      const content = await this.content(em, userId, body, snapshot, this.imageKeys(page));
      await em.update(LandingPageEntity, { id }, { kind: body.kind, ...content });
      await em.query('UPDATE landing_pages SET updated_at = now() WHERE id = $1', [id]);
      await this.orphanDropped(em, userId, page, content);
      return this.toDetail(em, await em.findOneByOrFail(LandingPageEntity, { id }));
    });
  }

  /**
   * Draft to live (UC-PROJECT-03): the publish fee of the page kind from the wallet, in the
   * same transaction. Missing fields: 400 LANDING_INCOMPLETE; not enough money: 402 and the
   * page stays a draft. Calling again never pays twice (key {ACTION}:{pageId}).
   */
  async publish(userId: string, id: string): Promise<LandingActionResult> {
    return this.db.transaction(async (em) => {
      const page = await this.lockOwn(em, userId, id);
      const status = effectiveLandingStatus(page);
      if (status === 'PUBLISHED') return { data: await this.toDetail(em, page), payment: REPLAYED };
      if (status === 'REMOVED') throw removed();
      if (status === 'EXPIRED') {
        throw new AppException('LANDING_NOT_DRAFT', 'Trang đã hết hạn: dùng chức năng Gia hạn để hiển thị lại.', HttpStatus.CONFLICT);
      }
      const missing = this.missing(page);
      if (missing.length) {
        throw new AppException('LANDING_INCOMPLETE', 'Cần điền đủ thông tin trước khi xuất bản.', HttpStatus.BAD_REQUEST, {
          fields: missing.map((m) => ({ field: m.name, message: `Thiếu ${m.label.toLowerCase()}.` })),
        });
      }
      const action = PUBLISH_FEES[page.kind];
      const charge = await this.charges.chargeLanding(em, userId, {
        action,
        key: `${action}:${page.id}`,
        reference: { type: 'LANDING_PAGE', id: page.id },
      });
      const now = new Date();
      const changes = {
        status: 'PUBLISHED' as const,
        publishedAt: now,
        expiresAt: new Date(now.getTime() + (charge.durationDays ?? DEFAULT_DURATION_DAYS) * DAY_MS),
      };
      await em.update(LandingPageEntity, { id }, changes);
      return { data: await this.toDetail(em, Object.assign(page, changes)), payment: paymentInfo(charge) };
    });
  }

  /**
   * Adds the renew duration of the page kind (T46): from the current expiry while live,
   * from now once expired. Wallet only; the same Idempotency-Key never pays twice.
   */
  async renew(userId: string, id: string, clientKey: string): Promise<LandingActionResult> {
    return this.db.transaction(async (em) => {
      const page = await this.lockOwn(em, userId, id);
      if (page.status === 'REMOVED') throw removed();
      if (page.status === 'DRAFT') {
        throw new AppException('LANDING_NOT_PUBLISHED', 'Trang nháp chưa xuất bản nên chưa thể gia hạn.', HttpStatus.CONFLICT);
      }
      const action = RENEW_FEES[page.kind];
      const charge = await this.charges.chargeLanding(em, userId, {
        action,
        key: `${action}:${page.id}:${clientKey}`,
        reference: { type: 'LANDING_PAGE', id: page.id },
      });
      if (charge.replayed) return { data: await this.toDetail(em, page), payment: paymentInfo(charge) };
      const now = new Date();
      const from = page.expiresAt && page.expiresAt > now ? page.expiresAt : now;
      const changes = {
        status: 'PUBLISHED' as const,
        expiresAt: new Date(from.getTime() + (charge.durationDays ?? DEFAULT_DURATION_DAYS) * DAY_MS),
      };
      await em.update(LandingPageEntity, { id }, changes);
      return { data: await this.toDetail(em, Object.assign(page, changes)), payment: paymentInfo(charge) };
    });
  }

  /** Soft delete: the public page answers 410, nothing is refunded, images go to cleanup. */
  async remove(userId: string, id: string): Promise<void> {
    await this.db.transaction(async (em) => {
      const page = await this.lockOwn(em, userId, id);
      await em.update(LandingPageEntity, { id }, { deletedAt: new Date() });
      const keys = [...this.imageKeys(page)];
      if (keys.length) await em.update(UploadEntity, { userId, storageKey: In(keys) }, { status: 'ORPHANED' });
    });
  }

  /** Posts other people attached to my project (UC-POST-10), with the hidden flag. */
  async projectPosts(userId: string, id: string, page: number, pageSize: number): Promise<MyProjectPostsResponseDto> {
    const project = await this.db.getRepository(LandingPageEntity).findOneBy({ id, ownerUserId: userId });
    if (!project || project.deletedAt || project.kind !== 'PROJECT') throw landingNotFound();
    const where = `p.project_id = $1 AND p.deleted_at IS NULL AND p.status IN ('PUBLISHED','HIDDEN','EXPIRED')`;
    const [rows, [{ total }]] = await Promise.all([
      this.db.query(
        `SELECT p.public_id, p.slug, p.title, p.hidden_from_project, p.published_at, u.display_name
         FROM posts p JOIN users u ON u.id = p.user_id WHERE ${where}
         ORDER BY p.published_at DESC NULLS LAST, p.public_id DESC LIMIT $2 OFFSET $3`,
        [id, pageSize, (page - 1) * pageSize],
      ) as Promise<{ public_id: string; slug: string; title: string; hidden_from_project: boolean; published_at: Date | null; display_name: string }[]>,
      this.db.query(`SELECT count(*)::int AS total FROM posts p WHERE ${where}`, [id]) as Promise<{ total: number }[]>,
    ]);
    return {
      data: rows.map((row) => ({
        publicId: Number(row.public_id),
        path: postPath({ slug: row.slug, publicId: Number(row.public_id) }),
        title: row.title,
        ownerName: row.display_name,
        hidden: row.hidden_from_project,
        publishedAt: row.published_at?.toISOString() ?? null,
      })),
      meta: { page, pageSize, total },
    };
  }

  /** The project owner hides a post from (or shows it again on) the project page. */
  async setProjectPostHidden(userId: string, id: string, postPublicId: number, hidden: boolean): Promise<void> {
    const project = await this.db.getRepository(LandingPageEntity).findOneBy({ id, ownerUserId: userId });
    if (!project || project.deletedAt || project.kind !== 'PROJECT') throw landingNotFound();
    // UPDATE answers [rows, rowCount] in TypeORM
    const [, changed]: [unknown[], number] = await this.db.query(
      `UPDATE posts SET hidden_from_project = $3 WHERE project_id = $1 AND public_id = $2 AND deleted_at IS NULL RETURNING id`,
      [id, postPublicId, hidden],
    );
    if (!changed) throw new AppException('POST_NOT_FOUND', 'Không tìm thấy tin đăng.', HttpStatus.NOT_FOUND);
  }

  private async lockOwn(em: EntityManager, userId: string, id: string): Promise<LandingPageEntity> {
    const page = await em
      .createQueryBuilder(LandingPageEntity, 'l')
      .setLock('pessimistic_write')
      .where('l.id = :id AND l.owner_user_id = :userId AND l.deleted_at IS NULL', { id, userId })
      .getOne();
    if (!page) throw landingNotFound();
    return page;
  }

  /** At most one agent page and one business page per account (L2). Caller holds the user lock. */
  private async assertKindFree(em: EntityManager, userId: string, kind: LandingKind, exceptId: string | null): Promise<void> {
    if (kind === 'PROJECT') return;
    const [row]: { id: string }[] = await em.query(
      `SELECT id FROM landing_pages WHERE owner_user_id = $1 AND kind = $2 AND deleted_at IS NULL AND id IS DISTINCT FROM $3 LIMIT 1`,
      [userId, kind, exceptId],
    );
    if (row) {
      throw new AppException(
        'LANDING_KIND_LIMIT',
        `Mỗi tài khoản chỉ có một ${KIND_LABELS[kind].toLowerCase()}. Hãy sửa trang đã có.`,
        HttpStatus.CONFLICT,
        { existingId: row.id },
      );
    }
  }

  private missing(page: LandingPageEntity) {
    return REQUIRED_TO_PUBLISH.filter((r) => !page[r.field]);
  }

  /** Checks the body against the catalog and the owner's uploads; returns the columns to write. */
  private async content(em: EntityManager, userId: string, body: LandingPageBody, snapshot: CatalogSnapshot, currentKeys: Set<string>) {
    const problems: { field: string; message: string }[] = [];
    if (body.provinceCode && !snapshot.provinceByCode.has(body.provinceCode)) {
      problems.push({ field: 'provinceCode', message: 'Tỉnh/thành không hợp lệ.' });
    }
    if (body.wardCode && snapshot.wardByCode.get(body.wardCode)?.provinceCode !== body.provinceCode) {
      problems.push({ field: 'wardCode', message: 'Phường/xã không thuộc tỉnh/thành đã chọn.' });
    }
    const isProject = body.kind === 'PROJECT';
    const types = isProject ? [...new Set(body.propertyTypes ?? [])] : [];
    if (types.some((code) => !snapshot.propertyTypeByCode.has(code))) {
      problems.push({ field: 'propertyTypes', message: 'Loại hình không hợp lệ.' });
    }
    let point: { latitude: number; longitude: number } | null = null;
    if (body.mapLink) {
      point = pointFromMapsLink(body.mapLink);
      if (!point) {
        problems.push({
          field: 'mapLink',
          message: 'Không đọc được vị trí từ link này. Mở Google Maps trên máy tính, chép link đầy đủ trên thanh địa chỉ, hoặc kéo ghim trên bản đồ.',
        });
      }
    } else if (body.latitude != null || body.longitude != null) {
      if (body.latitude == null || body.longitude == null) problems.push({ field: 'latitude', message: 'Cần cả vĩ độ và kinh độ.' });
      else point = { latitude: body.latitude, longitude: body.longitude };
    }
    const sections = body.sections as SectionInput[];
    problems.push(...checkSections(sections));
    if (problems.length) throw invalid(problems);

    const ids = [...new Set([body.coverUploadId, body.avatarUploadId, ...sectionUploadIds(sections)].filter((v): v is string => !!v))];
    const uploads = await this.uploads.requireUsable(userId, ids, 'LANDING_IMAGE', currentKeys);
    const stored = new Map<string, StoredImage>(uploads.map((u) => [u.id, { key: u.storageKey, width: u.width, height: u.height }]));
    const newIds = uploads.filter((u) => u.status === 'PENDING').map((u) => u.id);
    if (newIds.length) await em.update(UploadEntity, { id: In(newIds) }, { status: 'ATTACHED', attachedAt: new Date() });

    return {
      title: body.title,
      slug: slugify(body.title) || 'trang',
      summary: body.summary ?? null,
      provinceCode: body.provinceCode ?? null,
      wardCode: body.provinceCode ? (body.wardCode ?? null) : null,
      address: body.address ?? null,
      contactPhone: body.contactPhone ?? null,
      zaloPhone: body.zaloPhone ?? null,
      latitude: point?.latitude ?? null,
      longitude: point?.longitude ?? null,
      coverImageKey: body.coverUploadId ? stored.get(body.coverUploadId)!.key : null,
      avatarKey: body.avatarUploadId ? stored.get(body.avatarUploadId)!.key : null,
      investor: isProject ? (body.investor ?? null) : null,
      propertyTypes: types,
      scale: isProject ? (body.scale ?? null) : null,
      priceFrom: isProject ? (body.priceFrom ?? null) : null,
      projectStatus: isProject ? (body.projectStatus ?? null) : null,
      sections: storeSections(sections, stored),
    };
  }

  private imageKeys(page: Pick<LandingPageEntity, 'coverImageKey' | 'avatarKey' | 'sections'>): Set<string> {
    return new Set([page.coverImageKey, page.avatarKey, ...storedImageKeys(page.sections)].filter((k): k is string => !!k));
  }

  /** Images no longer used by the page go to cleanup. */
  private async orphanDropped(
    em: EntityManager,
    userId: string,
    before: LandingPageEntity,
    after: Pick<LandingPageEntity, 'coverImageKey' | 'avatarKey' | 'sections'>,
  ): Promise<void> {
    const kept = this.imageKeys(after);
    const dropped = [...this.imageKeys(before)].filter((key) => !kept.has(key));
    if (dropped.length) await em.update(UploadEntity, { userId, storageKey: In(dropped) }, { status: 'ORPHANED' });
  }

  private async toDetail(em: EntityManager, page: LandingPageEntity): Promise<MyLandingDetailDto> {
    const keys = [...this.imageKeys(page)];
    const uploads = keys.length ? await em.findBy(UploadEntity, { userId: page.ownerUserId, storageKey: In(keys) }) : [];
    const uploadIds = new Map(uploads.map((u) => [u.storageKey, u.id]));
    const ref = (key: string | null) => (key ? { uploadId: uploadIds.get(key) ?? null, url: this.media.url(key)! } : null);
    const status = effectiveLandingStatus(page);
    return {
      id: page.id,
      publicId: page.publicId,
      path: landingPath(page),
      kind: page.kind,
      kindEditable: !page.publishedAt,
      status: { code: status, label: LANDING_STATUS_LABELS[status] },
      title: page.title,
      summary: page.summary,
      provinceCode: page.provinceCode,
      wardCode: page.wardCode,
      address: page.address,
      contactPhone: page.contactPhone,
      zaloPhone: page.zaloPhone,
      point: this.mapper.point(page),
      cover: ref(page.coverImageKey),
      avatar: ref(page.avatarKey),
      investor: page.investor,
      propertyTypes: page.propertyTypes,
      scale: page.scale,
      priceFrom: page.priceFrom,
      projectStatus: page.projectStatus,
      sections: this.mapper.sections(page.sections, uploadIds),
      missingToPublish: this.missing(page).map((m) => m.name),
      removalNote: page.removalNote,
      publishedAt: page.publishedAt?.toISOString() ?? null,
      expiresAt: page.expiresAt?.toISOString() ?? null,
      updatedAt: page.updatedAt.toISOString(),
    };
  }
}

const removed = () =>
  new AppException('LANDING_REMOVED', 'Trang đã bị gỡ do vi phạm nên không sửa, xuất bản hay gia hạn được.', HttpStatus.CONFLICT);
