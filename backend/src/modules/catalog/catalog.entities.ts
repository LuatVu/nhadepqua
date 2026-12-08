import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('provinces')
export class ProvinceEntity {
  @PrimaryColumn('text') code: string;
  @Column('text') name: string;
  @Column('text', { name: 'full_name' }) fullName: string;
  @Column('text') slug: string;
  @Column('integer', { name: 'sort_order' }) sortOrder: number;
  @Column('text', { name: 'image_key', nullable: true }) imageKey: string | null;
}

@Entity('wards')
export class WardEntity {
  @PrimaryColumn('text') code: string;
  @Column('text', { name: 'province_code' }) provinceCode: string;
  @Column('text') name: string;
  @Column('text', { name: 'full_name' }) fullName: string;
  @Column('text') slug: string;
}

@Entity('property_types')
export class PropertyTypeEntity {
  @PrimaryColumn('text') code: string;
  @Column('text') slug: string;
  @Column('text') label: string;
  @Column('integer', { name: 'sort_order' }) sortOrder: number;
  @Column('boolean', { name: 'is_active' }) isActive: boolean;
}

@Entity('vip_levels')
export class VipLevelEntity {
  @PrimaryColumn('text') code: string;
  @Column('smallint') rank: number;
  @Column('text') label: string;
  @Column('text', { nullable: true }) icon: string | null;
}

/** Design catalogs (UC-DESIGN-01): house types and styles, each with its listing slug. */
@Entity('design_house_types')
export class DesignHouseTypeEntity {
  @PrimaryColumn('text') code: string;
  @Column('text') label: string;
  @Column('text') slug: string;
  @Column('integer', { name: 'sort_order' }) sortOrder: number;
  @Column('boolean', { name: 'is_active' }) isActive: boolean;
}

@Entity('design_styles')
export class DesignStyleEntity {
  @PrimaryColumn('text') code: string;
  @Column('text') label: string;
  @Column('text') slug: string;
  @Column('integer', { name: 'sort_order' }) sortOrder: number;
  @Column('boolean', { name: 'is_active' }) isActive: boolean;
}

@Entity('furniture_categories')
export class FurnitureCategoryEntity {
  @PrimaryColumn('text') code: string;
  @Column('text') label: string;
  @Column('integer', { name: 'sort_order' }) sortOrder: number;
  @Column('boolean', { name: 'is_active' }) isActive: boolean;
}
