import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { v7 as uuidv7 } from 'uuid';
import { In, Repository } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import { RolesService } from '../users/roles.service.js';
import type { CreateUploadBody, CreatedUploadDto, UploadDto } from './dto/upload.dto.js';
import { EXTENSIONS, imageDimensions, sniffImageType, type ImageMimeType } from './image-check.js';
import { ObjectStorageService, PRESIGN_TTL_SECONDS } from './object-storage.service.js';
import { PDF_MIME_TYPE, PURPOSE_RULES, isPdf } from './upload-purposes.js';
import { UploadEntity, type UploadPurpose } from './upload.entity.js';
import { HEADER_BYTES, MAX_IMAGE_SIDE, MIN_IMAGE_SIDE } from './uploads.constants.js';

const notFound = () => new AppException('UPLOAD_NOT_FOUND', 'Không tìm thấy tệp đã tải lên.', HttpStatus.NOT_FOUND);

/**
 * Two steps: create (server picks the key, returns a presigned PUT), then complete
 * (server reads the stored file: size, magic bytes, dimensions). Only completed
 * uploads can be attached to a post, profile, design or product.
 */
@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);

  constructor(
    @InjectRepository(UploadEntity) private readonly uploads: Repository<UploadEntity>,
    private readonly storage: ObjectStorageService,
    private readonly media: MediaUrlService,
    private readonly roles: RolesService,
  ) {}

  async create(userId: string, body: CreateUploadBody): Promise<CreatedUploadDto> {
    const rule = PURPOSE_RULES[body.purpose];
    if (!(await this.roles.hasAny(userId, rule.roles))) {
      throw new AppException('FORBIDDEN', 'Bạn không có quyền tải loại tệp này lên.', HttpStatus.FORBIDDEN);
    }
    if (body.mimeType === PDF_MIME_TYPE && !rule.allowPdf) {
      throw new AppException('IMAGE_TYPE_NOT_ALLOWED', 'Chỉ nhận ảnh JPG, PNG hoặc WebP.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    if (body.sizeBytes > rule.maxBytes) {
      throw new AppException('FILE_TOO_LARGE', `Tệp vượt quá ${rule.sizeLabel}.`, HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const now = new Date();
    const id = uuidv7();
    const month = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const extension = body.mimeType === PDF_MIME_TYPE ? 'pdf' : EXTENSIONS[body.mimeType as ImageMimeType];
    const key = `${rule.folder}/${month}/${id}.${extension}`;
    const uploadUrl = await this.storage.presignPut(key, body.mimeType, rule.bucket);
    await this.uploads.insert({
      id,
      userId,
      bucket: rule.bucket,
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
    if (upload.sizeBytes !== null) return this.toDto(upload);

    const rule = PURPOSE_RULES[upload.purpose];
    const size = await this.storage.size(upload.storageKey, upload.bucket);
    if (size === null) {
      throw new AppException('UPLOAD_MISSING', 'Tệp chưa được tải lên xong, vui lòng thử lại.', HttpStatus.CONFLICT);
    }
    const reject = async (code: string, message: string): Promise<never> => {
      await this.storage.delete(upload.storageKey, upload.bucket).catch((error: unknown) => {
        this.logger.warn(`Could not delete rejected upload ${upload.id}: ${String(error)}`);
      });
      await this.uploads.update({ id }, { status: 'DELETED' });
      throw new AppException(code, message, HttpStatus.UNPROCESSABLE_ENTITY);
    };
    if (size > rule.maxBytes) return reject('FILE_TOO_LARGE', `Tệp vượt quá ${rule.sizeLabel}.`);

    const header = await this.storage.head(upload.storageKey, Math.min(size, HEADER_BYTES), upload.bucket);
    if (upload.mimeType === PDF_MIME_TYPE) {
      if (!isPdf(header)) return reject('FILE_TYPE_NOT_ALLOWED', 'Tệp không phải PDF hợp lệ.');
      await this.uploads.update({ id }, { sizeBytes: size });
      return this.toDto(Object.assign(upload, { sizeBytes: size }));
    }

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
    return this.toDto(Object.assign(upload, dims, { sizeBytes: size }));
  }

  /**
   * Verified uploads of this user for this purpose, in the order asked. Throws when one
   * is missing, unverified, or attached elsewhere (`allowAttached` keeps the owner's own).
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
        row.sizeBytes !== null &&
        (row.status === 'PENDING' || (row.status === 'ATTACHED' && allowAttachedKeys.has(row.storageKey)));
      if (!usable) {
        throw new AppException('UPLOAD_NOT_USABLE', 'Có tệp chưa tải lên xong hoặc không hợp lệ.', HttpStatus.UNPROCESSABLE_ENTITY, {
          uploadId: id,
        });
      }
      return row;
    });
  }

  private toDto(upload: UploadEntity): UploadDto {
    return {
      id: upload.id,
      url: upload.bucket === 'PUBLIC' ? this.media.url(upload.storageKey) : null,
      mimeType: upload.mimeType,
      sizeBytes: upload.sizeBytes!,
      width: upload.width,
      height: upload.height,
    };
  }
}
