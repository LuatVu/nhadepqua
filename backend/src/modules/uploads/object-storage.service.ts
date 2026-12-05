import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { Env } from '../../config/env.validation.js';

export const PRESIGN_TTL_SECONDS = 600;

/** Public bucket on Cloudflare R2 (S3 API). The browser uploads with a presigned PUT. */
@Injectable()
export class ObjectStorageService {
  private readonly client?: S3Client;
  private readonly bucket: string;

  constructor(config: ConfigService<Env, true>) {
    this.bucket = config.get('S3_PUBLIC_BUCKET');
    const endpoint = config.get('S3_ENDPOINT');
    const accessKeyId = config.get('S3_ACCESS_KEY_ID');
    const secretAccessKey = config.get('S3_SECRET_ACCESS_KEY');
    if (endpoint && accessKeyId && secretAccessKey && this.bucket) {
      this.client = new S3Client({
        endpoint,
        region: config.get('S3_REGION'),
        credentials: { accessKeyId, secretAccessKey },
        forcePathStyle: true,
        // Newer SDKs add a CRC32 of the (still empty) body to presigned URLs; R2 then
        // refuses the real file. Checksums only where the S3 API requires them.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
    }
  }

  get configured(): boolean {
    return Boolean(this.client);
  }

  presignPut(key: string, contentType: string): Promise<string> {
    return getSignedUrl(
      this.require(),
      new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType }),
      { expiresIn: PRESIGN_TTL_SECONDS, signableHeaders: new Set(['content-type']) },
    );
  }

  /** Size in bytes, or null when the object is missing. */
  async size(key: string): Promise<number | null> {
    try {
      const head = await this.require().send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return head.ContentLength ?? null;
    } catch (error) {
      if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
      throw error;
    }
  }

  /** The first `bytes` bytes (enough for the image header). */
  async head(key: string, bytes: number): Promise<Uint8Array> {
    const object = await this.require().send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=0-${bytes - 1}` }),
    );
    return object.Body!.transformToByteArray();
  }

  async delete(key: string): Promise<void> {
    await this.require().send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  private require(): S3Client {
    if (!this.client) {
      throw new AppException(
        'STORAGE_NOT_CONFIGURED',
        'Chưa cấu hình nơi lưu ảnh, tạm thời không tải ảnh lên được.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return this.client;
  }
}
