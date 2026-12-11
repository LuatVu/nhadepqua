import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DesignHouseTypeEntity,
  DesignStyleEntity,
  FurnitureCategoryEntity,
  PropertyTypeEntity,
  ProvinceEntity,
  VipLevelEntity,
  WardEntity,
} from './catalog.entities.js';

export interface CatalogSnapshot {
  provinces: ProvinceEntity[];
  wards: WardEntity[];
  /** Active property types, in display order (forms, filters) */
  propertyTypes: PropertyTypeEntity[];
  vipLevels: VipLevelEntity[];
  provinceByCode: Map<string, ProvinceEntity>;
  wardByCode: Map<string, WardEntity>;
  wardsByProvince: Map<string, WardEntity[]>;
  /** Every property type, active or not: a turned-off type keeps its labels and listing URLs */
  propertyTypeByCode: Map<string, PropertyTypeEntity>;
  /** Active design house types and styles, in display order */
  designHouseTypes: DesignHouseTypeEntity[];
  designStyles: DesignStyleEntity[];
  furnitureCategories: FurnitureCategoryEntity[];
  /** Every design house type and style, active or not (old designs keep their label) */
  designHouseTypeByCode: Map<string, DesignHouseTypeEntity>;
  designStyleByCode: Map<string, DesignStyleEntity>;
  furnitureCategoryByCode: Map<string, FurnitureCategoryEntity>;
  /** Changes every reload, so dependants (URL lookup table) know when to rebuild. */
  version: number;
}

const RELOAD_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Catalog data (provinces, wards, property types, VIP levels) changes rarely, so it is
 * kept in memory and reloaded every 10 minutes. Single source for every client (CLAUDE.md).
 */
@Injectable()
export class CatalogService implements OnModuleInit {
  private readonly logger = new Logger(CatalogService.name);
  private snapshot: CatalogSnapshot | null = null;
  private loadedAt = 0;
  private loading: Promise<CatalogSnapshot> | null = null;
  private version = 0;

  constructor(
    @InjectRepository(ProvinceEntity) private readonly provinces: Repository<ProvinceEntity>,
    @InjectRepository(WardEntity) private readonly wards: Repository<WardEntity>,
    @InjectRepository(PropertyTypeEntity)
    private readonly propertyTypes: Repository<PropertyTypeEntity>,
    @InjectRepository(VipLevelEntity) private readonly vipLevels: Repository<VipLevelEntity>,
    @InjectRepository(DesignHouseTypeEntity) private readonly houseTypes: Repository<DesignHouseTypeEntity>,
    @InjectRepository(DesignStyleEntity) private readonly styles: Repository<DesignStyleEntity>,
    @InjectRepository(FurnitureCategoryEntity) private readonly furniture: Repository<FurnitureCategoryEntity>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.get();
  }

  /** Reload on the next read (an administrator changed a catalog, UC-ADMIN-08). */
  invalidate(): void {
    this.loadedAt = 0;
  }

  async get(): Promise<CatalogSnapshot> {
    if (this.snapshot && Date.now() - this.loadedAt < RELOAD_INTERVAL_MS) {
      return this.snapshot;
    }
    this.loading ??= this.load().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async load(): Promise<CatalogSnapshot> {
    const [provinces, wards, propertyTypes, vipLevels, houseTypes, styles, furniture] = await Promise.all([
      this.provinces.find({ order: { sortOrder: 'ASC', name: 'ASC' } }),
      this.wards.find({ order: { name: 'ASC' } }),
      this.propertyTypes.find({ order: { sortOrder: 'ASC' } }),
      this.vipLevels.find({ order: { rank: 'DESC' } }),
      this.houseTypes.find({ order: { sortOrder: 'ASC' } }),
      this.styles.find({ order: { sortOrder: 'ASC' } }),
      this.furniture.find({ order: { sortOrder: 'ASC' } }),
    ]);
    const wardsByProvince = new Map<string, WardEntity[]>();
    for (const ward of wards) {
      const list = wardsByProvince.get(ward.provinceCode) ?? [];
      list.push(ward);
      wardsByProvince.set(ward.provinceCode, list);
    }
    this.version += 1;
    this.snapshot = {
      provinces,
      wards,
      propertyTypes: propertyTypes.filter((t) => t.isActive),
      vipLevels,
      provinceByCode: new Map(provinces.map((p) => [p.code, p])),
      wardByCode: new Map(wards.map((w) => [w.code, w])),
      wardsByProvince,
      propertyTypeByCode: new Map(propertyTypes.map((t) => [t.code, t])),
      designHouseTypes: houseTypes.filter((t) => t.isActive),
      designStyles: styles.filter((s) => s.isActive),
      furnitureCategories: furniture.filter((c) => c.isActive),
      designHouseTypeByCode: new Map(houseTypes.map((t) => [t.code, t])),
      designStyleByCode: new Map(styles.map((s) => [s.code, s])),
      furnitureCategoryByCode: new Map(furniture.map((c) => [c.code, c])),
      version: this.version,
    };
    this.loadedAt = Date.now();
    this.logger.log(`Catalog loaded: ${provinces.length} provinces, ${wards.length} wards`);
    return this.snapshot;
  }
}
