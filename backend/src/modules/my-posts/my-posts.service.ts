import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import { slugify } from '../../common/slug.js';
import { TRANSACTION_TYPES } from '../catalog/catalog.labels.js';
import { CatalogService, type CatalogSnapshot } from '../catalog/catalog.service.js';
import { ChargeService, type ChargeResult } from '../billing/charge.service.js';
import { PostEntity, PostImageEntity, postPath } from '../posts/post.entities.js';
import { LandingPagesService } from '../projects/landing-pages.service.js';
import { UploadEntity } from '../uploads/upload.entity.js';
import { UploadsService } from '../uploads/uploads.service.js';
import type {
  MyPostCountsDto,
  MyPostDetailDto,
  MyPostListResponseDto,
  MyPostStatus,
  MyPostSummaryDto,
  MyPostsQuery,
  PaymentInfoDto,
  PostBody,
} from './dto/my-post.dto.js';

const STATUS_LABELS: Record<MyPostStatus, string> = {
  DRAFT: 'Tin nháp',
  PUBLISHED: 'Đang hiển thị',
  HIDDEN: 'Đã ẩn',
  EXPIRED: 'Hết hạn',
};
const DEFAULT_PAGE_SIZE = 20;
const DEFAULT_DURATION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const REPLAYED: PaymentInfoDto = { paidBy: 'QUOTA', amount: 0, promo: 0, main: 0, replayed: true };

const paymentInfo = (charge: ChargeResult): PaymentInfoDto => ({
  paidBy: charge.paidBy,
  amount: charge.amount,
  promo: charge.promo,
  main: charge.main,
  replayed: charge.replayed,
});

export interface PostActionResult {
  data: MyPostDetailDto;
  payment: PaymentInfoDto;
}

const notFound = () => new AppException('POST_NOT_FOUND', 'Không tìm thấy tin đăng.', HttpStatus.NOT_FOUND);

/** A published post whose time ran out shows as EXPIRED (the expiry job may not have run yet). */
export function effectiveStatus(post: Pick<PostEntity, 'status' | 'expiresAt'>, now = new Date()): MyPostStatus {
  if (post.status === 'PUBLISHED' && post.expiresAt && post.expiresAt <= now) return 'EXPIRED';
  return post.status;
}

const EFFECTIVE_STATUS_SQL = `CASE WHEN p.status = 'PUBLISHED' AND p.expires_at <= now() THEN 'EXPIRED' ELSE p.status END`;

/**
 * The signed-in user's own posts (UC-POST-01..04). Ownership is part of every WHERE
 * clause; a post of someone else answers 404, never 403.
 */
@Injectable()
export class MyPostsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly catalog: CatalogService,
    private readonly uploads: UploadsService,
    private readonly charges: ChargeService,
    private readonly media: MediaUrlService,
    private readonly landingPages: LandingPagesService,
  ) {}

  async list(userId: string, query: MyPostsQuery): Promise<MyPostListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const qb = this.db
      .getRepository(PostEntity)
      .createQueryBuilder('p')
      .where('p.user_id = :userId AND p.deleted_at IS NULL', { userId });
    if (query.status) qb.andWhere(`${EFFECTIVE_STATUS_SQL} = :status`, { status: query.status });
    qb.orderBy('p.updated_at', 'DESC').skip((page - 1) * pageSize).take(pageSize);

    const [[rows, total], countRows, snapshot] = await Promise.all([
      qb.getManyAndCount(),
      this.db.query(
        `SELECT ${EFFECTIVE_STATUS_SQL} AS status, count(*)::int AS total
         FROM posts p WHERE p.user_id = $1 AND p.deleted_at IS NULL GROUP BY 1`,
        [userId],
      ) as Promise<{ status: MyPostStatus; total: number }[]>,
      this.catalog.get(),
    ]);
    const ids = rows.map((row) => row.id);
    const stats: { post_id: string; images: number; favorites: number }[] = ids.length
      ? await this.db.query(
          `SELECT id AS post_id,
                  (SELECT count(*)::int FROM post_images i WHERE i.post_id = p.id) AS images,
                  (SELECT count(*)::int FROM post_favorites f WHERE f.post_id = p.id) AS favorites
           FROM posts p WHERE id = ANY($1)`,
          [ids],
        )
      : [];
    const statsById = new Map(stats.map((s) => [s.post_id, s]));
    const counts: MyPostCountsDto = { DRAFT: 0, PUBLISHED: 0, HIDDEN: 0, EXPIRED: 0 };
    for (const row of countRows) counts[row.status] = row.total;

    return {
      data: rows.map((row) =>
        this.summary(row, snapshot, statsById.get(row.id)?.images ?? 0, statsById.get(row.id)?.favorites ?? 0),
      ),
      meta: { page, pageSize, total },
      counts,
    };
  }

  async detail(userId: string, id: string): Promise<MyPostDetailDto> {
    const post = await this.db.getRepository(PostEntity).findOneBy({ id, userId, deletedAt: IsNull() });
    if (!post) throw notFound();
    return this.toDetail(this.db.manager, post);
  }

  async create(userId: string, body: PostBody): Promise<MyPostDetailDto> {
    const snapshot = await this.catalog.get();
    this.validatePlace(body, snapshot);
    const images = await this.uploads.requireUsable(userId, body.imageUploadIds ?? [], 'POST_IMAGE');
    const projectId = await this.projectId(body, null);
    return this.db.transaction(async (em) => {
      const id = uuidv7();
      await em.insert(PostEntity, {
        id,
        userId,
        ...this.content(body, snapshot),
        projectId,
        vipLevel: 'NORMAL',
        status: 'DRAFT',
        publishedAt: null,
        expiresAt: null,
        bumpedAt: null,
        coverImageKey: images[0]?.storageKey ?? null,
        latitude: null,
        longitude: null,
        deletedAt: null,
      });
      await this.replaceImages(em, id, images, new Set());
      const post = await em.findOneByOrFail(PostEntity, { id });
      return this.toDetail(em, post);
    });
  }

  /** Replaces the content. Status, VIP level and dates are kept: editing is free. */
  async update(userId: string, id: string, body: PostBody): Promise<MyPostDetailDto> {
    const snapshot = await this.catalog.get();
    this.validatePlace(body, snapshot);
    return this.db.transaction(async (em) => {
      const post = await this.lockOwn(em, userId, id);
      const projectId = await this.projectId(body, post.projectId);
      const current = await em.findBy(PostImageEntity, { postId: id });
      const currentKeys = new Set(current.map((image) => image.storageKey));
      const images = await this.uploads.requireUsable(userId, body.imageUploadIds ?? [], 'POST_IMAGE', currentKeys);
      await em.update(PostEntity, { id }, {
        ...this.content(body, snapshot),
        coverImageKey: images[0]?.storageKey ?? null,
        projectId,
      });
      await em.query('UPDATE posts SET updated_at = now() WHERE id = $1', [id]);
      await this.replaceImages(em, id, images, currentKeys);
      return this.toDetail(em, await em.findOneByOrFail(PostEntity, { id }));
    });
  }

  /**
   * Draft to published (UC-POST-01, BR-01) at the chosen VIP level: a package post of that
   * level if any, else the POST_PUBLISH fee from the wallet; all in the same transaction as
   * the status change. Not enough: 402 and the post stays a draft. Calling twice never
   * pays twice (key POST_PUBLISH:{postId}).
   */
  async publish(userId: string, id: string, vipLevel?: string): Promise<PostActionResult> {
    return this.db.transaction(async (em) => {
      const post = await this.lockOwn(em, userId, id);
      if (post.status === 'PUBLISHED' && effectiveStatus(post) === 'PUBLISHED') {
        return { data: await this.toDetail(em, post), payment: REPLAYED };
      }
      if (post.status !== 'DRAFT') {
        throw new AppException(
          'POST_NOT_DRAFT',
          'Chỉ đăng được tin nháp. Tin hết hạn sẽ gia hạn ở chức năng Gia hạn.',
          HttpStatus.CONFLICT,
        );
      }
      const level = vipLevel ?? post.vipLevel;
      const payment = await this.charges.chargePost(em, userId, {
        action: 'POST_PUBLISH',
        vipLevel: level,
        key: `POST_PUBLISH:${post.id}`,
        reference: { type: 'POST', id: post.id },
      });
      const days = payment.durationDays ?? DEFAULT_DURATION_DAYS;
      const now = new Date();
      const changes = {
        status: 'PUBLISHED' as const,
        vipLevel: level,
        publishedAt: now,
        bumpedAt: now,
        expiresAt: new Date(now.getTime() + days * DAY_MS),
      };
      await em.update(PostEntity, { id }, changes);
      return { data: await this.toDetail(em, Object.assign(post, changes)), payment: paymentInfo(payment) };
    });
  }

  /**
   * UC-POST-06: adds the POST_RENEW duration to a published, hidden or expired post, at its
   * VIP level (package post first, then wallet). An expired post comes back on top.
   */
  async renew(userId: string, id: string, clientKey: string): Promise<PostActionResult> {
    return this.db.transaction(async (em) => {
      const post = await this.lockOwn(em, userId, id);
      if (post.status === 'DRAFT') {
        throw new AppException('POST_NOT_PUBLISHED', 'Tin nháp chưa đăng nên chưa thể gia hạn.', HttpStatus.CONFLICT);
      }
      const payment = await this.charges.chargePost(em, userId, {
        action: 'POST_RENEW',
        vipLevel: post.vipLevel,
        key: `POST_RENEW:${post.id}:${clientKey}`,
        reference: { type: 'POST', id: post.id },
      });
      if (payment.replayed) return { data: await this.toDetail(em, post), payment: paymentInfo(payment) };
      const now = new Date();
      const days = payment.durationDays ?? DEFAULT_DURATION_DAYS;
      const from = post.expiresAt && post.expiresAt > now ? post.expiresAt : now;
      const expired = effectiveStatus(post, now) === 'EXPIRED';
      const changes: Partial<PostEntity> = {
        expiresAt: new Date(from.getTime() + days * DAY_MS),
        ...(expired ? { status: 'PUBLISHED' as const, bumpedAt: now } : {}),
      };
      await em.update(PostEntity, { id }, changes);
      return { data: await this.toDetail(em, Object.assign(post, changes)), payment: paymentInfo(payment) };
    });
  }

  /** UC-POST-05: moves a showing post to the top of its lists again (POST_BUMP fee, wallet only). */
  async bump(userId: string, id: string, clientKey: string): Promise<PostActionResult> {
    return this.db.transaction(async (em) => {
      const post = await this.lockOwn(em, userId, id);
      if (effectiveStatus(post) !== 'PUBLISHED') {
        throw new AppException('POST_NOT_PUBLISHED', 'Chỉ đẩy được tin đang hiển thị.', HttpStatus.CONFLICT);
      }
      const payment = await this.charges.chargePost(em, userId, {
        action: 'POST_BUMP',
        vipLevel: post.vipLevel,
        key: `POST_BUMP:${post.id}:${clientKey}`,
        reference: { type: 'POST', id: post.id },
      });
      if (payment.replayed) return { data: await this.toDetail(em, post), payment: paymentInfo(payment) };
      const changes = { bumpedAt: new Date() };
      await em.update(PostEntity, { id }, changes);
      return { data: await this.toDetail(em, Object.assign(post, changes)), payment: paymentInfo(payment) };
    });
  }

  /**
   * UC-POST-07: changes the VIP level until the post expires. Up: the POST_UPGRADE fee of
   * the new level (wallet). Down: free, nothing refunded.
   */
  async changeVip(userId: string, id: string, vipLevel: string, clientKey: string): Promise<PostActionResult> {
    const snapshot = await this.catalog.get();
    const rank = (code: string) => snapshot.vipLevels.find((v) => v.code === code)?.rank ?? 0;
    return this.db.transaction(async (em) => {
      const post = await this.lockOwn(em, userId, id);
      const status = effectiveStatus(post);
      if (status !== 'PUBLISHED' && status !== 'HIDDEN') {
        throw new AppException(
          'POST_NOT_PUBLISHED',
          'Chỉ đổi cấp VIP cho tin đang hiển thị hoặc đang ẩn (còn hạn).',
          HttpStatus.CONFLICT,
        );
      }
      if (vipLevel === post.vipLevel) {
        throw new AppException('SAME_VIP_LEVEL', 'Tin đã ở cấp này.', HttpStatus.CONFLICT);
      }
      let payment: PaymentInfoDto = { paidBy: 'WALLET', amount: 0, promo: 0, main: 0, replayed: false };
      if (rank(vipLevel) > rank(post.vipLevel)) {
        const charged = await this.charges.chargePost(em, userId, {
          action: 'POST_UPGRADE',
          vipLevel,
          key: `POST_UPGRADE:${post.id}:${vipLevel}:${clientKey}`,
          reference: { type: 'POST', id: post.id },
        });
        payment = paymentInfo(charged);
        if (charged.replayed) return { data: await this.toDetail(em, post), payment };
      }
      await em.update(PostEntity, { id }, { vipLevel });
      return { data: await this.toDetail(em, Object.assign(post, { vipLevel })), payment };
    });
  }

  /** UC-POST-04. Hiding does not stop the clock and costs nothing. */
  async hide(userId: string, id: string): Promise<MyPostDetailDto> {
    return this.db.transaction(async (em) => {
      const post = await this.lockOwn(em, userId, id);
      if (effectiveStatus(post) !== 'PUBLISHED') {
        throw new AppException('POST_NOT_PUBLISHED', 'Chỉ ẩn được tin đang hiển thị.', HttpStatus.CONFLICT);
      }
      await em.update(PostEntity, { id }, { status: 'HIDDEN' });
      return this.toDetail(em, Object.assign(post, { status: 'HIDDEN' as const }));
    });
  }

  async show(userId: string, id: string): Promise<MyPostDetailDto> {
    return this.db.transaction(async (em) => {
      const post = await this.lockOwn(em, userId, id);
      if (post.status !== 'HIDDEN') {
        throw new AppException('POST_NOT_HIDDEN', 'Tin này không ở trạng thái ẩn.', HttpStatus.CONFLICT);
      }
      // Its time may have run out while hidden: it then becomes an expired post.
      const status = post.expiresAt && post.expiresAt > new Date() ? 'PUBLISHED' : 'EXPIRED';
      await em.update(PostEntity, { id }, { status });
      return this.toDetail(em, Object.assign(post, { status }));
    });
  }

  /** Soft delete (BR-07): the public page answers 410, images are left for cleanup. */
  async remove(userId: string, id: string): Promise<void> {
    await this.db.transaction(async (em) => {
      await this.lockOwn(em, userId, id);
      await em.update(PostEntity, { id }, { deletedAt: new Date() });
      const images = await em.findBy(PostImageEntity, { postId: id });
      if (images.length) {
        await em.update(
          UploadEntity,
          { userId, storageKey: In(images.map((image) => image.storageKey)) },
          { status: 'ORPHANED' },
        );
      }
    });
  }

  private async lockOwn(em: EntityManager, userId: string, id: string): Promise<PostEntity> {
    const post = await em
      .createQueryBuilder(PostEntity, 'p')
      .setLock('pessimistic_write')
      .where('p.id = :id AND p.user_id = :userId AND p.deleted_at IS NULL', { id, userId })
      .getOne();
    if (!post) throw notFound();
    return post;
  }

  /**
   * UC-POST-10: the project a post belongs to. Keeping the current one is always allowed;
   * a new one must be a live project page in the post's province. Omitted = keep.
   */
  private async projectId(body: PostBody, currentId: string | null): Promise<string | null> {
    if (body.projectPublicId === undefined) return currentId;
    if (body.projectPublicId === null) return null;
    if (currentId && (await this.landingPages.projectForPost(currentId))?.publicId === body.projectPublicId) return currentId;
    const project = await this.landingPages.liveProject(body.projectPublicId);
    if (!project || project.provinceCode !== body.provinceCode) {
      throw new AppException('VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', HttpStatus.BAD_REQUEST, {
        fields: [{ field: 'projectPublicId', message: 'Dự án không còn hiển thị hoặc không cùng tỉnh/thành với tin.' }],
      });
    }
    return project.id;
  }

  private validatePlace(body: PostBody, snapshot: CatalogSnapshot): void {
    const fields: { field: string; message: string }[] = [];
    if (!snapshot.propertyTypes.some((t) => t.code === body.propertyType)) {
      fields.push({ field: 'propertyType', message: 'Loại nhà đất không hợp lệ.' });
    }
    if (!snapshot.provinceByCode.has(body.provinceCode)) {
      fields.push({ field: 'provinceCode', message: 'Tỉnh/thành không hợp lệ.' });
    } else if (snapshot.wardByCode.get(body.wardCode)?.provinceCode !== body.provinceCode) {
      fields.push({ field: 'wardCode', message: 'Phường/xã không thuộc tỉnh/thành đã chọn.' });
    }
    if (fields.length) {
      throw new AppException('VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', HttpStatus.BAD_REQUEST, { fields });
    }
  }

  private content(body: PostBody, snapshot: CatalogSnapshot) {
    const ward = snapshot.wardByCode.get(body.wardCode);
    return {
      transactionType: body.transactionType,
      propertyType: body.propertyType,
      title: body.title,
      slug: slugify(body.title) || slugify(`${TRANSACTION_TYPES[body.transactionType].label} ${ward?.name ?? ''}`) || 'tin-dang',
      description: body.description,
      price: body.price ?? null,
      areaM2: body.areaM2,
      bedrooms: body.bedrooms ?? null,
      bathrooms: body.bathrooms ?? null,
      floors: body.floors ?? null,
      frontageM: body.frontageM ?? null,
      roadWidthM: body.roadWidthM ?? null,
      direction: body.direction ?? null,
      furniture: body.furniture ?? null,
      legalStatus: body.legalStatus ?? null,
      provinceCode: body.provinceCode,
      wardCode: body.wardCode,
      address: body.address ?? null,
      contactName: body.contactName,
      contactPhone: body.contactPhone,
    };
  }

  private async replaceImages(
    em: EntityManager,
    postId: string,
    uploads: UploadEntity[],
    previousKeys: Set<string>,
  ): Promise<void> {
    await em.delete(PostImageEntity, { postId });
    if (uploads.length) {
      await em.insert(
        PostImageEntity,
        uploads.map((upload, position) => ({
          id: uuidv7(),
          postId,
          storageKey: upload.storageKey,
          width: upload.width,
          height: upload.height,
          position,
          isCover: position === 0,
          altText: null,
        })),
      );
      await em.update(UploadEntity, { id: In(uploads.map((u) => u.id)) }, { status: 'ATTACHED', attachedAt: new Date() });
    }
    const kept = new Set(uploads.map((u) => u.storageKey));
    const dropped = [...previousKeys].filter((key) => !kept.has(key));
    if (dropped.length) {
      await em.update(UploadEntity, { storageKey: In(dropped) }, { status: 'ORPHANED' });
    }
  }

  private summary(post: PostEntity, snapshot: CatalogSnapshot, imageCount: number, favoriteCount: number): MyPostSummaryDto {
    const province = snapshot.provinceByCode.get(post.provinceCode);
    const ward = snapshot.wardByCode.get(post.wardCode);
    const type = snapshot.propertyTypeByCode.get(post.propertyType);
    const vip = snapshot.vipLevels.find((v) => v.code === post.vipLevel);
    const status = effectiveStatus(post);
    return {
      id: post.id,
      publicId: post.publicId,
      path: postPath(post),
      title: post.title,
      status: { code: status, label: STATUS_LABELS[status] },
      transactionType: { code: post.transactionType, label: TRANSACTION_TYPES[post.transactionType].label },
      propertyType: { code: post.propertyType, label: type?.label ?? post.propertyType },
      price: post.price,
      areaM2: post.areaM2,
      province: { code: post.provinceCode, name: province?.name ?? '', slug: province?.slug ?? '' },
      ward: { code: post.wardCode, name: ward?.fullName ?? '', slug: ward?.slug ?? '' },
      vipLevel: { code: post.vipLevel, label: vip?.label ?? post.vipLevel },
      coverImageUrl: this.media.url(post.coverImageKey),
      imageCount,
      favoriteCount,
      publishedAt: post.publishedAt?.toISOString() ?? null,
      expiresAt: post.expiresAt?.toISOString() ?? null,
      bumpedAt: post.bumpedAt?.toISOString() ?? null,
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
    };
  }

  private async toDetail(em: EntityManager, post: PostEntity): Promise<MyPostDetailDto> {
    const images = await em.find(PostImageEntity, { where: { postId: post.id }, order: { position: 'ASC' } });
    const uploads = images.length
      ? await em.findBy(UploadEntity, { userId: post.userId, storageKey: In(images.map((i) => i.storageKey)) })
      : [];
    const uploadByKey = new Map(uploads.map((u) => [u.storageKey, u.id]));
    const status = effectiveStatus(post);
    const project = post.projectId ? await this.landingPages.projectForPost(post.projectId) : null;
    return {
      id: post.id,
      publicId: post.publicId,
      path: postPath(post),
      status: { code: status, label: STATUS_LABELS[status] },
      transactionType: post.transactionType,
      propertyType: post.propertyType,
      title: post.title,
      description: post.description,
      price: post.price,
      areaM2: post.areaM2,
      bedrooms: post.bedrooms,
      bathrooms: post.bathrooms,
      floors: post.floors,
      frontageM: post.frontageM,
      roadWidthM: post.roadWidthM,
      direction: post.direction,
      furniture: post.furniture,
      legalStatus: post.legalStatus,
      provinceCode: post.provinceCode,
      wardCode: post.wardCode,
      address: post.address,
      contactName: post.contactName,
      contactPhone: post.contactPhone,
      vipLevel: post.vipLevel,
      images: images.map((image) => ({
        uploadId: uploadByKey.get(image.storageKey) ?? null,
        url: this.media.url(image.storageKey)!,
        width: image.width,
        height: image.height,
      })),
      project,
      publishedAt: post.publishedAt?.toISOString() ?? null,
      expiresAt: post.expiresAt?.toISOString() ?? null,
      bumpedAt: post.bumpedAt?.toISOString() ?? null,
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
    };
  }
}
