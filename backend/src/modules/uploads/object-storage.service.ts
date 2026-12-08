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

/** PUBLIC is served by the CDN at MEDIA_BASE_URL; PRIVATE only through short-lived signed URLs. */
export type Bucket = 'PUBLIC' | 'PRIVATE';

/** Cloudflare R2 (S3 API). The browser uploads with a presigned PUT. */
@Injectable()
export class ObjectStorageService {
  private readonly client?: S3Client;
  private readonly buckets: Record<Bucket, string>;

  constructor(config: ConfigService<Env, true>) {
    this.buckets = { PUBLIC: config.get('S3_PUBLIC_BUCKET'), PRIVATE: config.get('S3_PRIVATE_BUCKET') };
    const endpoint = config.get('S3_ENDPOINT');
    const accessKeyId = config.get('S3_ACCESS_KEY_ID');
    const secretAccessKey = config.get('S3_SECRET_ACCESS_KEY');
    if (endpoint && accessKeyId && secretAccessKey) {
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
    return Boolean(this.client && this.buckets.PUBLIC);
  }

  presignPut(key: string, contentType: string, bucket: Bucket = 'PUBLIC'): Promise<string> {
    const { client, name } = this.require(bucket);
    return getSignedUrl(client, new PutObjectCommand({ Bucket: name, Key: key, ContentType: contentType }), {
      expiresIn: PRESIGN_TTL_SECONDS,
      signableHeaders: new Set(['content-type']),
    });
  }

  /** Signed download link that saves the file under `fileName`. */
  presignGet(key: string, fileName: string, ttlSeconds: number, bucket: Bucket = 'PRIVATE'): Promise<string> {
    const { client, name } = this.require(bucket);
    const ascii = fileName.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '');
    return getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: name,
        Key: key,
        ResponseContentDisposition: `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      }),
      { expiresIn: ttlSeconds },
    );
  }

  /** Size in bytes, or null when the object is missing. */
  async size(key: string, bucket: Bucket = 'PUBLIC'): Promise<number | null> {
    const { client, name } = this.require(bucket);
    try {
      const head = await client.send(new HeadObjectCommand({ Bucket: name, Key: key }));
      return head.ContentLength ?? null;
    } catch (error) {
      if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
      throw error;
    }
  }

  /** The first `bytes` bytes (enough for the file header). */
  async head(key: string, bytes: number, bucket: Bucket = 'PUBLIC'): Promise<Uint8Array> {
    const { client, name } = this.require(bucket);
    const object = await client.send(new GetObjectCommand({ Bucket: name, Key: key, Range: `bytes=0-${bytes - 1}` }));
    return object.Body!.transformToByteArray();
  }

  async get(key: string, bucket: Bucket): Promise<Uint8Array> {
    const { client, name } = this.require(bucket);
    const object = await client.send(new GetObjectCommand({ Bucket: name, Key: key }));
    return object.Body!.transformToByteArray();
  }

  async put(key: string, body: Uint8Array, contentType: string, bucket: Bucket): Promise<void> {
    const { client, name } = this.require(bucket);
    await client.send(
      new PutObjectCommand({
        Bucket: name,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: bucket === 'PUBLIC' ? 'public, max-age=31536000, immutable' : undefined,
      }),
    );
  }

  async delete(key: string, bucket: Bucket = 'PUBLIC'): Promise<void> {
    const { client, name } = this.require(bucket);
    await client.send(new DeleteObjectCommand({ Bucket: name, Key: key }));
  }

  private require(bucket: Bucket): { client: S3Client; name: string } {
    const name = this.buckets[bucket];
    if (!this.client || !name) {
      throw new AppException(
        'STORAGE_NOT_CONFIGURED',
        'Chưa cấu hình nơi lưu tệp, tạm thời không tải tệp lên được.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { client: this.client, name };
  }
}
