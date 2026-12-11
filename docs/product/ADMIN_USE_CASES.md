# Use case chi tiết: Quản trị (đợt 6)

> **Trạng thái:** Đã chốt, đã làm (2026-12-09: API, màn hình web `/admin`, test e2e). Bản chi tiết của các dòng UC-ADMIN trong `USE_CASES_V2.md` mục 2.12.
> **Phạm vi đợt 6:** UC-ADMIN-01, 02, 05, 06, 07, 08, 09. Chưa làm: UC-ADMIN-03 (giao dịch, đối soát), UC-ADMIN-04 (job định kỳ).
> Các điểm ghi **(Đề xuất)** đã được chủ dự án chấp nhận ngày 2026-12-08 (mục cuối "Câu hỏi mở (A1–A13)").

## Luật chung cho mọi màn hình quản trị

- Chỉ trên web, đường dẫn `/admin/...`, `noindex`. Đọc dữ liệu bằng `withRole()`; API trả 403 thì hiện trang "Không có quyền" (T54).
- API dưới `/admin/...`, mỗi endpoint khai báo `@Roles(...)` theo bảng quyền ở UC-ADMIN-07. Vai trò đọc từ DB mỗi request, thu hồi có hiệu lực ngay.
- Mọi thay đổi ghi `admin_audit_logs` trong **cùng transaction**: người làm, hành động, đối tượng, lý do, dữ liệu trước/sau (T55).
- Thao tác có hậu quả lớn (khoá tài khoản, điều chỉnh số dư, đổi phí, gỡ quyền) phải có hộp thoại xác nhận và **lý do bắt buộc**.
- Thay đổi ảnh hưởng trang công khai (danh mục, phí, gói, nội dung SEO, ảnh hero) làm mới cache web theo tag tương ứng (`catalog`, `pricing`, `seo-resolve`, `hero-slides`, `designs`, `posts`).
- Danh sách có phân trang phía server, tìm kiếm và lọc qua query string (giữ được khi tải lại trang).

---

### UC-ADMIN-01: Quản lý người dùng

- **Actor:** Quản trị viên (ADMIN). Kiểm duyệt viên (MODERATOR) chỉ xem và khoá/mở (Đề xuất, A7).
- **Nền tảng:** Web (`/admin/nguoi-dung`).
- **Tiền điều kiện:** Đã đăng nhập, có vai trò phù hợp.
- **Kích hoạt:** Hỗ trợ người dùng, xử lý vi phạm, bù tiền do lỗi.
- **Luồng chính:**
  1. Danh sách người dùng: tìm theo tên, email (cả email của phương thức đăng nhập), SĐT, mã người dùng; lọc trạng thái (`ACTIVE`, `LOCKED`, `DELETED`), vai trò, ví bị khoá. Cột: tên, email, phương thức đăng nhập, vai trò, số dư MAIN/PROMO, số tin đang hiển thị, ngày tạo, lần đăng nhập cuối.
  2. Trang chi tiết một người dùng gồm các khối:
     - Hồ sơ, phương thức đăng nhập đã liên kết, vai trò.
     - Ví: số dư MAIN, PROMO (kèm ngày hết hạn), trạng thái khoá ví; 20 bút toán gần nhất (link tới toàn bộ lịch sử).
     - Gói đang có: kỳ hiện tại, lượt còn lại theo cấp VIP, gói tự gia hạn.
     - Tin đăng, mẫu nhà (nếu là nhà thiết kế): số lượng theo trạng thái, link sang trang tương ứng.
     - Nhật ký quản trị liên quan tới người dùng này.
  3. **Khoá tài khoản:** nhập lý do → xác nhận. Backend đổi `users.status = 'LOCKED'`, thu hồi mọi refresh token (đăng xuất mọi thiết bị). Access token đang còn hạn hết hiệu lực ngay vì `JwtAuthProvider` chỉ nhận người dùng `ACTIVE`. Đăng nhập lại trả `ACCOUNT_LOCKED` (đã có).
  4. **Mở khoá:** nhập lý do → `status = 'ACTIVE'`.
  5. **Điều chỉnh số dư:** chọn loại số dư (MAIN / PROMO), cộng hoặc trừ, số tiền (số nguyên VND, > 0), lý do bắt buộc. Backend ghi qua `LedgerService` (khoá dòng ví, bút toán `source = 'ADMIN'`, `reason = 'ADMIN_ADJUST'`, `created_by`, `note` = lý do), khoá idempotency do web gửi (`Idempotency-Key`). Trả số dư mới.
  6. **Mở khoá ví** (`wallets.is_frozen`, do chargeback, UC-WALLET-06): nhập lý do → `is_frozen = false`.
- **Luồng phụ / lỗi:**
  - A1. Trừ số dư lớn hơn số dư hiện có: từ chối, `422 INSUFFICIENT_BALANCE` (Đề xuất, A2: quản trị viên không được làm số dư âm).
  - A2. Gửi lại cùng `Idempotency-Key`: trả kết quả cũ, không ghi lần hai.
  - A3. Quản trị viên tự khoá chính mình hoặc khoá một ADMIN khác: từ chối `409` (gỡ quyền ADMIN trước, UC-ADMIN-07).
  - A4. Người dùng đã xoá (`DELETED`): chỉ xem, không khoá/mở/điều chỉnh.
- **Quy tắc nghiệp vụ:** Luật bắt buộc 4, 5 (tiền nguyên VND, đi qua sổ cái). BR-02 (thứ tự trừ PROMO trước chỉ áp dụng khi người dùng tiêu; điều chỉnh của quản trị viên chỉ định rõ loại số dư).
- **Hậu điều kiện:** Có bút toán và dòng `admin_audit_logs` (`USER_LOCK`, `USER_UNLOCK`, `WALLET_ADJUST`, `WALLET_UNFREEZE`).
- **Dữ liệu / API:** `users`, `auth_identities`, `user_roles`, `wallets`, `wallet_entries`, `user_packages`, `refresh_tokens`. `GET /admin/users`, `GET /admin/users/{id}`, `POST /admin/users/{id}/lock`, `POST /admin/users/{id}/unlock`, `POST /admin/users/{id}/wallet-adjustments`, `POST /admin/users/{id}/wallet/unfreeze`, `GET /admin/users/{id}/wallet-entries`.
- **Tiêu chí nghiệm thu:**
  - Khoá xong, người dùng đang đăng nhập bị đăng xuất ở request tiếp theo (không phải chờ token hết hạn); đăng nhập lại thấy thông báo bị khoá.
  - Điều chỉnh +50.000 MAIN: số dư tăng đúng, lịch sử ví của người dùng có dòng "Điều chỉnh" kèm lý do; gửi lại cùng khoá không cộng hai lần.
  - Trừ quá số dư bị từ chối; số tiền không nguyên hoặc ≤ 0 bị từ chối.
  - Mỗi thao tác có một dòng nhật ký với dữ liệu trước/sau.
  - Có test cho: điều chỉnh số dư (cộng, trừ, trừ quá, idempotency), khoá (thu hồi token), quyền (MODERATOR không điều chỉnh được số dư).
- **Ghi chú / câu hỏi mở:** A1 (tin/mẫu của người bị khoá), A2 (giới hạn điều chỉnh), A3 (gộp tài khoản trùng).

---

### UC-ADMIN-02: Cấu hình gói và biểu phí

- **Actor:** Quản trị viên (ADMIN).
- **Nền tảng:** Web (`/admin/bieu-phi`, `/admin/goi`).
- **Tiền điều kiện:** Có dữ liệu khởi đầu theo hệ thống cũ (D1).
- **Kích hoạt:** Đổi giá, thêm gói, đổi trọng số kỳ hạn.
- **Luồng chính (biểu phí):**
  1. Bảng phí đang hiệu lực theo hành động × cấp VIP (đăng/gia hạn, nâng cấp, đẩy tin, xuất bản/gia hạn landing page), kèm số ngày hiển thị. Mỗi ô xem được lịch sử giá.
  2. Sửa một mức phí: nhập số tiền mới (hoặc trọng số % nếu là phí tính theo phí khác, ví dụ gia hạn landing page), số ngày, lý do. Backend trong một transaction: đặt `active_to = now()` cho dòng cũ, thêm dòng mới `active_from = now()`. Không sửa dòng cũ (giữ lịch sử).
  3. Trang gói công khai (`/goi-dang-tin`, tag `pricing`) và các hộp thoại trả phí cập nhật ngay.
- **Luồng chính (gói):**
  1. Danh sách gói: tên, mã, giá gốc 1 tháng, lượt mỗi tháng theo cấp VIP, các kỳ hạn (1/3/6 tháng, tự gia hạn) với trọng số và giá tính ra, bật/tắt, thứ tự.
  2. Thêm gói: mã (không đổi sau khi tạo), tên, mô tả, giá gốc 1 tháng, lượt theo từng cấp VIP, kỳ hạn bán và trọng số.
  3. Sửa gói: tên, mô tả, giá gốc, lượt, trọng số, bật/tắt từng kỳ hạn, bật/tắt gói, thứ tự. Giá tính ra hiển thị ngay khi gõ (theo D8, **API tính**, web chỉ hiển thị kết quả xem trước do API trả).
  4. Gói miễn phí hằng tháng: chỉ sửa được số lượt (giá luôn 0).
- **Luồng phụ / lỗi:**
  - A1. Trọng số ngoài (0, 100]: từ chối (DB cũng chặn).
  - A2. Tắt gói đang có người dùng: được; người đã mua dùng tới hết kỳ, gói tự gia hạn của gói đó dừng ở kỳ kế tiếp (Đề xuất, A5).
  - A3. Không xoá gói hay mức phí; chỉ tắt (gói) hoặc thay mức mới (phí).
- **Quy tắc nghiệp vụ:** D1, D5, D6, D7, D8; T48 (kỳ tự gia hạn mới tính giá đang áp dụng). Giá đã mua được chụp vào `package_purchases`, đổi giá không ảnh hưởng đơn cũ.
- **Hậu điều kiện:** `admin_audit_logs`: `FEE_CHANGE`, `PACKAGE_CREATE`, `PACKAGE_UPDATE`.
- **Dữ liệu / API:** `fee_schedules`, `packages`, `package_quotas`, `package_prices`. `GET /admin/fees`, `POST /admin/fees` (tạo mức mới thay mức cũ), `GET /admin/fees/history?action=&vipLevel=`, `GET/POST /admin/packages`, `PATCH /admin/packages/{id}`, `POST /admin/packages/price-preview`.
- **Tiêu chí nghiệm thu:**
  - Đổi phí đẩy tin Vàng 30.000 → 35.000: thao tác đẩy tin ngay sau đó trừ 35.000; lịch sử còn dòng 30.000 với `active_to`.
  - Không bao giờ có hai mức đang hiệu lực cho cùng hành động/cấp VIP (index unique của DB).
  - Đổi trọng số 3 tháng của gói Vàng 95% → 90%: giá 3 tháng hiển thị 2.700.000, đơn mua cũ giữ giá cũ.
  - Có test cho đổi phí (đóng dòng cũ, mở dòng mới, đồng thời), tính giá theo trọng số và làm tròn.
- **Ghi chú / câu hỏi mở:** A4 (hẹn ngày hiệu lực), A5 (đã chốt: giá mới áp dụng ngay), A6 (sản phẩm store). Ánh xạ sản phẩm Apple/Google (`store_products`) **chưa làm ở đợt này** vì app làm sau (T36) (Đề xuất, A6).

---

### UC-ADMIN-05: Dashboard

- **Actor:** Quản trị viên (ADMIN). Kiểm duyệt viên xem phần không có tiền (Đề xuất, A7).
- **Nền tảng:** Web (`/admin`, trang đầu tiên sau khi vào quản trị, thay cho chuyển hướng hiện tại).
- **Tiền điều kiện:** Đã đăng nhập, có vai trò.
- **Luồng chính:**
  1. Chọn khoảng thời gian: hôm nay, 7 ngày, 30 ngày, tháng này, tháng trước, tuỳ chọn (theo ngày giờ Việt Nam).
  2. Thẻ số liệu, mỗi thẻ có giá trị kỳ trước để so sánh:
     - **Người dùng:** đăng ký mới, đang hoạt động (đăng nhập trong kỳ), tổng.
     - **Tin đăng:** tin mới đăng, tin đang hiển thị, tin hết hạn trong kỳ; theo cấp VIP.
     - **Doanh thu** (Đề xuất, A8): *tiền nạp* (PayOS đã thanh toán, sau này cả Apple/Google) và *doanh thu sử dụng* (tiền trừ từ số dư MAIN cho đăng tin, gói, đẩy tin...; không tính PROMO). Chia theo kênh và theo loại phí.
     - **Mẫu nhà:** chờ duyệt, báo cáo đang mở (link sang hàng chờ), lượt tải, lượt bấm nội thất.
  3. Biểu đồ theo ngày: người dùng mới, tin mới, tiền nạp.
  4. Khối "Cần xử lý": mẫu chờ duyệt, báo cáo mở, ví bị khoá, job lỗi gần nhất (`job_runs`).
- **Luồng phụ / lỗi:** Khoảng thời gian quá 366 ngày: từ chối.
- **Quy tắc nghiệp vụ:** Số liệu tính ở backend từ dữ liệu gốc (`users`, `posts`, `payment_orders`, `wallet_entries`, `designs`, `design_downloads`, `affiliate_clicks`), không tự cộng ở web. Ngày cắt theo `Asia/Ho_Chi_Minh`.
- **Hậu điều kiện:** Không thay đổi dữ liệu (chỉ đọc, không ghi nhật ký).
- **Dữ liệu / API:** `GET /admin/dashboard?from=&to=` (thẻ số liệu), `GET /admin/dashboard/series?metric=&from=&to=` (theo ngày). Có thể cache 5 phút.
- **Tiêu chí nghiệm thu:**
  - Nạp 100.000 qua PayOS hôm nay: thẻ tiền nạp hôm nay tăng 100.000; đăng tin trừ ví 50.000: doanh thu sử dụng tăng 50.000; dùng PROMO thì không tăng.
  - Số liệu khớp với truy vấn đối chiếu trực tiếp trên DB (test e2e với dữ liệu mẫu).
  - Trang tải dưới 2 giây với 100.000 tin và 1 triệu bút toán (index theo `created_at`).
- **Ghi chú / câu hỏi mở:** A8 (định nghĩa doanh thu), A7 (kiểm duyệt viên có thấy tiền không).

---

### UC-ADMIN-06: Quản lý nội dung SEO

- **Actor:** Quản trị viên (ADMIN).
- **Nền tảng:** Web (`/admin/seo`).
- **Tiền điều kiện:** Trang đích là trang công khai đang tồn tại (trang danh sách tin theo loại/tỉnh/phường, trang danh sách mẫu nhà).
- **Kích hoạt:** Viết mô tả riêng cho trang quan trọng để tăng chất lượng nội dung (tránh trang chỉ có danh sách).
- **Luồng chính:**
  1. Danh sách trang đã có nội dung riêng (đường dẫn, tiêu đề, người sửa cuối, ngày sửa), tìm theo đường dẫn.
  2. Thêm/sửa nội dung cho một đường dẫn: nhập URL (ví dụ `/mua-ban-nha-rieng-ha-noi`), backend kiểm tra URL là trang danh sách hợp lệ (dùng cùng bộ phân giải `/seo/resolve`). Các trường:
     - Tiêu đề trang (`meta_title`, tối đa 70 ký tự, để trống thì dùng tiêu đề sinh tự động).
     - Mô tả (`meta_description`, tối đa 160 ký tự, để trống thì dùng mô tả tự động).
     - Đoạn giới thiệu (`intro`, Markdown giới hạn: đoạn, tiêu đề cấp 2–3, danh sách, đậm/nghiêng, link nội bộ; không HTML thô).
  3. Xem trước: kết quả trên Google (tiêu đề, URL, mô tả) và đoạn giới thiệu đã render.
  4. Lưu: trang công khai dùng nội dung mới; web làm mới cache của trang đó.
  5. Xoá nội dung riêng: trang quay về nội dung tự động.
  6. **Chuyển hướng** (`seo_redirects`, Đề xuất, A9): xem, thêm, sửa, xoá chuyển hướng 301/308 và đánh dấu 410; xem số lượt khớp.
- **Luồng phụ / lỗi:**
  - A1. URL không phải trang danh sách hợp lệ: từ chối `422`.
  - A2. Markdown chứa HTML hoặc link `javascript:`: loại bỏ khi render (render phía server bằng thư viện có whitelist).
  - A3. Chuyển hướng tạo vòng lặp (A → B → A) hoặc trỏ vào chính nó: từ chối.
- **Quy tắc nghiệp vụ:** `seo.md` (metadata, canonical). Trang ít tin (T40) vẫn `noindex` dù có đoạn giới thiệu.
- **Hậu điều kiện:** `admin_audit_logs`: `SEO_CONTENT_UPSERT`, `SEO_CONTENT_DELETE`, `SEO_REDIRECT_*`.
- **Dữ liệu / API:** `seo_page_contents` (đã có bảng, chưa dùng), `seo_redirects`. `GET /admin/seo/pages`, `PUT /admin/seo/pages` (body có `path`), `DELETE /admin/seo/pages?path=`, `GET/POST/PATCH/DELETE /admin/seo/redirects`. API công khai: `/seo/resolve` trả thêm `content` (title, description, intro) để trang dùng.
- **Tiêu chí nghiệm thu:**
  - Lưu tiêu đề riêng cho `/mua-ban-nha-rieng-ha-noi`: thẻ `<title>` và `og:title` của trang đổi trong vòng 1 phút; đoạn giới thiệu hiện trên trang (Đề xuất, A10: dưới danh sách tin).
  - Markdown có `<script>` không chạy, không xuất hiện trong HTML.
  - Thêm chuyển hướng `/cu` → `/moi`: truy cập `/cu` trả 301 tới `/moi`.
- **Ghi chú / câu hỏi mở:** A9 (có quản lý chuyển hướng không), A10 (vị trí đoạn giới thiệu), A11 ("banner" trong dàn ý là gì).

---

### UC-ADMIN-07: Phân quyền nhân viên

- **Actor:** Quản trị viên (ADMIN).
- **Nền tảng:** Web (`/admin/nhan-vien`, và khối vai trò trong trang chi tiết người dùng của UC-ADMIN-01).
- **Tiền điều kiện:** Người được gán quyền đã có tài khoản (đã đăng nhập ít nhất một lần).
- **Kích hoạt:** Thêm/bớt nhân viên, gán quyền nhà thiết kế (thay cho lệnh `pnpm role:grant`).
- **Luồng chính:**
  1. Danh sách người có vai trò: tên, email, vai trò, người gán, ngày gán.
  2. Gán vai trò: tìm người dùng theo email (email tài khoản hoặc email phương thức đăng nhập, như `role:grant`), chọn vai trò (ADMIN, MODERATOR, DESIGNER), lý do → xác nhận.
  3. Gỡ vai trò: lý do → xác nhận. Có hiệu lực ngay ở request tiếp theo (T54).
  4. **Nhật ký quản trị** (`/admin/nhat-ky`): xem `admin_audit_logs`, lọc theo người làm, hành động, đối tượng, khoảng thời gian; xem dữ liệu trước/sau.
- **Bảng quyền (Đề xuất, A7):**

| Chức năng | ADMIN | MODERATOR |
|---|---|---|
| Duyệt / từ chối / gỡ mẫu nhà, xử lý báo cáo | ✔ | ✔ |
| Xem người dùng, khoá / mở khoá | ✔ | ✔ (không khoá được nhân viên) |
| Điều chỉnh số dư, mở khoá ví | ✔ | — |
| Biểu phí, gói | ✔ | — |
| Dashboard | ✔ đủ | ✔ không có số tiền |
| Nội dung SEO, ảnh hero, danh mục, sản phẩm nội thất | ✔ | ✔ (Đề xuất: nội dung, không đụng tiền) |
| Phân quyền, nhật ký quản trị | ✔ | — |

- **Luồng phụ / lỗi:**
  - A1. Gỡ quyền ADMIN của quản trị viên cuối cùng: từ chối `409`.
  - A2. Tự gỡ quyền ADMIN của chính mình: từ chối (nhờ ADMIN khác).
  - A3. Gán vai trò đã có: trả thành công, không ghi trùng.
  - A4. Gán cho tài khoản bị khoá hoặc đã xoá: từ chối.
  - A5. Gỡ DESIGNER của người đang có mẫu: mẫu vẫn hiển thị, người đó không sửa/đăng thêm được (Đề xuất).
- **Quy tắc nghiệp vụ:** T54, T55. Mỗi endpoint quản trị khai báo vai trò theo bảng quyền; web chỉ ẩn/hiện menu theo `roles`.
- **Hậu điều kiện:** `admin_audit_logs`: `ROLE_GRANT`, `ROLE_REVOKE`.
- **Dữ liệu / API:** `user_roles`, `admin_audit_logs`. `GET /admin/staff`, `POST /admin/users/{id}/roles`, `DELETE /admin/users/{id}/roles/{role}`, `GET /admin/audit-logs`. `RolesService` dùng chung với lệnh `role:grant` (không lặp logic).
- **Tiêu chí nghiệm thu:**
  - Gán MODERATOR: người đó thấy menu quản trị tương ứng sau khi tải lại; gọi API điều chỉnh số dư bị 403.
  - Không thể để hệ thống còn 0 ADMIN.
  - Test quyền cho từng nhóm endpoint quản trị (ADMIN được, MODERATOR theo bảng, người thường 403).
- **Ghi chú / câu hỏi mở:** A7 (bảng quyền), A12 (xác thực hai lớp cho quản trị, `security.md` khuyến nghị).

---

### UC-ADMIN-08: Quản lý danh mục

- **Actor:** Quản trị viên (ADMIN).
- **Nền tảng:** Web (`/admin/danh-muc`).
- **Phạm vi:** kiểu nhà (`design_house_types`), phong cách thiết kế (`design_styles`), loại nội thất (`furniture_categories`) theo D3. Loại BĐS (`property_types`): thêm, sửa nhãn, thứ tự, bật/tắt; slug kiểm tra trùng với toàn bộ bảng tra URL trước khi lưu (Đề xuất, A13). Tỉnh/phường, cấp VIP: không sửa trên giao diện.
- **Luồng chính:**
  1. Chọn danh mục → danh sách mục: nhãn, mã, slug (nếu có), số đối tượng đang dùng (mẫu, sản phẩm, tin), bật/tắt.
  2. Thêm mục: nhãn; mã và slug sinh từ nhãn (bỏ dấu, nối gạch), sửa được trước khi lưu; kiểm tra trùng.
  3. Sửa nhãn. **Slug không đổi sau khi tạo** vì nằm trong URL công khai (`/mau-{kiểu nhà}`, `/mau-nha-{phong cách}`) (Đề xuất, A13).
  4. Sắp xếp bằng kéo thả hoặc nút lên/xuống; lưu cả danh sách thứ tự một lần.
  5. Tắt mục: mục không hiện trong bộ lọc và form chọn mới; đối tượng đang dùng giữ nguyên. Trang danh sách công khai của mục đã tắt (Đề xuất): vẫn hiển thị nếu còn mẫu, bỏ khỏi menu lọc và sitemap.
- **Luồng phụ / lỗi:**
  - A1. Xoá: không có nút xoá cho mục đang được dùng; mục chưa từng dùng (0 đối tượng) được xoá (Đề xuất).
  - A2. Slug trùng với slug khác hoặc với đường dẫn tĩnh của web (`STATIC_SEGMENTS`) hay mẫu URL khác: từ chối `409`.
- **Quy tắc nghiệp vụ:** D3; T19, T53 (URL); danh mục do backend cấp, client không khai báo lại.
- **Hậu điều kiện:** `admin_audit_logs`: `CATALOG_CREATE`, `CATALOG_UPDATE`, `CATALOG_REORDER`, `CATALOG_TOGGLE`. Web làm mới tag `catalog`, `designs`, `seo-resolve`.
- **Dữ liệu / API:** `GET /admin/catalogs/{kind}`, `POST /admin/catalogs/{kind}`, `PATCH /admin/catalogs/{kind}/{code}`, `PUT /admin/catalogs/{kind}/order`, `DELETE /admin/catalogs/{kind}/{code}` (`kind`: `house-types`, `design-styles`, `furniture-categories`, `property-types`).
- **Tiêu chí nghiệm thu:**
  - Thêm phong cách "Wabi-sabi": có trong form mẫu nhà và bộ lọc, trang `/mau-nha-wabi-sabi` phân giải được.
  - Tắt kiểu nhà đang có mẫu: không còn trong form chọn, mẫu cũ vẫn hiển thị đúng nhãn.
  - Đổi thứ tự hiện đúng ở bộ lọc công khai sau khi làm mới cache.

---

### UC-ADMIN-09: Quản lý ảnh nền hero trang chủ

- **Actor:** Quản trị viên (ADMIN).
- **Nền tảng:** Web (`/admin/anh-nen`).
- **Tiền điều kiện:** Đã có bảng `hero_slides`, `GET /hero-slides`, slideshow trên trang chủ (T38).
- **Luồng chính:**
  1. Danh sách ảnh: ảnh thu nhỏ, chữ thay thế, nguồn/tác giả, link, thứ tự, bật/tắt. Ghi chú: trang chủ hiện tối đa 10 ảnh đang bật theo thứ tự.
  2. Thêm ảnh: tải lên (bucket công khai, qua luồng upload hiện có, thêm mục đích `HERO_SLIDE`) hoặc dán đường dẫn `https://`; chữ thay thế (bắt buộc), chú thích, nguồn/tác giả, link tuỳ chọn; xác nhận đã có quyền sử dụng thương mại.
  3. Sửa các trường trên, đổi ảnh.
  4. Sắp xếp (kéo thả / lên xuống), bật/tắt.
  5. Xoá ảnh (xoá hẳn dòng; file ảnh giữ lại trong kho lưu trữ, không xoá tự động).
- **Luồng phụ / lỗi:**
  - A1. Ảnh tải lên hẹp hơn 1280 px: từ chối; 1280–1919 px: cảnh báo nhưng cho lưu (Đề xuất). Ảnh dọc (cao > rộng): cảnh báo.
  - A2. Bật ảnh thứ 11: cho bật, nhưng hiện cảnh báo chỉ 10 ảnh đầu được dùng (Đề xuất).
  - A3. Đường dẫn ngoài không phải `https://` hoặc link không phải `https://` / đường dẫn nội bộ: từ chối.
- **Quy tắc nghiệp vụ:** T38. Ảnh dùng trên trang chủ phải có quyền thương mại; nguồn/tác giả ghi ở `credit`.
- **Hậu điều kiện:** `admin_audit_logs`: `HERO_CREATE`, `HERO_UPDATE`, `HERO_DELETE`, `HERO_REORDER`. Web làm mới tag `hero-slides`.
- **Dữ liệu / API:** `hero_slides`, `uploads`. `GET /admin/hero-slides`, `POST /admin/hero-slides`, `PATCH /admin/hero-slides/{id}`, `PUT /admin/hero-slides/order`, `DELETE /admin/hero-slides/{id}`.
- **Tiêu chí nghiệm thu:**
  - Thêm ảnh mới, bật, đưa lên đầu: trang chủ hiện ảnh đó đầu tiên trong vòng 1 phút.
  - Thiếu chữ thay thế không lưu được.
  - Tắt hết ảnh: trang chủ vẫn hiển thị (nền màu đặc), không lỗi.

---

## Câu hỏi mở (A1–A13): đã chốt 2026-12-08

Chủ dự án đồng ý toàn bộ đề xuất bên dưới (A5 chọn "giá mới ngay"); cột Đề xuất là quyết định.

| # | Câu hỏi | Đề xuất | Ảnh hưởng |
|---|---|---|---|
| A1 | Khi khoá tài khoản, tin đăng / mẫu nhà / landing page của người đó còn hiển thị không? | Ẩn khỏi trang công khai trong lúc khoá (trả 404 như tin ẩn), hiện lại khi mở khoá; không đổi trạng thái từng tin | ADMIN-01, POST, DESIGN, SEO |
| A2 | Điều chỉnh số dư có giới hạn không? Có được làm số dư âm? | Không làm âm; không giới hạn số tiền ở MVP (có nhật ký); sau này thêm duyệt hai người nếu cần | ADMIN-01, WALLET |
| A3 | Gộp hai tài khoản trùng email (UC-AUTH-05 nhắc "quy trình hỗ trợ của quản trị viên") có làm đợt này không? | Hoãn sang P2; đợt này chỉ xem được hai tài khoản trùng email | ADMIN-01, AUTH-05 |
| A4 | Đổi phí có hiệu lực ngay hay hẹn ngày? | Có hiệu lực ngay; hẹn ngày để sau | ADMIN-02 |
| A5 | Gói tự gia hạn khi đổi giá hoặc tắt gói? | **Đã chốt (2026-12-08): giá mới áp dụng ngay từ kỳ gia hạn kế tiếp**, không giữ giá cũ, không báo trước (giữ đúng code hiện tại, T48). Web: job `packages.renew-subscriptions` (10 phút) trừ ví khi hết kỳ; gói hoặc kỳ hạn bị tắt thì gói tự gia hạn dừng (`EXPIRED`). App: store tự gia hạn theo giá store, không theo trọng số | ADMIN-02, PACKAGE-03 |
| A6 | Ánh xạ sản phẩm Apple/Google có làm đợt này không? | Hoãn tới khi làm app (T36) | ADMIN-02 |
| A7 | Kiểm duyệt viên được làm gì? | Theo bảng quyền ở UC-ADMIN-07 | ADMIN-01, 05, 06, 07, 08, 09 |
| A8 | "Doanh thu" trên dashboard tính thế nào? | Hiện cả hai: tiền nạp (tiền thật vào) và doanh thu sử dụng (tiêu từ MAIN, không tính PROMO) | ADMIN-05 |
| A9 | Có quản lý chuyển hướng 301/410 trên giao diện không? | Có, đơn giản (danh sách, thêm, sửa, xoá) | ADMIN-06, SEO-04 |
| A10 | Đoạn giới thiệu SEO đặt ở đâu trên trang danh sách? | Dưới danh sách tin, chỉ ở trang 1 (người dùng thấy tin trước) | ADMIN-06 |
| A11 | "Banner" trong dàn ý UC-ADMIN-06 là gì? | Bỏ: ảnh trang chủ đã có ở UC-ADMIN-09; banner quảng cáo để sau nếu cần | ADMIN-06 |
| A12 | Bắt buộc xác thực hai lớp cho tài khoản quản trị? | Chưa làm ở đợt này (đăng nhập qua Google/Facebook/Apple đã có 2FA của nhà cung cấp); ghi Hoãn | ADMIN-07, security |
| A13 | Danh mục: cho thêm loại BĐS mới? Cho đổi slug? | Cho thêm loại BĐS (form, bộ lọc, trang danh sách đều đọc từ danh mục, không có mã loại viết cứng). Điều kiện: backend dựng thử bảng tra URL (T19) trước khi lưu, slug trùng thì từ chối; lưu xong nạp lại danh mục ngay (hiện tự nạp sau 10 phút). Slug cố định sau khi tạo | ADMIN-08, T19 |
