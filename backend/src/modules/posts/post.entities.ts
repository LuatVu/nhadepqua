import { Column, Entity, PrimaryColumn } from 'typeorm';
import { bigintTransformer, numericTransformer } from '../../database/transformers.js';
import type { TransactionType } from '../catalog/catalog.labels.js';

export type PostStatus = 'DRAFT' | 'PUBLISHED' | 'HIDDEN' | 'EXPIRED';

/** Generated columns (public_id, price_per_m2, vip_rank, search_vector) are read-only. */
@Entity('posts')
export class PostEntity {
  @PrimaryColumn('uuid') id: string;
  @Column({ type: 'bigint', name: 'public_id', insert: false, update: false, transformer: bigintTransformer })
  publicId: number;
  @Column('uuid', { name: 'user_id' }) userId: string;
  @Column('text', { name: 'transaction_type' }) transactionType: TransactionType;
  @Column('text', { name: 'property_type' }) propertyType: string;
  @Column('text') title: string;
  @Column('text') slug: string;
  @Column('text') description: string;
  @Column('bigint', { nullable: true, transformer: bigintTransformer }) price: number | null;
  @Column('numeric', { name: 'area_m2', transformer: numericTransformer }) areaM2: number;
  @Column({
    type: 'bigint',
    name: 'price_per_m2',
    insert: false,
    update: false,
    nullable: true,
    transformer: bigintTransformer,
  })
  pricePerM2: number | null;
  @Column('smallint', { nullable: true }) bedrooms: number | null;
  @Column('smallint', { nullable: true }) bathrooms: number | null;
  @Column('smallint', { nullable: true }) floors: number | null;
  @Column('numeric', { name: 'frontage_m', nullable: true, transformer: numericTransformer })
  frontageM: number | null;
  @Column('numeric', { name: 'road_width_m', nullable: true, transformer: numericTransformer })
  roadWidthM: number | null;
  @Column('text', { nullable: true }) direction: string | null;
  @Column('text', { nullable: true }) furniture: string | null;
  @Column('text', { name: 'legal_status', nullable: true }) legalStatus: string | null;
  @Column('text', { name: 'province_code' }) provinceCode: string;
  @Column('text', { name: 'ward_code' }) wardCode: string;
  @Column('text', { nullable: true }) address: string | null;
  @Column('numeric', { nullable: true, transformer: numericTransformer }) latitude: number | null;
  @Column('numeric', { nullable: true, transformer: numericTransformer }) longitude: number | null;
  @Column('text', { name: 'contact_name' }) contactName: string;
  @Column('text', { name: 'contact_phone' }) contactPhone: string;
  @Column('text', { name: 'vip_level' }) vipLevel: string;
  @Column({ type: 'smallint', name: 'vip_rank', insert: false, update: false }) vipRank: number;
  @Column('text') status: PostStatus;
  @Column('timestamptz', { name: 'published_at', nullable: true }) publishedAt: Date | null;
  @Column('timestamptz', { name: 'expires_at', nullable: true }) expiresAt: Date | null;
  @Column('timestamptz', { name: 'bumped_at', nullable: true }) bumpedAt: Date | null;
  @Column('text', { name: 'cover_image_key', nullable: true }) coverImageKey: string | null;
  /** Project the post belongs to (UC-POST-10) */
  @Column('uuid', { name: 'project_id', nullable: true }) projectId: string | null;
  /** Hidden from the project page by the project owner */
  @Column({ type: 'boolean', name: 'hidden_from_project', insert: false }) hiddenFromProject: boolean;
  @Column({ type: 'timestamptz', name: 'created_at', insert: false, update: false }) createdAt: Date;
  @Column({ type: 'timestamptz', name: 'updated_at', insert: false, update: false }) updatedAt: Date;
  @Column('timestamptz', { name: 'deleted_at', nullable: true }) deletedAt: Date | null;
}

@Entity('post_images')
export class PostImageEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid', { name: 'post_id' }) postId: string;
  @Column('text', { name: 'storage_key' }) storageKey: string;
  @Column('integer', { nullable: true }) width: number | null;
  @Column('integer', { nullable: true }) height: number | null;
  @Column('smallint') position: number;
  @Column('boolean', { name: 'is_cover' }) isCover: boolean;
  @Column('text', { name: 'alt_text', nullable: true }) altText: string | null;
}

/** Public URL path of a post detail page (T19). */
export function postPath(post: Pick<PostEntity, 'slug' | 'publicId'>): string {
  return `/${post.slug}-pr${post.publicId}`;
}
