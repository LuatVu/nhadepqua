-- =============================================================================
-- nhadepqua-platform: thiết kế CSDL PostgreSQL (bản nháp v0.1)
-- Tài liệu giải thích: docs/database/README.md
-- Đây là bản thiết kế để duyệt, CHƯA phải migration chính thức. Khi chốt ORM
-- (decisions T7), tách thành các migration trong backend/src/database/migrations.
-- Quy ước: docs/conventions/database.md (tiền bigint VND, enum = text + CHECK,
-- timestamptz, id uuid sinh ở ứng dụng (UUIDv7), xoá mềm bằng deleted_at).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Extension và hàm dùng chung
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- unaccent() không IMMUTABLE nên không dùng được trong cột sinh tự động / index.
-- Bọc lại với từ điển chỉ định cố định để dùng an toàn.
CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

-- Chuẩn hoá chuỗi để tìm kiếm: bỏ dấu, chữ thường, đ -> d
CREATE OR REPLACE FUNCTION f_search_text(text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$ SELECT lower(replace(replace(f_unaccent(coalesce($1, '')), 'đ', 'd'), 'Đ', 'D')) $$;

-- Tự cập nhật updated_at
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- Chặn sửa/xoá bảng sổ cái (chỉ được INSERT)
CREATE OR REPLACE FUNCTION forbid_update_delete() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only', TG_TABLE_NAME;
END $$;

-- -----------------------------------------------------------------------------
-- 1. Danh mục (catalog)
-- -----------------------------------------------------------------------------
CREATE TABLE provinces (
  code          text PRIMARY KEY,
  name          text NOT NULL,                 -- "Hà Nội"
  full_name     text NOT NULL,                 -- "Thành phố Hà Nội"
  slug          text NOT NULL,                 -- "ha-noi"
  sort_order    integer NOT NULL DEFAULT 0,
  image_key     text,
  CONSTRAINT uq_provinces_slug UNIQUE (slug)
);

CREATE TABLE wards (
  code           text PRIMARY KEY,
  province_code  text NOT NULL REFERENCES provinces(code),
  name           text NOT NULL,                -- "Ba Đình"
  full_name      text NOT NULL,                -- "Phường Ba Đình"
  slug           text NOT NULL,                -- "phuong-ba-dinh"
  CONSTRAINT uq_wards_province_slug UNIQUE (province_code, slug)
);
CREATE INDEX idx_wards_province_code ON wards (province_code);

CREATE TABLE property_types (
  code        text PRIMARY KEY,                -- "CHCC"
  slug        text NOT NULL,                   -- "can-ho-chung-cu"
  label       text NOT NULL,                   -- "Căn hộ chung cư"
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  CONSTRAINT uq_property_types_slug UNIQUE (slug)
);

-- Nhãn và icon của cấp VIP. Thứ hạng (rank) phải khớp với cột posts.vip_rank.
CREATE TABLE vip_levels (
  code   text PRIMARY KEY,
  rank   smallint NOT NULL,
  label  text NOT NULL,
  icon   text,
  CONSTRAINT ck_vip_levels_code CHECK (code IN ('DIAMOND','GOLD','SILVER','NORMAL')),
  CONSTRAINT uq_vip_levels_rank UNIQUE (rank)
);

-- Danh mục cho mẫu thiết kế và nội thất: quản trị viên thêm/bớt trên giao diện (D3, UC-ADMIN-08).
-- Không xoá dòng đang được dùng; tắt bằng is_active = false.
CREATE TABLE design_house_types (
  code        text PRIMARY KEY,
  label       text NOT NULL,
  slug        text NOT NULL,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  CONSTRAINT uq_design_house_types_slug UNIQUE (slug)
);

CREATE TABLE design_styles (
  code        text PRIMARY KEY,
  label       text NOT NULL,
  slug        text NOT NULL,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  CONSTRAINT uq_design_styles_slug UNIQUE (slug)
);

CREATE TABLE furniture_categories (
  code        text PRIMARY KEY,
  label       text NOT NULL,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true
);

-- Biểu phí có hiệu lực theo thời gian (giữ lịch sử giá để đối soát).
-- Quản trị viên đổi giá bằng cách đóng dòng cũ (active_to) và thêm dòng mới (D1, UC-ADMIN-02).
-- Mỗi dòng có MỘT trong hai cách tính giá:
--   * số tiền cố định: amount
--   * theo trọng số: base_action + price_percent, phí = phí đang hiệu lực của base_action (cùng vip_level) × price_percent / 100
--     ví dụ LANDING_RENEW = 100% × LANDING_PUBLISH (giữ nguyên giá), 90% (giảm 10%).
--     Kết quả làm tròn tới 1.000đ gần nhất (D8), tính ở ứng dụng.
-- base_action phải là dòng tính bằng số tiền cố định (không cho chuỗi trọng số lồng nhau; kiểm tra ở ứng dụng).
CREATE TABLE fee_schedules (
  id            uuid PRIMARY KEY,
  action        text NOT NULL,
  vip_level     text REFERENCES vip_levels(code),
  amount        bigint,                        -- VND, khi tính cố định
  base_action   text,                          -- khi tính theo trọng số
  price_percent numeric(5,2),                  -- khi tính theo trọng số: 100.00 = giữ nguyên giá
  duration_days integer,                       -- số ngày hiển thị (đăng/gia hạn/landing page)
  active_from   timestamptz NOT NULL DEFAULT now(),
  active_to     timestamptz,
  created_by    uuid,                          -- quản trị viên tạo mức phí (FK thêm sau khi có bảng users)
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_fee_schedules_action CHECK (action IN ('POST_PUBLISH','POST_RENEW','POST_BUMP','POST_UPGRADE','LANDING_PUBLISH','LANDING_RENEW')),
  CONSTRAINT ck_fee_schedules_base_action CHECK (base_action IS NULL OR (base_action IN ('POST_PUBLISH','POST_RENEW','POST_BUMP','POST_UPGRADE','LANDING_PUBLISH','LANDING_RENEW') AND base_action <> action)),
  CONSTRAINT ck_fee_schedules_pricing CHECK (
    (amount IS NOT NULL AND amount >= 0 AND base_action IS NULL AND price_percent IS NULL) OR
    (amount IS NULL AND base_action IS NOT NULL AND price_percent > 0 AND price_percent <= 100)),
  CONSTRAINT ck_fee_schedules_period CHECK (active_to IS NULL OR active_to > active_from)
);
CREATE INDEX idx_fee_schedules_lookup ON fee_schedules (action, vip_level, active_from DESC);
-- Mỗi (hành động, cấp VIP) chỉ có một mức phí đang mở (active_to IS NULL)
CREATE UNIQUE INDEX uq_fee_schedules_current ON fee_schedules (action, coalesce(vip_level, '')) WHERE active_to IS NULL;

-- -----------------------------------------------------------------------------
-- 2. Người dùng, xác thực, hồ sơ
-- -----------------------------------------------------------------------------
CREATE TABLE users (
  id              uuid PRIMARY KEY,
  display_name    text NOT NULL,
  email           text,
  email_verified  boolean NOT NULL DEFAULT false,
  phone           text,                        -- SĐT liên hệ (chưa xác thực ở MVP, Q4)
  avatar_key      text,
  status          text NOT NULL DEFAULT 'ACTIVE',
  last_login_at   timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz,
  CONSTRAINT ck_users_status CHECK (status IN ('ACTIVE','LOCKED','DELETED'))
);
-- Email không unique: phương án C (Q16) cho phép hai tài khoản trùng email cho tới khi người dùng xác nhận liên kết.
CREATE INDEX idx_users_email ON users (lower(email)) WHERE email IS NOT NULL;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE auth_identities (
  id                      uuid PRIMARY KEY,
  user_id                 uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider                text NOT NULL,
  provider_user_id        text NOT NULL,       -- Google sub / Facebook id / Apple sub
  email                   text,
  email_is_private_relay  boolean NOT NULL DEFAULT false,   -- email relay của Apple
  provider_refresh_token  text,                -- Apple: lưu đã mã hoá, dùng để thu hồi khi xoá tài khoản
  created_at              timestamptz NOT NULL DEFAULT now(),
  last_used_at            timestamptz,
  CONSTRAINT ck_auth_identities_provider CHECK (provider IN ('GOOGLE','FACEBOOK','APPLE')),
  CONSTRAINT uq_auth_identities_provider_user UNIQUE (provider, provider_user_id)
);
CREATE INDEX idx_auth_identities_user_id ON auth_identities (user_id);

-- Refresh token xoay vòng; family_id dùng để thu hồi cả chuỗi khi phát hiện dùng lại token cũ.
CREATE TABLE refresh_tokens (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id    uuid NOT NULL,
  token_hash   text NOT NULL,
  platform     text NOT NULL,
  device_name  text,
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  replaced_by  uuid REFERENCES refresh_tokens(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  CONSTRAINT ck_refresh_tokens_platform CHECK (platform IN ('WEB','IOS','ANDROID')),
  CONSTRAINT uq_refresh_tokens_token_hash UNIQUE (token_hash)
);
CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX idx_refresh_tokens_family_id ON refresh_tokens (family_id);

CREATE TABLE user_roles (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        text NOT NULL,
  granted_by  uuid REFERENCES users(id),
  granted_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role),
  CONSTRAINT ck_user_roles_role CHECK (role IN ('ADMIN','MODERATOR','DESIGNER'))
);

-- Hồ sơ công khai của môi giới / doanh nghiệp / nhà thiết kế (UC-PROFILE-03, Q8, UC-DESIGN-07)
-- URL: /{slug}-{mg|dn|tk}{public_id} (T19); slug không cần duy nhất.
CREATE TABLE professional_profiles (
  user_id              uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  public_id            bigint GENERATED ALWAYS AS IDENTITY,
  kind                 text NOT NULL,
  slug                 text NOT NULL,
  display_name         text NOT NULL,
  bio                  text,
  avatar_key           text,
  cover_key            text,
  contact_phone        text,
  website              text,
  service_province_codes text[] NOT NULL DEFAULT '{}',
  verification_status  text NOT NULL DEFAULT 'UNVERIFIED',
  verified_at          timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_professional_profiles_public_id UNIQUE (public_id),
  CONSTRAINT ck_professional_profiles_kind CHECK (kind IN ('AGENT','BUSINESS','DESIGNER')),
  CONSTRAINT ck_professional_profiles_verification CHECK (verification_status IN ('UNVERIFIED','PENDING','VERIFIED','REJECTED'))
);
CREATE INDEX idx_professional_profiles_kind ON professional_profiles (kind, verification_status);
CREATE TRIGGER trg_professional_profiles_updated_at BEFORE UPDATE ON professional_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. File upload (theo dõi file upload bằng presigned URL để dọn file mồ côi)
-- -----------------------------------------------------------------------------
CREATE TABLE uploads (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id),
  bucket       text NOT NULL,
  storage_key  text NOT NULL,
  purpose      text NOT NULL,
  mime_type    text NOT NULL,
  size_bytes   bigint,
  width        integer,
  height       integer,
  status       text NOT NULL DEFAULT 'PENDING',
  created_at   timestamptz NOT NULL DEFAULT now(),
  attached_at  timestamptz,
  CONSTRAINT ck_uploads_bucket CHECK (bucket IN ('PUBLIC','PRIVATE')),
  CONSTRAINT ck_uploads_purpose CHECK (purpose IN ('POST_IMAGE','AVATAR','PROFILE_COVER','LANDING_IMAGE','DESIGN_RENDER','DESIGN_DRAWING','DESIGN_MODEL','PRODUCT_IMAGE')),
  CONSTRAINT ck_uploads_status CHECK (status IN ('PENDING','ATTACHED','ORPHANED','DELETED')),
  CONSTRAINT uq_uploads_storage_key UNIQUE (storage_key)
);
CREATE INDEX idx_uploads_cleanup ON uploads (status, created_at) WHERE status = 'PENDING';

-- -----------------------------------------------------------------------------
-- 4. Tin đăng
-- -----------------------------------------------------------------------------
CREATE TABLE posts (
  id                uuid PRIMARY KEY,
  public_id         bigint GENERATED ALWAYS AS IDENTITY,   -- URL /{slug}-pr{public_id} (T19)
  user_id           uuid NOT NULL REFERENCES users(id),
  transaction_type  text NOT NULL,
  property_type     text NOT NULL REFERENCES property_types(code),
  title             text NOT NULL,
  slug              text NOT NULL,
  description       text NOT NULL DEFAULT '',
  price             bigint,                    -- VND; với RENT là giá mỗi tháng; NULL = thoả thuận
  area_m2           numeric(12,2) NOT NULL,
  price_per_m2      bigint GENERATED ALWAYS AS (
                      CASE WHEN price IS NOT NULL AND area_m2 > 0 THEN round(price / area_m2)::bigint END
                    ) STORED,
  bedrooms          smallint,
  bathrooms         smallint,
  floors            smallint,
  frontage_m        numeric(6,2),
  road_width_m      numeric(6,2),
  direction         text,
  furniture         text,
  legal_status      text,
  province_code     text NOT NULL REFERENCES provinces(code),
  ward_code         text NOT NULL REFERENCES wards(code),
  address           text,
  latitude          numeric(9,6),
  longitude         numeric(9,6),
  contact_name      text NOT NULL,
  contact_phone     text NOT NULL,
  vip_level         text NOT NULL DEFAULT 'NORMAL' REFERENCES vip_levels(code),
  vip_rank          smallint GENERATED ALWAYS AS (
                      CASE vip_level WHEN 'DIAMOND' THEN 4 WHEN 'GOLD' THEN 3 WHEN 'SILVER' THEN 2 ELSE 1 END
                    ) STORED,
  status            text NOT NULL DEFAULT 'DRAFT',
  published_at      timestamptz,
  expires_at        timestamptz,
  bumped_at         timestamptz,               -- thời điểm đẩy tin gần nhất (sắp xếp)
  cover_image_key   text,
  search_vector     tsvector GENERATED ALWAYS AS (
                      setweight(to_tsvector('simple', f_search_text(title)), 'A') ||
                      setweight(to_tsvector('simple', f_search_text(address)), 'B') ||
                      setweight(to_tsvector('simple', f_search_text(description)), 'C')
                    ) STORED,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz,
  CONSTRAINT uq_posts_public_id UNIQUE (public_id),
  CONSTRAINT ck_posts_transaction_type CHECK (transaction_type IN ('SELL','RENT')),
  CONSTRAINT ck_posts_status CHECK (status IN ('DRAFT','PUBLISHED','HIDDEN','EXPIRED')),
  CONSTRAINT ck_posts_direction CHECK (direction IS NULL OR direction IN ('DONG','TAY','NAM','BAC','DONG_BAC','TAY_BAC','DONG_NAM','TAY_NAM')),
  CONSTRAINT ck_posts_furniture CHECK (furniture IS NULL OR furniture IN ('DAY_DU','CO_BAN','KHONG_NOI_THAT')),
  CONSTRAINT ck_posts_legal_status CHECK (legal_status IS NULL OR legal_status IN ('SO_DO_SO_HONG','HOP_DONG_MUA_BAN','DANG_CHO_SO','KHAC')),
  CONSTRAINT ck_posts_price CHECK (price IS NULL OR price >= 0),
  CONSTRAINT ck_posts_area CHECK (area_m2 > 0),
  CONSTRAINT ck_posts_published CHECK (status <> 'PUBLISHED' OR (published_at IS NOT NULL AND expires_at IS NOT NULL))
);
CREATE INDEX idx_posts_user_id ON posts (user_id, created_at DESC) WHERE deleted_at IS NULL;
-- Trang danh sách / tìm kiếm: chỉ tin đang hiển thị, sắp theo VIP rồi thời điểm đẩy
CREATE INDEX idx_posts_listing ON posts (transaction_type, province_code, property_type, vip_rank DESC, bumped_at DESC)
  WHERE status = 'PUBLISHED' AND deleted_at IS NULL;
CREATE INDEX idx_posts_listing_ward ON posts (transaction_type, ward_code, property_type, vip_rank DESC, bumped_at DESC)
  WHERE status = 'PUBLISHED' AND deleted_at IS NULL;
CREATE INDEX idx_posts_price ON posts (transaction_type, province_code, price) WHERE status = 'PUBLISHED' AND deleted_at IS NULL;
CREATE INDEX idx_posts_search ON posts USING gin (search_vector);
CREATE INDEX idx_posts_title_trgm ON posts USING gin (f_search_text(title) gin_trgm_ops);
-- Job hết hạn tin
CREATE INDEX idx_posts_expiry ON posts (expires_at) WHERE status = 'PUBLISHED' AND deleted_at IS NULL;
CREATE TRIGGER trg_posts_updated_at BEFORE UPDATE ON posts FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE post_images (
  id           uuid PRIMARY KEY,
  post_id      uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  storage_key  text NOT NULL,
  width        integer,
  height       integer,
  position     smallint NOT NULL DEFAULT 0,
  is_cover     boolean NOT NULL DEFAULT false,
  alt_text     text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_post_images_post_id ON post_images (post_id, position);
CREATE UNIQUE INDEX uq_post_images_one_cover ON post_images (post_id) WHERE is_cover;

CREATE TABLE post_favorites (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id     uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX idx_post_favorites_post_id ON post_favorites (post_id);

-- Thống kê theo ngày (UC-POST-09, P2). Đếm ở Redis, worker gộp vào đây.
CREATE TABLE post_daily_stats (
  post_id        uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  day            date NOT NULL,
  views          integer NOT NULL DEFAULT 0,
  phone_reveals  integer NOT NULL DEFAULT 0,
  saves          integer NOT NULL DEFAULT 0,
  PRIMARY KEY (post_id, day)
);

-- Lưu bộ lọc + cảnh báo tin mới (UC-SEARCH-06, P2)
CREATE TABLE saved_searches (
  id                uuid PRIMARY KEY,
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name              text NOT NULL,
  filters           jsonb NOT NULL,
  notify            boolean NOT NULL DEFAULT true,
  last_notified_at  timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_saved_searches_user_id ON saved_searches (user_id);

-- -----------------------------------------------------------------------------
-- 5. Dự án / landing page (UC-PROJECT-*, trang riêng của môi giới/doanh nghiệp Q8)
-- -----------------------------------------------------------------------------
CREATE TABLE landing_pages (
  id             uuid PRIMARY KEY,
  public_id      bigint GENERATED ALWAYS AS IDENTITY,
  owner_user_id  uuid NOT NULL REFERENCES users(id),
  kind           text NOT NULL DEFAULT 'PROJECT',
  title          text NOT NULL,
  slug           text NOT NULL,
  province_code  text REFERENCES provinces(code),
  ward_code      text REFERENCES wards(code),
  address        text,
  contact_phone  text,
  sections       jsonb NOT NULL DEFAULT '[]'::jsonb,   -- schema kiểm tra ở ứng dụng
  cover_image_key text,
  status         text NOT NULL DEFAULT 'DRAFT',
  published_at   timestamptz,
  expires_at     timestamptz,
  search_vector  tsvector GENERATED ALWAYS AS (
                   setweight(to_tsvector('simple', f_search_text(title)), 'A') ||
                   setweight(to_tsvector('simple', f_search_text(address)), 'B')
                 ) STORED,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  deleted_at     timestamptz,
  CONSTRAINT uq_landing_pages_public_id UNIQUE (public_id),   -- URL /{slug}-da{public_id}; slug không cần duy nhất
  CONSTRAINT ck_landing_pages_kind CHECK (kind IN ('PROJECT','AGENT_PAGE','BUSINESS_PAGE')),
  CONSTRAINT ck_landing_pages_status CHECK (status IN ('DRAFT','PUBLISHED','EXPIRED')),
  CONSTRAINT ck_landing_pages_sections CHECK (jsonb_typeof(sections) = 'array'),
  CONSTRAINT ck_landing_pages_published CHECK (status <> 'PUBLISHED' OR (published_at IS NOT NULL AND expires_at IS NOT NULL))
);
CREATE INDEX idx_landing_pages_owner ON landing_pages (owner_user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_landing_pages_public ON landing_pages (province_code, published_at DESC) WHERE status = 'PUBLISHED' AND deleted_at IS NULL;
CREATE INDEX idx_landing_pages_search ON landing_pages USING gin (search_vector);
CREATE INDEX idx_landing_pages_expiry ON landing_pages (expires_at) WHERE status = 'PUBLISHED' AND deleted_at IS NULL;
CREATE TRIGGER trg_landing_pages_updated_at BEFORE UPDATE ON landing_pages FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Gói dịch vụ
-- -----------------------------------------------------------------------------
CREATE TABLE packages (
  id           uuid PRIMARY KEY,
  code         text NOT NULL,                  -- "FREE_MONTHLY", "DIAMOND"...
  name         text NOT NULL,
  description  text,
  monthly_price bigint NOT NULL DEFAULT 0,     -- VND, giá gốc 1 tháng; giá theo kỳ hạn = monthly_price × số tháng × trọng số
  is_free      boolean NOT NULL DEFAULT false, -- gói miễn phí hằng tháng
  is_active    boolean NOT NULL DEFAULT true,
  sort_order   integer NOT NULL DEFAULT 0,
  icon         text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_packages_code UNIQUE (code),
  CONSTRAINT ck_packages_monthly_price CHECK (monthly_price >= 0)
);
CREATE TRIGGER trg_packages_updated_at BEFORE UPDATE ON packages FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Số lượt theo cấp VIP của mỗi gói, cấp cho MỖI THÁNG (D5). (Thay cho 4 cột max_*_posts của bản cũ.)
CREATE TABLE package_quotas (
  package_id  uuid NOT NULL REFERENCES packages(id) ON DELETE CASCADE,
  vip_level   text NOT NULL REFERENCES vip_levels(code),
  quantity    integer NOT NULL,
  PRIMARY KEY (package_id, vip_level),
  CONSTRAINT ck_package_quotas_quantity CHECK (quantity >= 0)
);

-- Các kỳ hạn bán của gói, giá tính theo trọng số do quản trị viên chỉnh (D6):
--   giá (web, trừ ví) = packages.monthly_price × months × price_percent / 100, làm tròn tới 1.000đ gần nhất (D8)
--   100.00 = giữ nguyên giá, 90.00 = giảm 10%, 80.00 = giảm 20%.
-- Giá được chụp lại vào package_purchases.amount lúc mua, nên đổi trọng số không ảnh hưởng đơn đã mua.
-- Giá trên App Store / Google Play là bậc giá cố định của store, đặt tay cho gần với giá này.
CREATE TABLE package_prices (
  id              uuid PRIMARY KEY,
  package_id      uuid NOT NULL REFERENCES packages(id) ON DELETE CASCADE,
  months          smallint NOT NULL,
  price_percent   numeric(5,2) NOT NULL DEFAULT 100,
  is_subscription boolean NOT NULL DEFAULT false,  -- true: gói tự gia hạn mỗi kỳ (months = độ dài một kỳ)
  is_active       boolean NOT NULL DEFAULT true,
  CONSTRAINT ck_package_prices_months CHECK (months > 0),
  CONSTRAINT ck_package_prices_percent CHECK (price_percent > 0 AND price_percent <= 100),
  CONSTRAINT uq_package_prices UNIQUE (package_id, months, is_subscription)
);

-- Sản phẩm trên Apple/Google: mỗi sản phẩm store ánh xạ tới số tiền nạp ví hoặc một mức giá gói
CREATE TABLE store_products (
  id                uuid PRIMARY KEY,
  platform          text NOT NULL,
  product_id        text NOT NULL,             -- mã sản phẩm khai báo trên store
  kind              text NOT NULL,
  wallet_credit     bigint,                    -- kind = WALLET_TOPUP: số tiền cộng vào ví
  package_price_id  uuid REFERENCES package_prices(id),   -- kind = PACKAGE_*
  is_active         boolean NOT NULL DEFAULT true,
  CONSTRAINT ck_store_products_platform CHECK (platform IN ('APPLE','GOOGLE')),
  CONSTRAINT ck_store_products_kind CHECK (kind IN ('WALLET_TOPUP','PACKAGE_ONE_TIME','PACKAGE_SUBSCRIPTION')),
  CONSTRAINT ck_store_products_target CHECK (
    (kind = 'WALLET_TOPUP' AND wallet_credit > 0 AND package_price_id IS NULL) OR
    (kind <> 'WALLET_TOPUP' AND package_price_id IS NOT NULL AND wallet_credit IS NULL)),
  CONSTRAINT uq_store_products UNIQUE (platform, product_id)
);

-- Gói tự gia hạn (Q9)
CREATE TABLE subscriptions (
  id                         uuid PRIMARY KEY,
  user_id                    uuid NOT NULL REFERENCES users(id),
  package_price_id           uuid NOT NULL REFERENCES package_prices(id),
  channel                    text NOT NULL,
  status                     text NOT NULL,
  current_period_start       timestamptz NOT NULL,
  current_period_end         timestamptz NOT NULL,
  auto_renew                 boolean NOT NULL DEFAULT true,
  store_original_transaction_id text,         -- Apple originalTransactionId / Google purchaseToken gốc
  canceled_at                timestamptz,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_subscriptions_channel CHECK (channel IN ('WALLET','APPLE','GOOGLE')),
  CONSTRAINT ck_subscriptions_status CHECK (status IN ('ACTIVE','GRACE_PERIOD','CANCELED','EXPIRED')),
  CONSTRAINT ck_subscriptions_period CHECK (current_period_end > current_period_start)
);
CREATE INDEX idx_subscriptions_user_id ON subscriptions (user_id);
CREATE INDEX idx_subscriptions_renewal ON subscriptions (current_period_end) WHERE status IN ('ACTIVE','GRACE_PERIOD') AND channel = 'WALLET';
CREATE UNIQUE INDEX uq_subscriptions_store ON subscriptions (channel, store_original_transaction_id) WHERE store_original_transaction_id IS NOT NULL;
CREATE TRIGGER trg_subscriptions_updated_at BEFORE UPDATE ON subscriptions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Một lần mua gói (một lần, hoặc một kỳ gia hạn của gói tự gia hạn). Chụp lại giá và trọng số lúc mua.
CREATE TABLE package_purchases (
  id                 uuid PRIMARY KEY,
  user_id            uuid NOT NULL REFERENCES users(id),
  package_id         uuid NOT NULL REFERENCES packages(id),
  package_price_id   uuid NOT NULL REFERENCES package_prices(id),
  months             smallint NOT NULL,
  monthly_price      bigint NOT NULL,           -- giá gốc lúc mua
  price_percent      numeric(5,2) NOT NULL,     -- trọng số lúc mua
  amount             bigint NOT NULL,           -- số tiền thực trả (VND); qua store thì là giá trị quy đổi
  channel            text NOT NULL,
  subscription_id    uuid REFERENCES subscriptions(id),
  store_purchase_id  uuid,                      -- FK tới store_purchases (thêm sau khi tạo bảng đó)
  purchased_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_package_purchases_channel CHECK (channel IN ('WALLET','APPLE_IAP','GOOGLE_PLAY','ADMIN')),
  CONSTRAINT ck_package_purchases_months CHECK (months > 0),
  CONSTRAINT ck_package_purchases_amount CHECK (amount >= 0),
  CONSTRAINT ck_package_purchases_rounding CHECK (channel <> 'WALLET' OR amount % 1000 = 0)   -- giá web làm tròn 1.000đ (D8)
);
CREATE INDEX idx_package_purchases_user ON package_purchases (user_id, purchased_at DESC);

-- Kỳ một tháng của gói (D5: lượt cấp theo từng tháng).
-- Mua 6 tháng = 1 dòng package_purchases + 6 dòng user_packages (period_index 1..6), mỗi dòng có lượt riêng.
-- Gói miễn phí: mỗi tháng một dòng, purchase_id = NULL.
-- Lượt của tháng nào chỉ dùng được trong tháng đó (starts_at <= now() < expires_at); không cộng dồn sang tháng sau (D7).
CREATE TABLE user_packages (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users(id),
  package_id       uuid NOT NULL REFERENCES packages(id),
  purchase_id      uuid REFERENCES package_purchases(id),
  period_index     smallint NOT NULL DEFAULT 1,
  source           text NOT NULL,
  starts_at        timestamptz NOT NULL,
  expires_at       timestamptz NOT NULL,
  status           text NOT NULL DEFAULT 'ACTIVE',
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_user_packages_source CHECK (source IN ('FREE_MONTHLY','WALLET','APPLE_IAP','GOOGLE_PLAY','ADMIN')),
  CONSTRAINT ck_user_packages_status CHECK (status IN ('ACTIVE','EXPIRED','REVOKED')),
  CONSTRAINT ck_user_packages_period CHECK (expires_at > starts_at),
  CONSTRAINT ck_user_packages_period_index CHECK (period_index > 0),
  CONSTRAINT uq_user_packages_purchase_period UNIQUE (purchase_id, period_index)
);
CREATE INDEX idx_user_packages_active ON user_packages (user_id, starts_at, expires_at) WHERE status = 'ACTIVE';

-- Lượt còn lại theo cấp VIP; khoá dòng (FOR UPDATE) trước khi trừ
CREATE TABLE user_package_quotas (
  user_package_id  uuid NOT NULL REFERENCES user_packages(id) ON DELETE CASCADE,
  vip_level        text NOT NULL REFERENCES vip_levels(code),
  remaining        integer NOT NULL,
  PRIMARY KEY (user_package_id, vip_level),
  CONSTRAINT ck_user_package_quotas_remaining CHECK (remaining >= 0)
);

-- Sổ cái lượt gói (chỉ thêm, không sửa): mỗi lần trừ/cộng lượt ghi một dòng
CREATE TABLE quota_entries (
  id               uuid PRIMARY KEY,
  user_package_id  uuid NOT NULL REFERENCES user_packages(id),
  vip_level        text NOT NULL REFERENCES vip_levels(code),
  delta            integer NOT NULL,
  reason           text NOT NULL,
  reference_type   text,
  reference_id     uuid,
  idempotency_key  text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_quota_entries_reason CHECK (reason IN ('GRANT','POST_PUBLISH','POST_RENEW','REVERSAL','ADMIN_ADJUST')),
  CONSTRAINT uq_quota_entries_idempotency UNIQUE (idempotency_key)
);
CREATE INDEX idx_quota_entries_user_package ON quota_entries (user_package_id, created_at);
CREATE TRIGGER trg_quota_entries_append_only BEFORE UPDATE OR DELETE ON quota_entries FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- -----------------------------------------------------------------------------
-- 7. Ví và sổ cái (docs/conventions/payments.md)
-- -----------------------------------------------------------------------------
-- Số dư tổng hợp; chỉ LedgerService cập nhật, trong cùng transaction với wallet_entries.
-- Số dư được phép âm (hoàn tiền từ store / chargeback, Q18).
CREATE TABLE wallets (
  user_id           uuid PRIMARY KEY REFERENCES users(id),
  main_balance      bigint NOT NULL DEFAULT 0,
  promo_balance     bigint NOT NULL DEFAULT 0,
  promo_expires_at  timestamptz,
  is_frozen         boolean NOT NULL DEFAULT false,  -- chargeback: khoá chờ quản trị viên
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE wallet_entries (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES wallets(user_id),
  balance_type     text NOT NULL,
  amount           bigint NOT NULL,            -- dương = cộng, âm = trừ
  balance_after    bigint NOT NULL,
  source           text NOT NULL,              -- kênh tiền đến/đi
  reason           text NOT NULL,              -- lý do nghiệp vụ
  reference_type   text,                       -- POST, LANDING_PAGE, PAYMENT_ORDER, STORE_PURCHASE, USER_PACKAGE...
  reference_id     uuid,
  idempotency_key  text NOT NULL,
  note             text,
  created_by       uuid REFERENCES users(id),  -- quản trị viên khi ADMIN_ADJUST
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_wallet_entries_balance_type CHECK (balance_type IN ('MAIN','PROMO')),
  CONSTRAINT ck_wallet_entries_amount CHECK (amount <> 0),
  CONSTRAINT ck_wallet_entries_source CHECK (source IN ('PAYOS','APPLE_IAP','GOOGLE_PLAY','PROMO','ADMIN','SYSTEM','SPEND')),
  CONSTRAINT ck_wallet_entries_reason CHECK (reason IN (
    'TOPUP','PROMO_GRANT','PROMO_EXPIRE',
    'POST_PUBLISH','POST_RENEW','POST_BUMP','POST_UPGRADE',
    'LANDING_PUBLISH','LANDING_RENEW','PACKAGE_PURCHASE','SUBSCRIPTION_RENEWAL',
    'STORE_REFUND_REVERSAL','CHARGEBACK_REVERSAL','SYSTEM_COMPENSATION','ADMIN_ADJUST')),
  CONSTRAINT uq_wallet_entries_idempotency UNIQUE (idempotency_key)
);
CREATE INDEX idx_wallet_entries_user ON wallet_entries (user_id, created_at DESC);
CREATE INDEX idx_wallet_entries_reference ON wallet_entries (reference_type, reference_id);
CREATE TRIGGER trg_wallet_entries_append_only BEFORE UPDATE OR DELETE ON wallet_entries FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- Nạp tiền qua PayOS (web)
CREATE TABLE payment_orders (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users(id),
  provider         text NOT NULL DEFAULT 'PAYOS',
  order_code       bigint NOT NULL,            -- mã gửi PayOS, khoá idempotency
  amount           bigint NOT NULL,
  status           text NOT NULL DEFAULT 'PENDING',
  payment_link_id  text,
  checkout_url     text,
  expires_at       timestamptz NOT NULL,
  paid_at          timestamptz,
  paid_amount      bigint,                     -- số tiền PayOS báo đã nhận (đối chiếu với amount)
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_payment_orders_provider CHECK (provider IN ('PAYOS')),
  CONSTRAINT ck_payment_orders_status CHECK (status IN ('PENDING','PAID','CANCELLED','EXPIRED','FAILED')),
  CONSTRAINT ck_payment_orders_amount CHECK (amount > 0),
  CONSTRAINT uq_payment_orders_order_code UNIQUE (provider, order_code)
);
CREATE SEQUENCE payment_order_code_seq START 100000;
CREATE INDEX idx_payment_orders_user ON payment_orders (user_id, created_at DESC);
CREATE INDEX idx_payment_orders_pending ON payment_orders (expires_at) WHERE status = 'PENDING';
CREATE TRIGGER trg_payment_orders_updated_at BEFORE UPDATE ON payment_orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Giao dịch Apple IAP / Google Play
CREATE TABLE store_purchases (
  id                       uuid PRIMARY KEY,
  user_id                  uuid NOT NULL REFERENCES users(id),
  platform                 text NOT NULL,
  store_product_id         uuid NOT NULL REFERENCES store_products(id),
  transaction_id           text NOT NULL,      -- Apple transactionId / Google orderId
  purchase_token           text,               -- Google purchaseToken
  original_transaction_id  text,
  status                   text NOT NULL,
  purchased_at             timestamptz NOT NULL,
  refunded_at              timestamptz,
  raw_payload              jsonb,
  created_at               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_store_purchases_platform CHECK (platform IN ('APPLE','GOOGLE')),
  CONSTRAINT ck_store_purchases_status CHECK (status IN ('VERIFIED','FULFILLED','REFUNDED','REVOKED')),
  CONSTRAINT uq_store_purchases_transaction UNIQUE (platform, transaction_id)
);
CREATE UNIQUE INDEX uq_store_purchases_token ON store_purchases (purchase_token) WHERE purchase_token IS NOT NULL;
ALTER TABLE package_purchases ADD CONSTRAINT fk_package_purchases_store_purchase FOREIGN KEY (store_purchase_id) REFERENCES store_purchases(id);
ALTER TABLE fee_schedules ADD CONSTRAINT fk_fee_schedules_created_by FOREIGN KEY (created_by) REFERENCES users(id);
CREATE INDEX idx_store_purchases_user ON store_purchases (user_id, created_at DESC);

-- Mọi webhook nhận vào (PayOS; RevenueCat cho Apple/Google, decisions T13): lưu trước, xử lý sau, chống xử lý trùng.
-- APPLE, GOOGLE giữ lại cho trường hợp sau này tự xác minh không qua RevenueCat.
CREATE TABLE webhook_events (
  id            uuid PRIMARY KEY,
  provider      text NOT NULL,
  dedupe_key    text NOT NULL,                 -- PayOS orderCode / ID sự kiện RevenueCat
  event_type    text,
  payload       jsonb NOT NULL,
  status        text NOT NULL DEFAULT 'RECEIVED',
  attempts      integer NOT NULL DEFAULT 0,
  last_error    text,
  received_at   timestamptz NOT NULL DEFAULT now(),
  processed_at  timestamptz,
  CONSTRAINT ck_webhook_events_provider CHECK (provider IN ('PAYOS','REVENUECAT','APPLE','GOOGLE')),
  CONSTRAINT ck_webhook_events_status CHECK (status IN ('RECEIVED','PROCESSED','IGNORED','FAILED')),
  CONSTRAINT uq_webhook_events_dedupe UNIQUE (provider, dedupe_key)
);
CREATE INDEX idx_webhook_events_retry ON webhook_events (received_at) WHERE status IN ('RECEIVED','FAILED');

-- -----------------------------------------------------------------------------
-- 8. Mẫu thiết kế nhà (module DESIGN)
-- -----------------------------------------------------------------------------
CREATE TABLE designs (
  id                uuid PRIMARY KEY,
  public_id         bigint GENERATED ALWAYS AS IDENTITY,
  designer_user_id  uuid NOT NULL REFERENCES users(id),
  title             text NOT NULL,
  slug              text NOT NULL,
  summary           text,
  description       text NOT NULL DEFAULT '',
  house_type        text NOT NULL REFERENCES design_house_types(code),
  style             text REFERENCES design_styles(code),
  floors            smallint NOT NULL,
  lot_width_m       numeric(6,2),
  lot_length_m      numeric(6,2),
  floor_area_m2     numeric(10,2),
  bedrooms          smallint,
  bathrooms         smallint,
  est_cost_min      bigint,                     -- chi phí xây dựng ước tính (VND)
  est_cost_max      bigint,
  cover_media_id    uuid,
  status            text NOT NULL DEFAULT 'DRAFT',
  review_note       text,                       -- lý do từ chối
  submitted_at      timestamptz,
  reviewed_by       uuid REFERENCES users(id),
  reviewed_at       timestamptz,
  published_at      timestamptz,
  search_vector     tsvector GENERATED ALWAYS AS (
                      setweight(to_tsvector('simple', f_search_text(title)), 'A') ||
                      setweight(to_tsvector('simple', f_search_text(summary)), 'B') ||
                      setweight(to_tsvector('simple', f_search_text(description)), 'C')
                    ) STORED,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz,
  CONSTRAINT uq_designs_public_id UNIQUE (public_id),         -- URL /{slug}-md{public_id}; slug không cần duy nhất
  CONSTRAINT ck_designs_status CHECK (status IN ('DRAFT','PENDING_REVIEW','APPROVED','REJECTED','HIDDEN')),
  CONSTRAINT ck_designs_floors CHECK (floors > 0),
  CONSTRAINT ck_designs_cost CHECK (est_cost_min IS NULL OR est_cost_max IS NULL OR est_cost_max >= est_cost_min)
);
CREATE INDEX idx_designs_designer ON designs (designer_user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_designs_public ON designs (house_type, floors, published_at DESC) WHERE status = 'APPROVED' AND deleted_at IS NULL;
CREATE INDEX idx_designs_lot ON designs (lot_width_m, lot_length_m) WHERE status = 'APPROVED' AND deleted_at IS NULL;
CREATE INDEX idx_designs_review_queue ON designs (submitted_at) WHERE status = 'PENDING_REVIEW';
CREATE INDEX idx_designs_search ON designs USING gin (search_vector);
CREATE TRIGGER trg_designs_updated_at BEFORE UPDATE ON designs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE design_media (
  id           uuid PRIMARY KEY,
  design_id    uuid NOT NULL REFERENCES designs(id) ON DELETE CASCADE,
  kind         text NOT NULL,
  title        text,                            -- "Mặt bằng tầng 1", "Phối cảnh mặt tiền"
  storage_key  text NOT NULL,                   -- RENDER: bucket công khai; DRAWING/MODEL_3D: bucket riêng tư
  preview_key  text,                            -- DRAWING: ảnh xem trước công khai
  mime_type    text NOT NULL,
  size_bytes   bigint,
  width        integer,
  height       integer,
  position     smallint NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_design_media_kind CHECK (kind IN ('RENDER','DRAWING','MODEL_3D')),
  CONSTRAINT ck_design_media_drawing_preview CHECK (kind <> 'DRAWING' OR preview_key IS NOT NULL)
);
CREATE INDEX idx_design_media_design ON design_media (design_id, kind, position);
ALTER TABLE designs ADD CONSTRAINT fk_designs_cover_media FOREIGN KEY (cover_media_id) REFERENCES design_media(id) ON DELETE SET NULL;

CREATE TABLE design_favorites (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  design_id   uuid NOT NULL REFERENCES designs(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, design_id)
);
CREATE INDEX idx_design_favorites_design ON design_favorites (design_id);

-- Lịch sử tải bản vẽ miễn phí (Q25). Bắt buộc đăng nhập để tải, nên luôn có user_id.
CREATE TABLE design_downloads (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  design_id   uuid NOT NULL REFERENCES designs(id) ON DELETE CASCADE,
  media_id    uuid NOT NULL REFERENCES design_media(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES users(id),
  platform    text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_design_downloads_design ON design_downloads (design_id, created_at);

-- -----------------------------------------------------------------------------
-- 9. Nội thất và link tiếp thị (module AFFILIATE)
-- -----------------------------------------------------------------------------
CREATE TABLE furniture_products (
  id                uuid PRIMARY KEY,
  name              text NOT NULL,
  category          text NOT NULL REFERENCES furniture_categories(code),
  brand             text,
  description       text,
  image_key         text,
  ref_price         bigint,                     -- giá tham khảo (VND)
  price_checked_at  timestamptz,
  status            text NOT NULL DEFAULT 'ACTIVE',
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_furniture_products_status CHECK (status IN ('ACTIVE','DISCONTINUED'))
);
CREATE INDEX idx_furniture_products_name_trgm ON furniture_products USING gin (f_search_text(name) gin_trgm_ops);
CREATE TRIGGER trg_furniture_products_updated_at BEFORE UPDATE ON furniture_products FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE product_links (
  id               uuid PRIMARY KEY,
  product_id       uuid NOT NULL REFERENCES furniture_products(id) ON DELETE CASCADE,
  merchant         text NOT NULL,
  affiliate_url    text NOT NULL,              -- link có mã affiliate của nền tảng (Q24 phương án a)
  original_url     text,
  is_primary       boolean NOT NULL DEFAULT false,
  status           text NOT NULL DEFAULT 'OK',
  last_checked_at  timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_product_links_merchant CHECK (merchant IN ('SHOPEE','LAZADA','TIKI','TIKTOK_SHOP','BRAND','OTHER')),
  CONSTRAINT ck_product_links_status CHECK (status IN ('OK','BROKEN','OUT_OF_STOCK'))
);
CREATE INDEX idx_product_links_product ON product_links (product_id);
CREATE UNIQUE INDEX uq_product_links_one_primary ON product_links (product_id) WHERE is_primary;

-- Điểm nội thất trên ảnh render (MVP) hoặc trong mô hình 3D (P2)
CREATE TABLE design_hotspots (
  id          uuid PRIMARY KEY,
  design_id   uuid NOT NULL REFERENCES designs(id) ON DELETE CASCADE,
  media_id    uuid NOT NULL REFERENCES design_media(id) ON DELETE CASCADE,
  product_id  uuid REFERENCES furniture_products(id) ON DELETE SET NULL,  -- NULL: đã nhận diện từ GLB nhưng chưa gắn sản phẩm
  kind        text NOT NULL,
  x           numeric(6,5),                    -- IMAGE_2D: toạ độ tương đối 0..1
  y           numeric(6,5),
  node_name   text,                            -- MODEL_3D: tên node trong GLB (FURN__...)
  position_3d jsonb,                           -- MODEL_3D: {"x":..,"y":..,"z":..}
  label       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_design_hotspots_kind CHECK (kind IN ('IMAGE_2D','MODEL_3D')),
  CONSTRAINT ck_design_hotspots_2d CHECK (kind <> 'IMAGE_2D' OR (x BETWEEN 0 AND 1 AND y BETWEEN 0 AND 1)),
  CONSTRAINT ck_design_hotspots_3d CHECK (kind <> 'MODEL_3D' OR node_name IS NOT NULL)
);
CREATE INDEX idx_design_hotspots_design ON design_hotspots (design_id);
CREATE INDEX idx_design_hotspots_product ON design_hotspots (product_id);

-- Lượt bấm link mua (qua /go/{id}); bảng lớn, sau này chia partition theo tháng
CREATE TABLE affiliate_clicks (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  link_id       uuid NOT NULL REFERENCES product_links(id),
  product_id    uuid NOT NULL REFERENCES furniture_products(id),
  design_id     uuid REFERENCES designs(id),
  hotspot_id    uuid REFERENCES design_hotspots(id) ON DELETE SET NULL,
  user_id       uuid REFERENCES users(id),
  session_hash  text,                          -- băm phiên ẩn danh, không lưu IP thô
  platform      text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_affiliate_clicks_platform CHECK (platform IS NULL OR platform IN ('WEB','IOS','ANDROID'))
);
CREATE INDEX idx_affiliate_clicks_design ON affiliate_clicks (design_id, created_at);
CREATE INDEX idx_affiliate_clicks_product ON affiliate_clicks (product_id, created_at);

-- -----------------------------------------------------------------------------
-- 10. Liên hệ, báo cáo, thông báo
-- -----------------------------------------------------------------------------
-- Khách để lại thông tin trên landing page dự án (UC-PROJECT-04) hoặc gửi yêu cầu thiết kế (UC-DESIGN-10)
CREATE TABLE leads (
  id               uuid PRIMARY KEY,
  target_type      text NOT NULL,
  landing_page_id  uuid REFERENCES landing_pages(id) ON DELETE CASCADE,
  design_id        uuid REFERENCES designs(id) ON DELETE CASCADE,
  owner_user_id    uuid NOT NULL REFERENCES users(id),   -- người nhận lead
  full_name        text NOT NULL,
  phone            text NOT NULL,
  email            text,
  message          text,
  status           text NOT NULL DEFAULT 'NEW',
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_leads_target CHECK (
    (target_type = 'LANDING_PAGE' AND landing_page_id IS NOT NULL AND design_id IS NULL) OR
    (target_type = 'DESIGN' AND design_id IS NOT NULL AND landing_page_id IS NULL)),
  CONSTRAINT ck_leads_status CHECK (status IN ('NEW','CONTACTED','CLOSED','SPAM'))
);
CREATE INDEX idx_leads_owner ON leads (owner_user_id, created_at DESC);

-- Báo cáo vi phạm (UC-LISTING-05, UC-DESIGN-13)
CREATE TABLE content_reports (
  id                uuid PRIMARY KEY,
  reporter_user_id  uuid REFERENCES users(id),
  target_type       text NOT NULL,
  target_id         uuid NOT NULL,
  reason            text NOT NULL,
  detail            text,
  status            text NOT NULL DEFAULT 'OPEN',
  handled_by        uuid REFERENCES users(id),
  handled_at        timestamptz,
  resolution_note   text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_content_reports_target CHECK (target_type IN ('POST','LANDING_PAGE','DESIGN','USER')),
  CONSTRAINT ck_content_reports_reason CHECK (reason IN ('WRONG_INFO','SCAM','DUPLICATE','SOLD','COPYRIGHT','INAPPROPRIATE','OTHER')),
  CONSTRAINT ck_content_reports_status CHECK (status IN ('OPEN','RESOLVED','DISMISSED'))
);
CREATE INDEX idx_content_reports_queue ON content_reports (status, created_at) WHERE status = 'OPEN';
CREATE INDEX idx_content_reports_target ON content_reports (target_type, target_id);

CREATE TABLE push_devices (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform      text NOT NULL,
  push_token    text NOT NULL,                 -- Expo push token
  app_version   text,
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_push_devices_platform CHECK (platform IN ('IOS','ANDROID')),
  CONSTRAINT uq_push_devices_token UNIQUE (push_token)
);
CREATE INDEX idx_push_devices_user ON push_devices (user_id);

CREATE TABLE notifications (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        text NOT NULL,                   -- POST_EXPIRING, POST_EXPIRED, TOPUP_SUCCESS, DESIGN_REJECTED, SAVED_SEARCH_MATCH...
  title       text NOT NULL,
  body        text NOT NULL,
  data        jsonb NOT NULL DEFAULT '{}'::jsonb,   -- deep link, id liên quan
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user ON notifications (user_id, created_at DESC);
CREATE INDEX idx_notifications_unread ON notifications (user_id) WHERE read_at IS NULL;

-- -----------------------------------------------------------------------------
-- 11. Quản trị, SEO, job
-- -----------------------------------------------------------------------------
CREATE TABLE admin_audit_logs (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id  uuid NOT NULL REFERENCES users(id),
  action         text NOT NULL,                -- "USER_LOCK", "WALLET_ADJUST", "DESIGN_APPROVE"...
  target_type    text NOT NULL,
  target_id      text NOT NULL,
  reason         text,
  before_data    jsonb,
  after_data     jsonb,
  ip_hash        text,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_admin_audit_logs_target ON admin_audit_logs (target_type, target_id);
CREATE INDEX idx_admin_audit_logs_actor ON admin_audit_logs (actor_user_id, created_at DESC);
CREATE TRIGGER trg_admin_audit_logs_append_only BEFORE UPDATE OR DELETE ON admin_audit_logs FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- Redirect URL cũ và URL đổi slug (UC-SEO-04)
CREATE TABLE seo_redirects (
  from_path    text PRIMARY KEY,
  to_path      text,
  status_code  smallint NOT NULL DEFAULT 301,
  hits         bigint NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_seo_redirects_status CHECK (status_code IN (301,308,410)),
  CONSTRAINT ck_seo_redirects_target CHECK (status_code = 410 OR to_path IS NOT NULL)
);

-- Nội dung SEO quản trị viên chỉnh cho trang danh sách / khu vực (UC-ADMIN-06)
CREATE TABLE seo_page_contents (
  path         text PRIMARY KEY,               -- "/ban-nha-dat/ha-noi" (theo cấu trúc URL khi chốt T19)
  meta_title   text,
  meta_description text,
  intro        text,                            -- đoạn mô tả riêng của trang (markdown)
  updated_by   uuid REFERENCES users(id),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- Lịch sử chạy job định kỳ (worker)
CREATE TABLE job_runs (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job_name       text NOT NULL,
  started_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz,
  status         text NOT NULL DEFAULT 'RUNNING',
  affected_rows  integer,
  error          text,
  CONSTRAINT ck_job_runs_status CHECK (status IN ('RUNNING','SUCCESS','FAILED','SKIPPED'))
);
CREATE INDEX idx_job_runs_job ON job_runs (job_name, started_at DESC);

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
