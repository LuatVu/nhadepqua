import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import { In, Repository } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import type { CreateUploadBody, CreatedUploadDto, UploadDto } from './dto/upload.dto.js';
import { EXTENSIONS, imageDimensions, sniffImageType } from './image-check.js';
import { ObjectStorageService, PRESIGN_TTL_SECONDS } from './object-storage.service.js';
import { UploadEntity, type UploadPurpose } from './upload.entity.js';
import { HEADER_BYTES, MAX_IMAGE_BYTES, MAX_IMAGE_SIDE, MIN_IMAGE_SIDE } from './uploads.constants.js';

const FOLDERS: Record<UploadPurpose, string> = { POST_IMAGE: 'posts', AVATAR: 'avatars' };

const notFound = () => new AppException('UPLOAD_NOT_FOUND', 'Không tìm thấy ảnh đã tải lên.', HttpStatus.NOT_FOUND);

/**
 * Two steps: create (server picks the key, returns a presigned PUT), then complete
 * (server reads the stored file: size, magic bytes, dimensions). Only completed
 * uploads can be attached to a post or profile.
 */
@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);

  constructor(
    @InjectRepository(UploadEntity) private readonly uploads: Repository<UploadEntity>,
    private readonly storage: ObjectStorageService,
    private readonly media: MediaUrlService,
  ) {}

  async create(userId: string, body: CreateUploadBody): Promise<CreatedUploadDto> {
    const now = new Date();
    const id = uuidv7();
    const month = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const key = `${FOLDERS[body.purpose]}/${month}/${id}.${EXTENSIONS[body.mimeType]}`;
    const uploadUrl = await this.storage.presignPut(key, body.mimeType);
    await this.uploads.insert({
      id,
      userId,
      bucket: 'PUBLIC',
      storageKey: key,
      purpose: body.purpose,
      mimeType: body.mimeType,
      sizeBytes: null,
      width: null,
      height: null,
      status: 'PENDING',
      attachedAt: null,
    });
    return {
      id,
      uploadUrl,
      headers: { 'Content-Type': body.mimeType },
      expiresAt: new Date(now.getTime() + PRESIGN_TTL_SECONDS * 1000).toISOString(),
    };
  }

  async complete(userId: string, id: string): Promise<UploadDto> {
    const upload = await this.uploads.findOneBy({ id, userId });
    if (!upload || upload.status === 'DELETED') throw notFound();
    if (upload.width && upload.height) return this.toDto(upload);

    const size = await this.storage.size(upload.storageKey);
    if (size === null) {
      throw new AppException('UPLOAD_MISSING', 'Ảnh chưa được tải lên xong, vui lòng thử lại.', HttpStatus.CONFLICT);
    }
    const reject = async (code: string, message: string): Promise<never> => {
      await this.storage.delete(upload.storageKey).catch((error: unknown) => {
        this.logger.warn(`Could not delete rejected upload ${upload.id}: ${String(error)}`);
      });
      await this.uploads.update({ id }, { status: 'DELETED' });
      throw new AppException(code, message, HttpStatus.UNPROCESSABLE_ENTITY);
    };
    if (size > MAX_IMAGE_BYTES) return reject('IMAGE_TOO_LARGE', 'Ảnh vượt quá 10 MB.');

    const header = await this.storage.head(upload.storageKey, Math.min(size, HEADER_BYTES));
    const type = sniffImageType(header);
    if (!type || type !== upload.mimeType) {
      return reject('IMAGE_TYPE_NOT_ALLOWED', 'Chỉ nhận ảnh JPG, PNG hoặc WebP.');
    }
    const dims = imageDimensions(header);
    if (!dims) return reject('IMAGE_UNREADABLE', 'Không đọc được ảnh, vui lòng chọn ảnh khác.');
    if (Math.min(dims.width, dims.height) < MIN_IMAGE_SIDE || Math.max(dims.width, dims.height) > MAX_IMAGE_SIDE) {
      return reject('IMAGE_DIMENSIONS', `Ảnh cần mỗi cạnh từ ${MIN_IMAGE_SIDE} đến ${MAX_IMAGE_SIDE} điểm ảnh.`);
    }
    await this.uploads.update({ id }, { sizeBytes: size, width: dims.width, height: dims.height });
    return this.toDto(Object.assign(upload, dims));
  }

  /**
   * Verified uploads of this user for this purpose, in the order asked. Throws when one
   * is missing, unverified, or attached elsewhere (`allowAttached` keeps the post's own).
   */
  async requireUsable(
    userId: string,
    ids: string[],
    purpose: UploadPurpose,
    allowAttachedKeys: Set<string> = new Set(),
  ): Promise<UploadEntity[]> {
    if (ids.length === 0) return [];
    const rows = await this.uploads.findBy({ id: In(ids), userId, purpose });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => {
      const row = byId.get(id);
      const usable =
        row &&
        row.width !== null &&
        (row.status === 'PENDING' || (row.status === 'ATTACHED' && allowAttachedKeys.has(row.storageKey)));
      if (!usable) {
        throw new AppException('UPLOAD_NOT_USABLE', 'Có ảnh chưa tải lên xong hoặc không hợp lệ.', HttpStatus.UNPROCESSABLE_ENTITY, {
          uploadId: id,
        });
      }
      return row;
    });
  }

  private toDto(upload: Pick<UploadEntity, 'id' | 'storageKey' | 'width' | 'height'>): UploadDto {
    return { id: upload.id, url: this.media.url(upload.storageKey)!, width: upload.width!, height: upload.height! };
  }
}
