# Thiết kế CSDL PostgreSQL (bản nháp v0.1)

> Trạng thái: **Đề xuất, chờ duyệt.** DDL đầy đủ: [`schema.sql`](schema.sql).
> Đã chạy thử trên PostgreSQL 16 (Docker): tạo đủ 50 bảng không lỗi, các ràng buộc chính hoạt động đúng (xem mục 7).
> Đây là bản thiết kế để duyệt, **chưa phải migration**. Cách chuyển sang migration và cách cập nhật CSDL về sau: mục 9.
> Quy ước áp dụng: `docs/conventions/database.md`, `payments.md`.

## 1. Nhóm bảng

| Nhóm | Bảng | Use case |
|---|---|---|
| Danh mục | `provinces`, `wards`, `property_types`, `vip_levels`, `fee_schedules`, `design_house_types`, `design_styles`, `furniture_categories` | Danh mục, biểu phí (quản trị viên chỉnh: UC-ADMIN-02, UC-ADMIN-08) |
| Người dùng | `users`, `auth_identities`, `refresh_tokens`, `user_roles`, `professional_profiles` | AUTH, PROFILE |
| File | `uploads` | Upload bằng presigned URL |
| Tin đăng | `posts`, `post_images`, `post_favorites`, `post_daily_stats`, `saved_searches` | POST, SEARCH, LISTING |
| Dự án | `landing_pages` | PROJECT, trang môi giới/doanh nghiệp (Q8) |
| Gói | `packages`, `package_quotas`, `package_prices`, `store_products`, `subscriptions`, `package_purchases`, `user_packages`, `user_package_quotas`, `quota_entries` | PACKAGE (Q9, D5, D6) |
| Ví | `wallets`, `wallet_entries`, `payment_orders`, `store_purchases`, `webhook_events` | WALLET (Q2, Q18) |
| Mẫu nhà | `designs`, `design_media`, `design_favorites`, `design_downloads` | DESIGN |
| Affiliate | `furniture_products`, `product_links`, `design_hotspots`, `affiliate_clicks` | AFFILIATE |
| Liên hệ, thông báo | `leads`, `content_reports`, `push_devices`, `notifications` | PROJECT-04, DESIGN-10, LISTING-05, NOTIFY |
| Quản trị, hệ thống | `admin_audit_logs`, `seo_redirects`, `seo_page_contents`, `job_runs` | ADMIN, SEO, SYS |

## 2. Sơ đồ quan hệ (các bảng chính)

```mermaid
erDiagram
  users ||--o{ auth_identities : "đăng nhập bằng"
  users ||--o{ refresh_tokens : "phiên"
  users ||--o| professional_profiles : "hồ sơ môi giới/DN"
  users ||--|| wallets : "ví"
  wallets ||--o{ wallet_entries : "sổ cái"
  users ||--o{ payment_orders : "nạp PayOS"
  users ||--o{ store_purchases : "mua IAP/Play"
  store_products ||--o{ store_purchases : ""
  users ||--o{ posts : "đăng"
  posts ||--o{ post_images : ""
  provinces ||--o{ wards : ""
  wards ||--o{ posts : "vị trí"
  property_types ||--o{ posts : "loại"
  packages ||--o{ package_quotas : "lượt theo VIP"
  packages ||--o{ package_prices : "giá theo kỳ"
  package_prices ||--o{ subscriptions : ""
  users ||--o{ user_packages : "gói đang có"
  user_packages ||--o{ user_package_quotas : "lượt còn lại"
  user_packages ||--o{ quota_entries : "sổ cái lượt"
  users ||--o{ landing_pages : "sở hữu"
  users ||--o{ designs : "thiết kế"
  designs ||--o{ design_media : "render, bản vẽ, 3D"
  design_media ||--o{ design_hotspots : "điểm nội thất"
  furniture_products ||--o{ design_hotspots : ""
  furniture_products ||--o{ product_links : "link theo sàn"
  product_links ||--o{ affiliate_clicks : "lượt bấm"
```

## 3. Quyết định thiết kế chính

**Khoá và định danh**
- Khoá chính `uuid`, sinh ở ứng dụng bằng **UUIDv7** (sắp xếp được theo thời gian, index không bị phân mảnh).
- `posts`, `landing_pages`, `designs` có thêm `public_id bigint` tự tăng: ID ngắn để đặt trong URL (cấu trúc URL còn mở, T19).
- Bảng ghi rất nhiều và chỉ đọc theo thời gian (`affiliate_clicks`, `design_downloads`, `admin_audit_logs`, `job_runs`) dùng `bigint` tự tăng cho gọn.

**Tiền và sổ cái**
- Mọi số tiền là `bigint` VND.
- `wallets` giữ số dư tổng hợp; `wallet_entries` là sổ cái **chỉ thêm** (trigger chặn UPDATE/DELETE), mỗi dòng có `balance_after` để đối soát nhanh. Số dư **được phép âm** (hoàn tiền từ store, Q18).
- Lượt gói cũng có sổ cái riêng `quota_entries` (chỉ thêm). `user_package_quotas.remaining` có `CHECK >= 0`, nên DB tự chặn trừ quá lượt.
- Mọi bút toán có `idempotency_key` unique: gọi lại cùng khoá thì DB báo trùng, ứng dụng trả kết quả cũ.
- Webhook (PayOS, Apple, Google) lưu vào `webhook_events` trước, unique theo `(provider, dedupe_key)`, xử lý sau và thử lại được.
- `payment_orders` lưu cả `amount` (số yêu cầu) và `paid_amount` (số PayOS báo đã nhận) để đối chiếu, sửa lỗi của hệ thống cũ.

**Gói**
- Bỏ 4 cột `max_diamond_posts`... của bản cũ, thay bằng `package_quotas(package_id, vip_level, quantity)`: thêm cấp VIP không phải sửa schema.
- **Giá theo trọng số (D6):** `packages.monthly_price` là giá gốc 1 tháng; mỗi kỳ hạn trong `package_prices` có `price_percent` do quản trị viên chỉnh. Giá = `monthly_price × số tháng × price_percent / 100`. Ví dụ 100% = giữ nguyên, 90% = giảm 10%. Áp dụng cho cả mua một lần (1/3/6 tháng) và gói tự gia hạn.
- Giá và trọng số được **chụp lại** vào `package_purchases` lúc mua, nên đổi trọng số không ảnh hưởng đơn đã mua.
- **Lượt theo từng tháng (D5):** một lần mua là một dòng `package_purchases`; mỗi tháng trong kỳ là một dòng `user_packages` (`period_index` 1..n) có lượt riêng. Mua 6 tháng gói Kim Cương = 6 kỳ, mỗi kỳ 3 lượt Kim cương. Lượt của tháng nào chỉ dùng trong tháng đó.
- Gói miễn phí: mỗi tháng một dòng `user_packages`, không có `package_purchases`.
- `store_products` ánh xạ mã sản phẩm trên Apple/Google sang số tiền nạp ví hoặc một kỳ hạn gói. Giá trên store là **bậc giá cố định** của Apple/Google, không tự đổi theo trọng số: khi đổi trọng số phải chỉnh tay giá trên store cho gần tương ứng.

**Tin đăng**
- `vip_rank` và `price_per_m2` là **cột tự tính** (generated): không bao giờ lệch với dữ liệu gốc.
- Bảng `ranking` riêng của bản cũ được gộp vào `posts` (`vip_level`, `bumped_at`), bớt một phép join ở truy vấn danh sách.
- `CHECK` bắt buộc tin `PUBLISHED` phải có `published_at` và `expires_at`.
- `price` để NULL nghĩa là "Thoả thuận".
- Bỏ `district_code` (mô hình hành chính 2 cấp).

**Tìm kiếm (Q17)**
- `search_vector` là cột tự tính từ tiêu đề (trọng số A), địa chỉ (B), mô tả (C), qua hàm `f_search_text()` = bỏ dấu + chữ thường + đổi `đ` thành `d`. Index GIN.
- Đã thử: tìm không dấu ("can ho ho tay" ra "Bán căn hộ ... hồ Tây"), tìm có dấu và chữ "đ", tìm theo tiền tố ("can ho vi:*") đều đúng.
- **Giới hạn đã kiểm chứng:** `pg_trgm` bắt lỗi chính tả **kém** với âm tiết tiếng Việt ngắn (ví dụ "can hoo" không khớp "căn hộ"), vì mỗi âm tiết chỉ có 2–3 chữ cái. Nên dùng `pg_trgm` cho tên dài (tên dự án, tên đường, tên sản phẩm nội thất) và gợi ý "có phải bạn muốn tìm", không dựa vào nó để sửa lỗi gõ trong ô tìm kiếm chính. Cần thử lại với dữ liệu thật trước khi chốt.

**Truy vấn danh sách**
- Index một phần (partial) chỉ chứa tin đang hiển thị (`status = 'PUBLISHED' AND deleted_at IS NULL`), theo đúng thứ tự sắp xếp: `vip_rank DESC, bumped_at DESC`. Có hai index: theo tỉnh và theo phường.

**Mẫu nhà và affiliate**
- `designs.status`: `DRAFT → PENDING_REVIEW → APPROVED / REJECTED` (Q23), kèm `review_note`, `reviewed_by`.
- `design_media.kind`: `RENDER` (bucket công khai), `DRAWING` (file gốc riêng tư, bắt buộc có `preview_key`), `MODEL_3D` (P2).
- `design_hotspots` dùng chung cho điểm trên ảnh 2D (`x`, `y` từ 0 đến 1) và trong 3D (`node_name` theo quy ước `FURN__...`, `position_3d`). `product_id` có thể NULL: điểm đã nhận diện từ GLB nhưng chưa gắn sản phẩm.
- `product_links.affiliate_url` là link có mã affiliate của nền tảng (Q24 phương án a).
- `affiliate_clicks` lưu `session_hash` thay vì IP thô.

**Chung**
- Enum là `text` + `CHECK` (không dùng kiểu enum của Postgres) cho các giá trị cố định trong code (trạng thái, nguồn tiền...). Danh mục cần nhãn tiếng Việt hoặc quản trị viên được thêm bớt (loại BĐS, cấp VIP, tỉnh, phường, kiểu nhà, phong cách, loại nội thất) là **bảng riêng**, có `is_active` để tắt thay vì xoá.
- Biểu phí: đổi giá bằng cách đóng dòng cũ (`active_to`) và thêm dòng mới, nên giữ được lịch sử giá. Index unique bảo đảm mỗi hành động / cấp VIP chỉ có **một** mức phí đang hiệu lực.
- `updated_at` tự cập nhật bằng trigger `set_updated_at()` (chọn cách trigger, theo `database.md`).
- `users.email` **không unique**: theo phương án C (Q16), hai tài khoản có thể trùng email cho tới khi người dùng xác nhận liên kết.
- `uploads` theo dõi file upload bằng presigned URL; file `PENDING` quá hạn được job dọn.

## 4. Luồng ghi quan trọng (thứ tự thao tác trong một transaction)

**Đăng tin trả phí (BR-01):**
1. `SELECT ... FROM user_package_quotas JOIN user_packages ... WHERE vip_level = $1 AND remaining > 0 AND status = 'ACTIVE' AND starts_at <= now() AND expires_at > now() ORDER BY (gói miễn phí trước), expires_at FOR UPDATE` (chỉ lấy kỳ của tháng hiện tại, D5; thứ tự theo BR-01).
2. Có lượt: `UPDATE user_package_quotas SET remaining = remaining - 1` + `INSERT quota_entries`.
3. Hết lượt: lấy phí từ `fee_schedules` đang hiệu lực (dòng theo trọng số thì tính từ phí của `base_action`) → `SELECT ... FROM wallets WHERE user_id = $1 FOR UPDATE` → kiểm tra số dư (PROMO trước, MAIN sau) → `INSERT wallet_entries` (một hoặc hai dòng) → `UPDATE wallets`.
4. `UPDATE posts SET status = 'PUBLISHED', published_at, expires_at, bumped_at`.
5. Commit. Bất kỳ bước nào lỗi thì rollback toàn bộ.

**Webhook PayOS:**
1. `INSERT webhook_events` (trùng `dedupe_key` thì dừng, trả 200).
2. Xác minh chữ ký, kiểm tra kết quả thành công và `paid_amount = amount`.
3. `SELECT payment_orders ... FOR UPDATE` → nếu đã `PAID` thì bỏ qua → `INSERT wallet_entries` (khoá `payos:{order_code}`) → `UPDATE wallets` → `UPDATE payment_orders SET status = 'PAID'`.

## 5. Dữ liệu ban đầu
- `vip_levels`, `property_types` (giữ mã và slug cũ, gồm `kho-xuong` theo T19).
- `design_house_types`, `design_styles`, `furniture_categories`: giá trị khởi đầu, quản trị viên thêm bớt sau (D3).
- **Biểu phí và gói giữ nguyên hệ thống cũ (D1):**

| Hành động | Kim cương | Vàng | Bạc | Thường |
|---|---|---|---|---|
| Đăng tin / gia hạn (30 ngày) | 200.000 | 100.000 | 50.000 | 20.000 |
| Nâng lên cấp này | 200.000 | 100.000 | 50.000 | – |
| Đẩy tin | 50.000 | 30.000 | 20.000 | 5.000 |

  Landing page: xuất bản 100.000đ, hiển thị 90 ngày. Gia hạn = **100% phí xuất bản** (tính theo trọng số, quản trị viên chỉnh được).

| Gói | Lượt **mỗi tháng** (D5) | 1 tháng (100%) | 3 tháng (95%) | 6 tháng (87,5%) | Tự gia hạn / tháng (100%) |
|---|---|---|---|---|---|
| Miễn phí hằng tháng | 5 tin thường | 0 | – | – | – |
| Vip Kim Cương | 3 Kim cương, 1 Vàng, 1 Bạc, 30 Thường | 2.000.000 | 5.700.000 | 10.500.000 | 2.000.000 |
| Vip Vàng | 1 Kim cương, 3 Vàng, 1 Bạc, 30 Thường | 1.000.000 | 2.850.000 | 5.250.000 | 1.000.000 |
| Vip Bạc | 5 Bạc, 30 Thường | 800.000 | 2.280.000 | 4.200.000 | 800.000 |

  Trọng số 95% và 87,5% giữ đúng mức giảm của hệ thống cũ (2,5% cho mỗi tháng thêm); giá trong bảng là kết quả tính ra, đã kiểm chứng trên DB.
- Cần nạp thêm: `provinces`, `wards` (34 tỉnh, khoảng 3.321 phường/xã; lấy từ `real-estate-storage/flyway/sql/real_estate/V3__init_schema.sql`, đổi cột cho khớp); `store_products` (khi tạo sản phẩm trên App Store / Google Play).

## 6. Hướng mở rộng
- `affiliate_clicks`, `post_daily_stats`, `notifications`: chia partition theo tháng khi dữ liệu lớn.
- Bản đồ / tin gần tôi (UC-SEARCH-04, P2): thêm PostGIS và cột `geography(Point)`; hiện mới có `latitude`, `longitude`.
- Môi giới thuộc doanh nghiệp (UC-PROFILE-07, P3): thêm bảng `organization_members`.
- Đăng ký nhà thiết kế (UC-DESIGN-03, hoãn theo Q26): thêm bảng `designer_applications`.

## 7. Kết quả chạy thử (PostgreSQL 16, Docker)
| Kiểm tra | Kết quả |
|---|---|
| Tạo toàn bộ schema và dữ liệu ban đầu | Đạt (50 bảng; biểu phí, gói, lượt, giá khớp hệ thống cũ) |
| Hai mức phí đang hiệu lực cho cùng hành động / cấp VIP bị chặn | Đạt |
| Giá gói theo trọng số (100% / 95% / 87,5%) ra đúng giá cũ | Đạt |
| Phí gia hạn landing page = 100% phí xuất bản | Đạt |
| Mức phí vừa có số tiền vừa có trọng số bị chặn; trọng số > 100% bị chặn | Đạt |
| Đơn mua gói bằng ví không tròn 1.000đ bị chặn; đơn qua store số lẻ vẫn được ghi | Đạt |
| Cột tự tính `public_id`, `price_per_m2`, `vip_rank` | Đạt |
| Tìm không dấu, tìm có chữ "đ", tìm theo tiền tố | Đạt |
| Tìm khi gõ sai chính tả bằng `pg_trgm` với âm tiết ngắn | **Không đạt** (xem mục 3, Tìm kiếm) |
| Tin `PUBLISHED` thiếu ngày bị chặn | Đạt |
| Sửa `wallet_entries` bị chặn (chỉ thêm) | Đạt |
| Trùng `idempotency_key` bị chặn | Đạt |
| Lượt gói âm bị chặn | Đạt |

## 8. Câu hỏi và trả lời
| # | Câu hỏi | Trả lời |
|---|---|---|
| D1 | Biểu phí, gói giữ như hệ thống cũ hay đổi? | **Giữ nguyên** (mục 5). Quản trị viên đổi trên giao diện sau (UC-ADMIN-02) |
| D2 | Số dư khuyến mãi hết hạn chung hay theo từng lần tặng? | **Hết hạn chung một ngày** (`wallets.promo_expires_at`) |
| D3 | Danh sách kiểu nhà, phong cách, loại nội thất? | Chuyển thành bảng danh mục; **quản trị viên thêm bớt** (UC-ADMIN-08) |
| D4 | Lưu lịch sử chỉnh sửa tin? | **Không cần** |
| D5 | Cấp lượt một lần cho cả kỳ (như hệ thống cũ) hay theo từng tháng? | **Theo từng tháng** (`package_purchases` + mỗi tháng một `user_packages`) |
| D6 | Giá gói tự gia hạn? | **Theo trọng số do quản trị viên chỉnh** (100% = giữ giá, 90% = giảm 10%...), áp dụng cho mọi kỳ hạn gói. Phí gia hạn landing page cũng tính theo trọng số của phí xuất bản (mặc định 100%) |
| D7 | Lượt chưa dùng hết của một tháng có cộng dồn sang tháng sau không? | **Không**, hết tháng thì mất |
| D8 | Làm tròn giá tính theo trọng số? | **Tới 1.000đ gần nhất** (từ 500đ trở lên làm tròn lên), tính ở ứng dụng; DB chặn đơn mua bằng ví không tròn nghìn (`ck_package_purchases_rounding`). Giao dịch qua store giữ nguyên số tiền store báo |

## 9. Vì sao schema nằm trong `docs/`, và cách cập nhật CSDL về sau

**Hiện tại:** `schema.sql` là **bản thiết kế để duyệt**, viết trước khi có code backend. Đặt trong `docs/` vì nó chưa được chương trình nào chạy; nó giúp duyệt toàn bộ thiết kế trong một file và chạy thử trên Postgres thật.

**Khi bắt đầu code backend** (ORM đã chốt: TypeORM, decisions T7):
1. Chuyển nội dung `schema.sql` thành migration TypeORM đầu tiên trong `backend/src/database/migrations/` (ví dụ `{timestamp}-InitSchema.ts`, SQL thuần trong `queryRunner.query`), dữ liệu danh mục và biểu phí thành migration seed riêng (`{timestamp}-SeedCatalog.ts`). Viết entity tương ứng theo quy tắc TypeORM trong `docs/conventions/database.md`.
2. Từ lúc đó, **migration trong `backend/` là nguồn sự thật duy nhất**. `docs/database/schema.sql` bị xoá (hoặc thay bằng bản tự xuất, không sửa tay), để không tồn tại hai bản schema lệch nhau. `docs/database/README.md` giữ lại làm tài liệu giải thích thiết kế.

**Mỗi lần thay đổi CSDL về sau** (skill `db-migration`, quy ước `docs/conventions/database.md`):
1. Tạo **migration mới**, không sửa migration đã chạy. Ví dụ thêm cột: `0015_add_posts_video_url.sql`.
2. Viết theo kiểu tương thích ngược: thêm trước, xoá sau (bản `api` đang chạy vẫn dùng được schema mới trong lúc deploy).
3. Chạy migration từ đầu trên DB trống ở máy dev và CI (chưa có staging, A4).
4. Khi deploy: pipeline chạy migration bằng người dùng `migrator` **trước** khi cập nhật `api`/`worker`; migration lỗi thì dừng deploy (architecture.md mục 6).
5. Cập nhật `docs/database/README.md` nếu thay đổi ảnh hưởng thiết kế (thêm bảng, đổi quy tắc).

**Dữ liệu do quản trị viên chỉnh** (biểu phí, gói, danh mục) không cần migration: thay đổi qua giao diện quản trị, ghi vào bảng tương ứng và nhật ký `admin_audit_logs`. Migration chỉ dùng cho thay đổi **cấu trúc** và dữ liệu khởi đầu.
