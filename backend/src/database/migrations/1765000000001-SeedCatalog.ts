import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Initial catalog data: VIP levels, property types, design catalogs, fee schedule and
 * packages kept from the old system (D1). Admins change prices and catalogs later
 * through the admin UI, not through migrations.
 */
export class SeedCatalog1765000000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
-- -----------------------------------------------------------------------------
-- 12. Dữ liệu danh mục mặc định (giá trị cụ thể cần chủ dự án duyệt)
-- -----------------------------------------------------------------------------
INSERT INTO vip_levels (code, rank, label, icon) VALUES
  ('DIAMOND', 4, 'Kim cương', 'VipDiamond.svg'),
  ('GOLD',    3, 'Vàng',      'VipGold.svg'),
  ('SILVER',  2, 'Bạc',       'VipSilver.svg'),
  ('NORMAL',  1, 'Tin thường','VipNormal.svg');

INSERT INTO property_types (code, slug, label, sort_order) VALUES
  ('NHA_RIENG',     'nha-rieng',        'Nhà riêng',          1),
  ('CHCC',          'can-ho-chung-cu',  'Căn hộ chung cư',    2),
  ('NHA_PHO',       'nha-pho',          'Nhà phố',            3),
  ('BIET_THU',      'biet-thu',         'Biệt thự',           4),
  ('DAT_NEN',       'dat-nen',          'Đất nền',            5),
  ('KHO_NHA_XUONG', 'kho-xuong',        'Kho, nhà xưởng',     6),
  ('CONDOTEL',      'condotel',         'Condotel',           7),
  ('BDS_KHAC',      'bds-khac',         'Bất động sản khác',  8);
-- provinces, wards: nạp từ dữ liệu hành chính 2 cấp (34 tỉnh, ~3.321 phường/xã), có thể lấy từ V3 của real-estate-storage.

-- Danh mục mẫu nhà, nội thất (giá trị khởi đầu; quản trị viên thêm/bớt sau, D3)
INSERT INTO design_house_types (code, label, slug, sort_order) VALUES
  ('NHA_ONG',   'Nhà ống',          'nha-ong',          1),
  ('NHA_PHO',   'Nhà phố',          'nha-pho',          2),
  ('BIET_THU',  'Biệt thự',         'biet-thu',         3),
  ('NHA_VUON',  'Nhà vườn',         'nha-vuon',         4),
  ('NHA_CAP_4', 'Nhà cấp 4',        'nha-cap-4',        5),
  ('CAN_HO',    'Căn hộ',           'can-ho',           6),
  ('KHAC',      'Khác',             'khac',             99);

INSERT INTO design_styles (code, label, slug, sort_order) VALUES
  ('HIEN_DAI',   'Hiện đại',         'hien-dai',         1),
  ('TOI_GIAN',   'Tối giản',         'toi-gian',         2),
  ('TAN_CO_DIEN','Tân cổ điển',      'tan-co-dien',      3),
  ('INDOCHINE',  'Indochine',        'indochine',        4),
  ('JAPANDI',    'Japandi',          'japandi',          5),
  ('BAC_AU',     'Bắc Âu',           'bac-au',           6),
  ('NHIET_DOI',  'Nhiệt đới',        'nhiet-doi',        7);

INSERT INTO furniture_categories (code, label, sort_order) VALUES
  ('SOFA','Sofa',1), ('BAN','Bàn',2), ('GHE','Ghế',3), ('GIUONG','Giường',4), ('TU','Tủ',5),
  ('KE','Kệ',6), ('DEN','Đèn',7), ('REM','Rèm',8), ('THAM','Thảm',9), ('BEP','Bếp',10),
  ('THIET_BI_VE_SINH','Thiết bị vệ sinh',11), ('TRANG_TRI','Đồ trang trí',12), ('CAY_XANH','Cây xanh',13), ('KHAC','Khác',99);

-- Biểu phí giữ nguyên hệ thống cũ (D1). Trong hệ thống cũ, đăng tin, gia hạn và nâng cấp VIP
-- đều tính theo renew_fee của cấp VIP; đẩy tin tính theo reup_fee; landing page 100.000đ.
-- Seed dùng gen_random_uuid() (v4); dữ liệu do ứng dụng tạo dùng UUIDv7.
INSERT INTO fee_schedules (id, action, vip_level, amount, duration_days) VALUES
  (gen_random_uuid(), 'POST_PUBLISH', 'DIAMOND', 200000, 30),
  (gen_random_uuid(), 'POST_PUBLISH', 'GOLD',    100000, 30),
  (gen_random_uuid(), 'POST_PUBLISH', 'SILVER',   50000, 30),
  (gen_random_uuid(), 'POST_PUBLISH', 'NORMAL',   20000, 30),
  (gen_random_uuid(), 'POST_RENEW',   'DIAMOND', 200000, 30),
  (gen_random_uuid(), 'POST_RENEW',   'GOLD',    100000, 30),
  (gen_random_uuid(), 'POST_RENEW',   'SILVER',   50000, 30),
  (gen_random_uuid(), 'POST_RENEW',   'NORMAL',   20000, 30),
  (gen_random_uuid(), 'POST_UPGRADE', 'DIAMOND', 200000, NULL),
  (gen_random_uuid(), 'POST_UPGRADE', 'GOLD',    100000, NULL),
  (gen_random_uuid(), 'POST_UPGRADE', 'SILVER',   50000, NULL),
  (gen_random_uuid(), 'POST_BUMP',    'DIAMOND',  50000, NULL),
  (gen_random_uuid(), 'POST_BUMP',    'GOLD',     30000, NULL),
  (gen_random_uuid(), 'POST_BUMP',    'SILVER',   20000, NULL),
  (gen_random_uuid(), 'POST_BUMP',    'NORMAL',    5000, NULL),
  (gen_random_uuid(), 'LANDING_PUBLISH', NULL,   100000, 90);

-- Phí gia hạn landing page = 100% phí xuất bản (giữ nguyên giá); quản trị viên chỉnh trọng số.
INSERT INTO fee_schedules (id, action, vip_level, base_action, price_percent, duration_days) VALUES
  (gen_random_uuid(), 'LANDING_RENEW', NULL, 'LANDING_PUBLISH', 100.00, 90);

-- Gói giữ nguyên hệ thống cũ (D1)
INSERT INTO packages (id, code, name, description, monthly_price, is_free, sort_order, icon) VALUES
  (gen_random_uuid(), 'FREE_MONTHLY', 'Tin thường miễn phí', 'Khuyến mãi hàng tháng', 0,       true,  0, 'VipNormal.svg'),
  (gen_random_uuid(), 'DIAMOND',      'Vip Kim Cương',       NULL,                    2000000, false, 1, 'VipDiamond.svg'),
  (gen_random_uuid(), 'GOLD',         'Vip Vàng',            NULL,                    1000000, false, 2, 'VipGold.svg'),
  (gen_random_uuid(), 'SILVER',       'Vip Bạc',             NULL,                    800000,  false, 3, 'VipSilver.svg');

-- Số lượt MỖI THÁNG (D5)
INSERT INTO package_quotas (package_id, vip_level, quantity)
SELECT p.id, q.vip_level, q.quantity
FROM packages p
JOIN (VALUES
  ('FREE_MONTHLY','NORMAL',5),
  ('DIAMOND','DIAMOND',3), ('DIAMOND','GOLD',1), ('DIAMOND','SILVER',1), ('DIAMOND','NORMAL',30),
  ('GOLD','DIAMOND',1),    ('GOLD','GOLD',3),    ('GOLD','SILVER',1),    ('GOLD','NORMAL',30),
  ('SILVER','SILVER',5),   ('SILVER','NORMAL',30)
) AS q(package_code, vip_level, quantity) ON q.package_code = p.code;

-- Trọng số theo kỳ hạn: 1/3/6 tháng như trang cũ, giữ đúng mức giảm cũ (2,5% cho mỗi tháng thêm):
-- 1 tháng 100%, 3 tháng 95%, 6 tháng 87,5%. Gói tự gia hạn 1 tháng/kỳ: 100% (D6, quản trị viên chỉnh sau).
INSERT INTO package_prices (id, package_id, months, price_percent, is_subscription)
SELECT gen_random_uuid(), p.id, v.months, v.price_percent, v.is_subscription
FROM packages p
CROSS JOIN (VALUES
  (1, 100.00, false), (3, 95.00, false), (6, 87.50, false),
  (1, 100.00, true)
) AS v(months, price_percent, is_subscription)
WHERE p.is_free = false;
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DELETE FROM package_prices;
DELETE FROM package_quotas;
DELETE FROM packages;
DELETE FROM fee_schedules;
DELETE FROM furniture_categories;
DELETE FROM design_styles;
DELETE FROM design_house_types;
DELETE FROM property_types;
DELETE FROM vip_levels;
`);
  }
}
