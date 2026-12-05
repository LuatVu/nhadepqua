import type {
  PropertyTypeEntity,
  ProvinceEntity,
  WardEntity,
} from '../catalog/catalog.entities.js';
import type { CatalogSnapshot } from '../catalog/catalog.service.js';

/** Small in-memory catalog for unit tests. */
export function makeCatalog(
  wards: Pick<WardEntity, 'code' | 'provinceCode' | 'name' | 'fullName' | 'slug'>[] = [
    { code: '00004', provinceCode: '01', name: 'Ba Đình', fullName: 'Phường Ba Đình', slug: 'phuong-ba-dinh' },
    { code: '00008', provinceCode: '01', name: 'Ngọc Hà', fullName: 'Phường Ngọc Hà', slug: 'phuong-ngoc-ha' },
    { code: '21484', provinceCode: '79', name: 'Bà Tô', fullName: 'Xã Bà Tô', slug: 'xa-ba-to-21484' },
    { code: '21523', provinceCode: '79', name: 'Ba Tơ', fullName: 'Xã Ba Tơ', slug: 'xa-ba-to-21523' },
  ],
): CatalogSnapshot {
  const provinces: ProvinceEntity[] = [
    { code: '01', name: 'Hà Nội', fullName: 'Thành phố Hà Nội', slug: 'ha-noi', sortOrder: 1, imageKey: null },
    { code: '79', name: 'Hồ Chí Minh', fullName: 'Thành phố Hồ Chí Minh', slug: 'ho-chi-minh', sortOrder: 2, imageKey: null },
  ];
  const propertyTypes: PropertyTypeEntity[] = [
    { code: 'CHCC', slug: 'can-ho-chung-cu', label: 'Căn hộ chung cư', sortOrder: 1, isActive: true },
    { code: 'NHA_RIENG', slug: 'nha-rieng', label: 'Nhà riêng', sortOrder: 2, isActive: true },
  ];
  const wardsByProvince = new Map<string, WardEntity[]>();
  for (const ward of wards) {
    wardsByProvince.set(ward.provinceCode, [...(wardsByProvince.get(ward.provinceCode) ?? []), ward]);
  }
  return {
    provinces,
    wards,
    propertyTypes,
    vipLevels: [],
    provinceByCode: new Map(provinces.map((p) => [p.code, p])),
    wardByCode: new Map(wards.map((w) => [w.code, w])),
    wardsByProvince,
    propertyTypeByCode: new Map(propertyTypes.map((t) => [t.code, t])),
    version: 1,
  };
}
