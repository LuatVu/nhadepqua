import { Column, Entity, PrimaryColumn } from 'typeorm';
import { bigintTransformer, numericTransformer } from '../../database/transformers.js';

export type DesignStatus = 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'HIDDEN';
export type DesignMediaKind = 'RENDER' | 'DRAWING' | 'MODEL_3D';
export type ProcessingStatus = 'PENDING' | 'READY' | 'FAILED';

/** A house design (UC-DESIGN-05). Public only when APPROVED (Q23). URL /{slug}-md{publicId}. */
@Entity('designs')
export class DesignEntity {
  @PrimaryColumn('uuid') id: string;
  @Column({ type: 'bigint', name: 'public_id', insert: false, update: false, transformer: bigintTransformer }) publicId: number;
  @Column('uuid', { name: 'designer_user_id' }) designerUserId: string;
  @Column('text') title: string;
  @Column('text') slug: string;
  @Column('text', { nullable: true }) summary: string | null;
  @Column('text') description: string;
  @Column('text', { name: 'house_type' }) houseType: string;
  @Column('text', { nullable: true }) style: string | null;
  @Column('smallint') floors: number;
  @Column('numeric', { name: 'lot_width_m', nullable: true, transformer: numericTransformer }) lotWidthM: number | null;
  @Column('numeric', { name: 'lot_length_m', nullable: true, transformer: numericTransformer }) lotLengthM: number | null;
  @Column('numeric', { name: 'floor_area_m2', nullable: true, transformer: numericTransformer }) floorAreaM2: number | null;
  @Column('smallint', { nullable: true }) bedrooms: number | null;
  @Column('smallint', { nullable: true }) bathrooms: number | null;
  @Column('bigint', { name: 'est_cost_min', nullable: true, transformer: bigintTransformer }) estCostMin: number | null;
  @Column('bigint', { name: 'est_cost_max', nullable: true, transformer: bigintTransformer }) estCostMax: number | null;
  @Column('uuid', { name: 'cover_media_id', nullable: true }) coverMediaId: string | null;
  @Column('text') status: DesignStatus;
  @Column('text', { name: 'review_note', nullable: true }) reviewNote: string | null;
  @Column('timestamptz', { name: 'submitted_at', nullable: true }) submittedAt: Date | null;
  @Column('uuid', { name: 'reviewed_by', nullable: true }) reviewedBy: string | null;
  @Column('timestamptz', { name: 'reviewed_at', nullable: true }) reviewedAt: Date | null;
  @Column('timestamptz', { name: 'published_at', nullable: true }) publishedAt: Date | null;
  @Column({ type: 'timestamptz', name: 'created_at', insert: false, update: false }) createdAt: Date;
  @Column({ type: 'timestamptz', name: 'updated_at', insert: false, update: false }) updatedAt: Date;
  @Column('timestamptz', { name: 'deleted_at', nullable: true }) deletedAt: Date | null;
}

/**
 * A render (public image; the worker adds a WebP) or a drawing (private original; the
 * worker adds watermarked public previews and a copy stamped with the source).
 */
@Entity('design_media')
export class DesignMediaEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid', { name: 'design_id' }) designId: string;
  @Column('text') kind: DesignMediaKind;
  @Column('text', { nullable: true }) title: string | null;
  @Column('text', { name: 'storage_key' }) storageKey: string;
  @Column('text', { name: 'display_key', nullable: true }) displayKey: string | null;
  @Column('text', { name: 'preview_keys', array: true }) previewKeys: string[];
  @Column('text', { name: 'download_key', nullable: true }) downloadKey: string | null;
  @Column('smallint', { name: 'page_count', nullable: true }) pageCount: number | null;
  @Column('text', { name: 'mime_type' }) mimeType: string;
  @Column('bigint', { name: 'size_bytes', nullable: true, transformer: bigintTransformer }) sizeBytes: number | null;
  @Column('integer', { nullable: true }) width: number | null;
  @Column('integer', { nullable: true }) height: number | null;
  @Column('smallint') position: number;
  @Column('text', { name: 'processing_status' }) processingStatus: ProcessingStatus;
  @Column('smallint', { name: 'processing_attempts' }) processingAttempts: number;
  @Column('timestamptz', { name: 'processed_at', nullable: true }) processedAt: Date | null;
  @Column({ type: 'timestamptz', name: 'created_at', insert: false, update: false }) createdAt: Date;
}

/** A furniture point on a render, at relative coordinates 0..1 (UC-AFF-02). */
@Entity('design_hotspots')
export class DesignHotspotEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid', { name: 'design_id' }) designId: string;
  @Column('uuid', { name: 'media_id' }) mediaId: string;
  @Column('uuid', { name: 'product_id', nullable: true }) productId: string | null;
  @Column('text') kind: 'IMAGE_2D' | 'MODEL_3D';
  @Column('numeric', { nullable: true, transformer: numericTransformer }) x: number | null;
  @Column('numeric', { nullable: true, transformer: numericTransformer }) y: number | null;
  @Column('text', { nullable: true }) label: string | null;
  @Column({ type: 'timestamptz', name: 'created_at', insert: false, update: false }) createdAt: Date;
}

export function designPath(design: Pick<DesignEntity, 'slug' | 'publicId'>): string {
  return `/${design.slug}-md${design.publicId}`;
}

/** SQL: display key of the cover render of design alias `d` (chosen cover, else the first ready render), or NULL. */
export function designCoverKeySql(d: string): string {
  return `(SELECT m.display_key FROM design_media m
    WHERE m.design_id = ${d}.id AND m.kind = 'RENDER' AND m.processing_status = 'READY'
    ORDER BY (m.id = ${d}.cover_media_id) DESC, m.position, m.created_at LIMIT 1)`;
}

export function designerPath(profile: { slug: string; publicId: number }): string {
  return `/${profile.slug}-tk${profile.publicId}`;
}
