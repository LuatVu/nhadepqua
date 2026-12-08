import { Column, Entity, PrimaryColumn } from 'typeorm';
import { bigintTransformer } from '../../database/transformers.js';
import type { UploadPurpose } from './upload-purposes.js';

export type { UploadPurpose };
export type UploadStatus = 'PENDING' | 'ATTACHED' | 'ORPHANED' | 'DELETED';

/**
 * A file the browser or app put in storage with a presigned URL. Verified (width set)
 * by POST /uploads/:id/complete before anything may use it.
 */
@Entity('uploads')
export class UploadEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid', { name: 'user_id' }) userId: string;
  @Column('text') bucket: 'PUBLIC' | 'PRIVATE';
  @Column('text', { name: 'storage_key' }) storageKey: string;
  @Column('text') purpose: UploadPurpose;
  @Column('text', { name: 'mime_type' }) mimeType: string;
  @Column('bigint', { name: 'size_bytes', nullable: true, transformer: bigintTransformer })
  sizeBytes: number | null;
  /** Images only; null for PDF */
  @Column('integer', { nullable: true }) width: number | null;
  @Column('integer', { nullable: true }) height: number | null;
  @Column('text') status: UploadStatus;
  @Column({ type: 'timestamptz', name: 'created_at', insert: false, update: false }) createdAt: Date;
  @Column('timestamptz', { name: 'attached_at', nullable: true }) attachedAt: Date | null;
}
