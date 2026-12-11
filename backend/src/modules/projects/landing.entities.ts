import { Column, Entity, PrimaryColumn } from 'typeorm';
import { bigintTransformer, numericTransformer } from '../../database/transformers.js';
import type { LandingKind, ProjectStatus, StoredSection } from './landing-rules.js';

export type LandingStatus = 'DRAFT' | 'PUBLISHED' | 'EXPIRED' | 'REMOVED';

/** Project, agent and business pages (UC-PROJECT-*, UC-PROFILE-03). Generated columns are read-only. */
@Entity('landing_pages')
export class LandingPageEntity {
  @PrimaryColumn('uuid') id: string;
  @Column({ type: 'bigint', name: 'public_id', insert: false, update: false, transformer: bigintTransformer })
  publicId: number;
  @Column('uuid', { name: 'owner_user_id' }) ownerUserId: string;
  @Column('text') kind: LandingKind;
  @Column('text') title: string;
  @Column('text') slug: string;
  @Column('text', { nullable: true }) summary: string | null;
  @Column('text', { name: 'province_code', nullable: true }) provinceCode: string | null;
  @Column('text', { name: 'ward_code', nullable: true }) wardCode: string | null;
  @Column('text', { nullable: true }) address: string | null;
  @Column('text', { name: 'contact_phone', nullable: true }) contactPhone: string | null;
  @Column('text', { name: 'zalo_phone', nullable: true }) zaloPhone: string | null;
  @Column('numeric', { nullable: true, transformer: numericTransformer }) latitude: number | null;
  @Column('numeric', { nullable: true, transformer: numericTransformer }) longitude: number | null;
  @Column('jsonb') sections: StoredSection[];
  @Column('text', { name: 'cover_image_key', nullable: true }) coverImageKey: string | null;
  @Column('text', { name: 'avatar_key', nullable: true }) avatarKey: string | null;
  @Column('text', { nullable: true }) investor: string | null;
  @Column('text', { name: 'property_types', array: true }) propertyTypes: string[];
  @Column('text', { nullable: true }) scale: string | null;
  @Column('bigint', { name: 'price_from', nullable: true, transformer: bigintTransformer }) priceFrom: number | null;
  @Column('text', { name: 'project_status', nullable: true }) projectStatus: ProjectStatus | null;
  @Column('text') status: LandingStatus;
  @Column('timestamptz', { name: 'published_at', nullable: true }) publishedAt: Date | null;
  @Column('timestamptz', { name: 'expires_at', nullable: true }) expiresAt: Date | null;
  @Column({ type: 'bigint', name: 'view_count', insert: false, update: false, transformer: bigintTransformer }) viewCount: number;
  @Column('timestamptz', { name: 'removed_at', nullable: true }) removedAt: Date | null;
  @Column('text', { name: 'removal_note', nullable: true }) removalNote: string | null;
  @Column({ type: 'timestamptz', name: 'created_at', insert: false, update: false }) createdAt: Date;
  @Column({ type: 'timestamptz', name: 'updated_at', insert: false, update: false }) updatedAt: Date;
  @Column('timestamptz', { name: 'deleted_at', nullable: true }) deletedAt: Date | null;
}

export type LeadStatus = 'NEW' | 'CONTACTED' | 'CLOSED' | 'SPAM';
export type LeadNeed = 'BUY' | 'RENT' | 'ADVICE';
