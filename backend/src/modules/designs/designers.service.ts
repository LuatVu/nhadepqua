import { ownerActive } from '../../common/owner-active.js';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import type { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import { slugify } from '../../common/slug.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { designCoverKeySql, designerPath } from './design.entities.js';
import type {
  AddProfilePhotoBody,
  DesignerCardDto,
  DesignerListResponseDto,
  DesignerProfileDto,
  DesignerSearchQuery,
  ProfilePhotoDto,
  UpdateDesignerProfileBody,
} from './dto/designer.dto.js';

/** Designers per page of /nha-thiet-ke. */
export const DESIGNER_PAGE_SIZE = 24;
const PREVIEWS_PER_DESIGNER = 3;
const HOUSE_TYPES_PER_DESIGNER = 2;

/** SQL: a designer shown in public lists: DESIGNER role, active owner, at least one approved design. */
const LISTED = `pp.kind = 'DESIGNER' AND ${ownerActive('pp.user_id')}
  AND EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = pp.user_id AND r.role = 'DESIGNER')
  AND EXISTS (SELECT 1 FROM designs d WHERE d.designer_user_id = pp.user_id AND d.status = 'APPROVED' AND d.deleted_at IS NULL)`;

/** Team and office photos on one profile. */
export const MAX_PROFILE_PHOTOS = 20;

interface ProfileRow {
  user_id: string;
  public_id: string;
  slug: string;
  display_name: string;
  bio: string | null;
  avatar_key: string | null;
  cover_key: string | null;
  contact_phone: string | null;
  zalo_phone: string | null;
  contact_email: string | null;
  website: string | null;
  offices: string[];
  working_hours: string | null;
  founded_year: number | null;
  team_size: number | null;
  service_province_codes: string[];
  verification_status: string;
  updated_at: Date;
}

interface PhotoRow {
  id: string;
  storage_key: string;
  width: number;
  height: number;
  caption: string | null;
}

const designerNotFound = () => new AppException('DESIGNER_NOT_FOUND', 'Không tìm thấy nhà thiết kế.', HttpStatus.NOT_FOUND);

/** Designer profiles (UC-DESIGN-07). A designer is a user with the DESIGNER role and a DESIGNER profile. */
@Injectable()
export class DesignersService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly media: MediaUrlService,
    private readonly catalog: CatalogService,
    private readonly uploads: UploadsService,
  ) {}

  async publicProfile(publicId: number): Promise<DesignerProfileDto> {
    const [row]: ProfileRow[] = await this.db.query(
      `SELECT pp.*, coalesce(pp.avatar_key, u.avatar_key) AS avatar_key FROM professional_profiles pp
       JOIN users u ON u.id = pp.user_id AND u.status = 'ACTIVE' AND u.deleted_at IS NULL
       JOIN user_roles r ON r.user_id = pp.user_id AND r.role = 'DESIGNER'
       WHERE pp.public_id = $1 AND pp.kind = 'DESIGNER'`,
      [publicId],
    );
    if (!row) throw designerNotFound();
    return this.toDto(row);
  }

  /** For the URL resolver: slug and ID of a visible designer, or null. */
  async findPublic(publicId: number): Promise<{ slug: string; publicId: number } | null> {
    const [row]: { slug: string }[] = await this.db.query(
      `SELECT pp.slug FROM professional_profiles pp JOIN user_roles r ON r.user_id = pp.user_id AND r.role = 'DESIGNER'
       JOIN users u ON u.id = pp.user_id AND u.status = 'ACTIVE' AND u.deleted_at IS NULL
       WHERE pp.public_id = $1 AND pp.kind = 'DESIGNER'`,
      [publicId],
    );
    return row ? { slug: row.slug, publicId } : null;
  }

  /** Designers with approved designs (/nha-thiet-ke), by design count or newest first. */
  async search(query: DesignerSearchQuery): Promise<DesignerListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DESIGNER_PAGE_SIZE;
    const params: unknown[] = [];
    let where = LISTED;
    if (query.q) {
      params.push(query.q);
      where += ` AND f_search_text(pp.display_name) LIKE '%' || f_search_text($${params.length}) || '%'`;
    }
    const order = query.sort === 'newest' ? 'pp.created_at DESC, pp.public_id' : 'design_count DESC, pp.public_id';
    params.push(pageSize, (page - 1) * pageSize);
    const rows: (ProfileRow & { design_count: number; total: number })[] = await this.db.query(
      `SELECT pp.*, coalesce(pp.avatar_key, u.avatar_key) AS avatar_key, count(*) OVER ()::int AS total,
         (SELECT count(*)::int FROM designs d WHERE d.designer_user_id = pp.user_id AND d.status = 'APPROVED' AND d.deleted_at IS NULL) AS design_count
       FROM professional_profiles pp JOIN users u ON u.id = pp.user_id
       WHERE ${where} ORDER BY ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    const ids = rows.map((row) => row.user_id);
    const [snapshot, previews, types] = await Promise.all([
      this.catalog.get(),
      ids.length ? this.previews(ids) : [],
      ids.length
        ? (this.db.query(
            `SELECT designer_user_id, house_type, count(*)::int AS total FROM designs
             WHERE designer_user_id = ANY($1) AND status = 'APPROVED' AND deleted_at IS NULL
             GROUP BY designer_user_id, house_type ORDER BY designer_user_id, total DESC, house_type`,
            [ids],
          ) as Promise<{ designer_user_id: string; house_type: string }[]>)
        : [],
    ]);
    const typeLabel = new Map(snapshot.designHouseTypes.map((t) => [t.code, t.label]));
    const data: DesignerCardDto[] = rows.map((row) => {
      const publicId = Number(row.public_id);
      const provinceCode = row.service_province_codes[0];
      return {
        publicId,
        path: designerPath({ slug: row.slug, publicId }),
        displayName: row.display_name,
        avatarUrl: this.media.url(row.avatar_key),
        verified: row.verification_status === 'VERIFIED',
        provinceName: (provinceCode && snapshot.provinceByCode.get(provinceCode)?.name) || null,
        designCount: row.design_count,
        houseTypes: types
          .filter((t) => t.designer_user_id === row.user_id)
          .slice(0, HOUSE_TYPES_PER_DESIGNER)
          .map((t) => typeLabel.get(t.house_type) ?? t.house_type),
        previewUrls: previews.filter((p) => p.designer_user_id === row.user_id).flatMap((p) => this.media.url(p.display_key) ?? []),
      };
    });
    const total = rows.length ? rows[0].total : page > 1 ? await this.count() : 0;
    return { data, meta: { page, pageSize, total } };
  }

  /** Designers shown on /nha-thiet-ke (index threshold, sitemap). */
  async count(): Promise<number> {
    const [row]: { total: number }[] = await this.db.query(`SELECT count(*)::int AS total FROM professional_profiles pp WHERE ${LISTED}`);
    return row.total;
  }

  /** Cover renders of each designer's newest approved designs. */
  private previews(userIds: string[]): Promise<{ designer_user_id: string; display_key: string }[]> {
    return this.db.query(
      `SELECT designer_user_id, display_key FROM (
         SELECT d.designer_user_id, ${designCoverKeySql('d')} AS display_key,
           row_number() OVER (PARTITION BY d.designer_user_id ORDER BY d.created_at DESC, d.id) AS n
         FROM designs d
         WHERE d.designer_user_id = ANY($1) AND d.status = 'APPROVED' AND d.deleted_at IS NULL) x
       WHERE n <= ${PREVIEWS_PER_DESIGNER} AND display_key IS NOT NULL ORDER BY designer_user_id, n`,
      [userIds],
    );
  }

  /** Designers with at least one approved design, for the sitemap. */
  async sitemap(): Promise<{ path: string; updatedAt: Date }[]> {
    const rows: { slug: string; public_id: string; updated_at: Date }[] = await this.db.query(
      `SELECT pp.slug, pp.public_id, greatest(pp.updated_at, max(d.updated_at)) AS updated_at
       FROM professional_profiles pp JOIN designs d ON d.designer_user_id = pp.user_id AND d.status = 'APPROVED' AND d.deleted_at IS NULL
       JOIN user_roles r ON r.user_id = pp.user_id AND r.role = 'DESIGNER'
       WHERE pp.kind = 'DESIGNER' AND ${ownerActive('pp.user_id')} GROUP BY pp.user_id ORDER BY pp.public_id`,
    );
    return rows.map((row) => ({ path: designerPath({ slug: row.slug, publicId: Number(row.public_id) }), updatedAt: row.updated_at }));
  }

  async myProfile(userId: string): Promise<DesignerProfileDto> {
    return this.toDto(await this.requireOwn(userId));
  }

  async update(userId: string, body: UpdateDesignerProfileBody): Promise<DesignerProfileDto> {
    const current = await this.requireOwn(userId);
    if (body.serviceProvinceCodes) {
      const snapshot = await this.catalog.get();
      const unknown = body.serviceProvinceCodes.filter((code) => !snapshot.provinceByCode.has(code));
      if (unknown.length) {
        throw new AppException('VALIDATION_ERROR', 'Có tỉnh/thành không hợp lệ.', HttpStatus.BAD_REQUEST, {
          fields: [{ field: 'serviceProvinceCodes', message: 'Có tỉnh/thành không hợp lệ.' }],
        });
      }
    }
    const avatar = body.avatarUploadId ? (await this.uploads.requireUsable(userId, [body.avatarUploadId], 'AVATAR'))[0] : null;
    const cover = body.coverUploadId ? (await this.uploads.requireUsable(userId, [body.coverUploadId], 'PROFILE_COVER'))[0] : null;
    const pick = <T>(value: T | undefined, fallback: T): T => (value === undefined ? fallback : value);
    const displayName = body.displayName ?? current.display_name;
    await this.db.transaction(async (em) => {
      await em.query(
        `UPDATE professional_profiles SET display_name = $2, slug = $3, bio = $4, contact_phone = $5, zalo_phone = $6,
           contact_email = $7, website = $8, offices = $9, working_hours = $10, founded_year = $11, team_size = $12,
           service_province_codes = $13, avatar_key = $14, cover_key = $15
         WHERE user_id = $1`,
        [
          userId,
          displayName,
          slugify(displayName) || 'nha-thiet-ke',
          pick(body.bio, current.bio),
          pick(body.contactPhone, current.contact_phone),
          pick(body.zaloPhone, current.zalo_phone),
          pick(body.contactEmail, current.contact_email),
          pick(body.website, current.website),
          pick(body.offices, current.offices),
          pick(body.workingHours, current.working_hours),
          pick(body.foundedYear, current.founded_year),
          pick(body.teamSize, current.team_size),
          pick(body.serviceProvinceCodes, current.service_province_codes),
          body.avatarUploadId === undefined ? current.avatar_key : (avatar?.storageKey ?? null),
          body.coverUploadId === undefined ? current.cover_key : (cover?.storageKey ?? null),
        ],
      );
      const attached = [avatar?.id, cover?.id].filter(Boolean);
      if (attached.length) {
        await em.query(`UPDATE uploads SET status = 'ATTACHED', attached_at = now() WHERE id = ANY($1)`, [attached]);
      }
    });
    return this.myProfile(userId);
  }

  async addPhoto(userId: string, body: AddProfilePhotoBody): Promise<ProfilePhotoDto> {
    await this.requireOwn(userId);
    const [upload] = await this.uploads.requireUsable(userId, [body.uploadId], 'PROFILE_GALLERY');
    return this.db.transaction(async (em) => {
      await em.query('SELECT 1 FROM professional_profiles WHERE user_id = $1 FOR UPDATE', [userId]);
      const [{ total, next }]: { total: number; next: number }[] = await em.query(
        'SELECT count(*)::int AS total, coalesce(max(position) + 1, 0)::int AS next FROM profile_media WHERE user_id = $1',
        [userId],
      );
      if (total >= MAX_PROFILE_PHOTOS) {
        throw new AppException('TOO_MANY_PHOTOS', `Tối đa ${MAX_PROFILE_PHOTOS} ảnh đội ngũ và văn phòng.`, HttpStatus.UNPROCESSABLE_ENTITY);
      }
      const id = uuidv7();
      await em.query(
        `INSERT INTO profile_media (id, user_id, storage_key, caption, width, height, position) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, userId, upload.storageKey, body.caption ?? null, upload.width, upload.height, next],
      );
      await em.query(`UPDATE uploads SET status = 'ATTACHED', attached_at = now() WHERE id = $1`, [upload.id]);
      return { id, url: this.media.url(upload.storageKey)!, width: upload.width!, height: upload.height!, caption: body.caption ?? null };
    });
  }

  async removePhoto(userId: string, photoId: string): Promise<void> {
    // DELETE ... RETURNING answers [rows, rowCount] in TypeORM
    const [[row]]: [{ storage_key: string }[], number] = await this.db.query(
      'DELETE FROM profile_media WHERE id = $1 AND user_id = $2 RETURNING storage_key',
      [photoId, userId],
    );
    if (!row) throw new AppException('PHOTO_NOT_FOUND', 'Không tìm thấy ảnh.', HttpStatus.NOT_FOUND);
    // The file is cleaned up with other orphaned uploads.
    await this.db.query(`UPDATE uploads SET status = 'ORPHANED' WHERE storage_key = $1 AND user_id = $2`, [row.storage_key, userId]);
  }

  private async requireOwn(userId: string): Promise<ProfileRow> {
    const [row]: ProfileRow[] = await this.db.query(
      `SELECT * FROM professional_profiles WHERE user_id = $1 AND kind = 'DESIGNER'`,
      [userId],
    );
    if (!row) throw designerNotFound();
    return row;
  }

  private async toDto(row: ProfileRow): Promise<DesignerProfileDto> {
    const [snapshot, photos, [stats], typeCounts] = await Promise.all([
      this.catalog.get(),
      this.db.query('SELECT id, storage_key, width, height, caption FROM profile_media WHERE user_id = $1 ORDER BY position, created_at', [
        row.user_id,
      ]) as Promise<PhotoRow[]>,
      this.db.query(
        `SELECT count(*)::int AS designs,
           (SELECT count(*)::int FROM design_downloads dl JOIN designs x ON x.id = dl.design_id WHERE x.designer_user_id = $1) AS downloads
         FROM designs d WHERE d.designer_user_id = $1 AND d.status = 'APPROVED' AND d.deleted_at IS NULL`,
        [row.user_id],
      ) as Promise<{ designs: number; downloads: number }[]>,
      this.db.query(
        `SELECT house_type, count(*)::int AS total FROM designs WHERE designer_user_id = $1 AND status = 'APPROVED' AND deleted_at IS NULL
         GROUP BY house_type`,
        [row.user_id],
      ) as Promise<{ house_type: string; total: number }[]>,
    ]);
    const publicId = Number(row.public_id);
    return {
      publicId,
      path: designerPath({ slug: row.slug, publicId }),
      displayName: row.display_name,
      bio: row.bio,
      avatarUrl: this.media.url(row.avatar_key),
      coverUrl: this.media.url(row.cover_key),
      verified: row.verification_status === 'VERIFIED',
      contactPhone: row.contact_phone,
      zaloPhone: row.zalo_phone,
      contactEmail: row.contact_email,
      website: row.website,
      offices: row.offices,
      workingHours: row.working_hours,
      foundedYear: row.founded_year,
      teamSize: row.team_size,
      serviceProvinces: row.service_province_codes.flatMap((code) => {
        const province = snapshot.provinceByCode.get(code);
        return province ? [{ code, name: province.name }] : [];
      }),
      gallery: photos.map((photo) => ({
        id: photo.id,
        url: this.media.url(photo.storage_key)!,
        width: photo.width,
        height: photo.height,
        caption: photo.caption,
      })),
      designCount: stats?.designs ?? 0,
      downloadCount: stats?.downloads ?? 0,
      houseTypeCounts: snapshot.designHouseTypes.flatMap((type) => {
        const count = typeCounts.find((row) => row.house_type === type.code)?.total ?? 0;
        return count ? [{ code: type.code, label: type.label, count }] : [];
      }),
      updatedAt: row.updated_at.toISOString(),
    };
  }
}

/**
 * Creates the DESIGNER profile of a user, if missing; called when the role is granted.
 * MVP: only the project owner is a designer (Q26).
 */
export async function ensureDesignerProfile(em: EntityManager, userId: string): Promise<void> {
  const [user]: { display_name: string; phone: string | null }[] = await em.query(
    'SELECT display_name, phone FROM users WHERE id = $1',
    [userId],
  );
  if (!user) return;
  await em.query(
    `INSERT INTO professional_profiles (user_id, kind, slug, display_name, contact_phone)
     VALUES ($1, 'DESIGNER', $2, $3, $4) ON CONFLICT (user_id) DO NOTHING`,
    [userId, slugify(user.display_name) || 'nha-thiet-ke', user.display_name, user.phone],
  );
}
