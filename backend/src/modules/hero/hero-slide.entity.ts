import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('hero_slides')
export class HeroSlideEntity {
  @PrimaryColumn('uuid') id: string;
  /** Storage key, absolute https URL, or web path under /public */
  @Column('text', { name: 'image_url' }) imageUrl: string;
  @Column('text', { name: 'alt_text' }) altText: string;
  @Column('text', { nullable: true }) caption: string | null;
  /** Photographer / source, shown small on the slide */
  @Column('text', { nullable: true }) credit: string | null;
  @Column('text', { name: 'link_url', nullable: true }) linkUrl: string | null;
  @Column('integer', { name: 'sort_order' }) sortOrder: number;
  @Column('boolean', { name: 'is_active' }) isActive: boolean;
}
