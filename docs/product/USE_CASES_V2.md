# Nhà Đẹp Quá v2: Use Case nền tảng mới (Web + iOS + Android)

> **Trạng thái:** DÀN Ý (v0.1, 2026-11-25). Sẽ hoàn thiện dần qua trao đổi.
> **Tài liệu liên quan (nằm ngoài repo, thư mục `/home/luatvc/nhadepqua/`):** `PROJECT_CONTEXT.md` (hệ thống cũ), `USE_CASES.md` (use case hệ thống cũ + việc cần làm SEO). Trong repo: `../decisions.md`, `../architecture.md`, `../database/`, `../conventions/`.
> **Quy ước:**
> - Mã `UC-<module>-<số>`, ví dụ `UC-POST-03`.
> - Cột **Nguồn**: `Kế thừa` = giữ nghiệp vụ của bản cũ (đã sửa lỗi) · `Thay đổi` = có từ bản cũ nhưng đổi cách làm · `Mới` = chưa có ở bản cũ.
> - Cột **Nền tảng**: `W` = Web · `A` = App (iOS + Android) · `iOS` / `And` khi chỉ một bên · `—` = không hỗ trợ.
> - Cột **Ưu tiên**: `MVP` = bắt buộc cho bản phát hành đầu · `P2` = ngay sau MVP · `P3` = sau này.
> - Cột **Trạng thái**: `Dàn ý` → `Đang bàn` → `Đã chốt`.

---

## 0. Phạm vi & mục tiêu

- [v] tăng traffic SEO, thêm tính năng cho phép đăng thiết kế nhà bao gồm các bản vẽ và bản đồ hoạ, thêm tính năng affilate shopee gắn với bản đồ hoạ thiết kế nhà, người dùng xem thiết kế 3D, click vào đồ đạc có thể mua được hàng trên shopee
- [v] Đối tượng người dùng: cá nhân đăng tin, môi giới, chủ đầu tư/sàn dự án, người tìm mua nhà, người tìm thuê thiết kế nhà, kiến trúc sư
- [V] Ngôn ngữ: chỉ tiếng Việt?
- [V] Giữ domain
- [V] Không cần chuyển dữ liệu (user, tin, ví, gói) từ hệ thống cũ.
- [V] Phạm vi app: app đầy đủ như web?
- [V] Có trang cho quản trị viên
- [V] tôi ưu để deploy frontend lên Vercel
- [V] đơn giản hoá cách đăng tin và tìm kiếm bài đăng của người dùng, sử dụng AI agent
---

## 1. Tác nhân (Actors)

| Tác nhân | Mô tả | Ghi chú |
|---|---|---|
| Khách | Chưa đăng nhập: xem, tìm kiếm | Web + App |
| Thành viên | Đã đăng nhập: đăng tin, quản lý, thanh toán, tìm kiếm | |
| Môi giới / Doanh nghiệp | Thành viên có hồ sơ xác thực, trang riêng | Mới (cần bàn) |
| Kiểm duyệt viên | Duyệt tin, xử lý báo cáo vi phạm | Mới |
| Quản trị viên | Cấu hình gói, phí, người dùng, báo cáo | Mới (bản cũ chưa có) |
| Nhà thiết kế | Thành viên đã được duyệt: đăng mẫu thiết kế nhà (bản vẽ, ảnh render, mô hình 3D), gắn nội thất. Chủ dự án là nhà thiết kế đầu tiên | Mới (module DESIGN) |
| Cổng thanh toán | PayOS (web), Apple App Store, Google Play | |
| Hệ thống | Job định kỳ, gửi thông báo | |
| Bot tìm kiếm | Google, Bing, ... | Chỉ Web |

---

## 2. Danh sách use case theo module

### 2.1 AUTH: Tài khoản & xác thực

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-AUTH-01 | Đăng nhập Google: xác minh id_token của Google **một lần** khi đăng nhập, sau đó backend cấp JWT nội bộ (access + refresh token). Mọi request sau đó chỉ gửi JWT nội bộ, không gửi token Google và không gọi ra Google | W, A | Thay đổi | MVP | Dàn ý |
| UC-AUTH-02 | Đăng nhập Facebook: xác minh access token của Facebook **một lần** khi đăng nhập (kiểm tra qua `debug_token` và lấy hồ sơ), sau đó cấp JWT nội bộ như UC-AUTH-01. Không lưu hoặc làm mới token Facebook trừ khi có tính năng cần gọi Facebook API. Xử lý trường hợp người dùng không cấp quyền email | W, A | Thay đổi | MVP | Dàn ý |
| UC-AUTH-03 | Đăng nhập Apple (Sign in with Apple). Lưu `sub` và email (nếu có) ngay lần đăng nhập đầu, vì Apple chỉ gửi email và tên một lần. Email có thể là email relay (`@privaterelay.appleid.com`), không dùng để gộp tài khoản. Không tự gộp theo email; gộp theo quy tắc ở UC-AUTH-05. Lưu refresh token của Apple để thu hồi khi xoá tài khoản (UC-AUTH-08). Android đăng nhập Apple qua luồng web. Cần kiểm tra `sub` của web (Services ID) và iOS (bundle ID) có giống nhau không | W, iOS, And (web flow) | Mới (Apple yêu cầu khi app có đăng nhập mạng xã hội) | MVP | Dàn ý |
| UC-AUTH-05 | **(Đã chốt, Q16: phương án C; web và iOS dùng chung một tài khoản.)** Liên kết nhiều phương thức đăng nhập vào 1 tài khoản. Định danh bằng bảng `auth_identities(provider, provider_user_id, user_id)`, unique theo `(provider, provider_user_id)`; một người dùng có nhiều dòng (Google, Facebook, Apple, SĐT). Gộp tài khoản theo **phương án C (có xác nhận)**: khi email trùng với tài khoản đã có, hệ thống không tự gộp mà yêu cầu người dùng đăng nhập bằng phương thức cũ rồi bấm "liên kết". Không tự gộp theo email relay của Apple. Tài khoản đã trùng từ trước (cùng email, tạo riêng) xử lý qua quy trình hỗ trợ của quản trị viên (UC-ADMIN-01) | W, A | Mới | MVP (đề xuất nâng từ P2, vì Apple là bắt buộc) | Đã chốt (Q16) |
| UC-AUTH-06 | Làm mới phiên (access + refresh token) | W, A | Thay đổi | MVP | Dàn ý |
| UC-AUTH-07 | Đăng xuất (một / tất cả thiết bị) | W, A | Thay đổi | MVP | Dàn ý |
| UC-AUTH-08 | Xoá tài khoản. Khi người dùng đăng nhập bằng Apple, gọi API thu hồi token của Apple bằng refresh token đã lưu ở UC-AUTH-03. Xoá hoặc ẩn danh dữ liệu cá nhân theo chính sách, xoá các dòng `auth_identities` | W, A | Mới (Apple bắt buộc có trong app) | MVP | Dàn ý |

### 2.2 PROFILE: Hồ sơ người dùng

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-PROFILE-01 | Xem / cập nhật hồ sơ, ảnh đại diện | W, A | Kế thừa | MVP | Dàn ý |
| UC-PROFILE-03 | Hồ sơ môi giới chuyên nghiệp / doanh nghiệp (xác thực giấy tờ, huy hiệu). **Có landing page riêng** của môi giới hoặc doanh nghiệp, tạo bằng trình thiết kế landing page (UC-PROJECT-02, chỉ web) (Q8) | W, A | Mới | P3 (landing page riêng: MVP, cần chốt) | Đã chốt (Q8) |
| UC-PROFILE-04 | Trang công khai của người đăng (danh sách tin của họ) | W, A | Mới | P2 | Dàn ý |
| UC-PROFILE-05 | Cài đặt thông báo | W, A | Mới | P2 | Dàn ý |

### 2.3 SEARCH: Tìm kiếm & duyệt

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-SEARCH-01 | Trang chủ (tin nổi bật, tỉnh/thành, dự án). Form tìm kiếm: mua bán/cho thuê, loại, tỉnh, **phường/xã** (tải theo tỉnh qua `/api/catalog/provinces/{code}/wards` của web), từ khoá; dẫn tới URL phẳng | W, A | Thay đổi (web render phía server) | MVP | Đã làm trên web (trừ khối dự án) |
| UC-SEARCH-02 | Tìm kiếm + bộ lọc nâng cao (giá, diện tích, loại, tỉnh, phường, phòng ngủ, hướng...). Bộ lọc là đường tìm kiếm chính. Cải thiện tiếng Việt: tìm không dấu, từ đồng nghĩa, chịu lỗi chính tả. Dùng FULLTEXT của MariaDB ở MVP; nếu không đủ, chuyển sang Meilisearch hoặc Elasticsearch (quyết định ở Q17) | W, A | Kế thừa + cải thiện | MVP | Dàn ý |
| UC-SEARCH-03 | Trang danh sách theo URL SEO (tỉnh / phường / loại). Trang cấp tỉnh có khối "Theo phường / xã": link tới các phường có tin kèm số tin (`GET /posts/ward-counts`), 30 phường đầu hiện sẵn, còn lại gập trong `<details>` | W | Kế thừa + sửa SEO | MVP | Đã làm |
| UC-SEARCH-04 | Tìm kiếm trên bản đồ / tin gần tôi | W, A | Mới | P2 | Dàn ý |
| UC-SEARCH-05 | Gợi ý từ khoá, lịch sử tìm kiếm | W, A | Mới | P2 | Dàn ý |
| UC-SEARCH-06 | Lưu bộ lọc + nhận cảnh báo khi có tin mới | W, A | Mới | P2 | Dàn ý |
| UC-SEARCH-07 | Tìm bằng mô tả tự nhiên (AI hỗ trợ, không phải chat). Người dùng gõ câu mô tả, AI chuyển thành bộ lọc có cấu trúc và hiển thị dưới dạng chip có thể sửa, rồi chạy tìm kiếm bình thường. Kết quả luôn có URL và được index. Ràng buộc: chỉ dùng mã tỉnh, phường, loại BĐS có trong danh mục; giới hạn số lần gọi mỗi người dùng; cache câu phổ biến; hiển thị bộ lọc đã áp dụng để người dùng kiểm tra | W, A | Mới | P2 | Đề xuất (chờ chốt) |
| UC-SEARCH-08 | Chat agent tìm kiếm nhiều lượt (hỏi thêm, so sánh, gợi ý tin). Chỉ làm khi số liệu từ UC-SEARCH-07 cho thấy nhu cầu. Không dùng thay thế trang SEO | W, A | Mới | P3 | Đề xuất (chờ chốt) |

### 2.4 LISTING: Xem tin & liên hệ

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-LISTING-01 | Xem chi tiết tin (ảnh, thông tin, bản đồ, người đăng) | W, A | Kế thừa | MVP | Dàn ý |
| UC-LISTING-02 | Liên hệ người đăng (gọi, Zalo, nhắn tin) | W, A | Kế thừa | MVP | Dàn ý |
| UC-LISTING-03 | Chia sẻ tin (link, mạng xã hội; deep link mở app) | W, A | Mới | MVP | Dàn ý |
| UC-LISTING-04 | Lưu / bỏ lưu tin yêu thích | W, A | Kế thừa | MVP | Dàn ý |
| UC-LISTING-05 | Báo cáo tin vi phạm / sai thông tin | W, A | Mới | P2 | Dàn ý |
| UC-LISTING-06 | So sánh tin | W | Mới | P3 | Dàn ý |
| UC-LISTING-07 | Tin tương tự / gợi ý | W, A | Mới | P2 | Dàn ý |

### 2.5 POST: Đăng & quản lý tin

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-POST-01 | Đăng tin mới (nháp / gửi đăng) | W, A | Thay đổi (1 form dùng chung, chụp ảnh trực tiếp trên app) | MVP | Dàn ý |
| UC-POST-02 | Sửa tin | W, A | Kế thừa + kiểm tra chủ sở hữu | MVP | Dàn ý |
| UC-POST-03 | Danh sách tin của tôi (lọc theo trạng thái) | W, A | Kế thừa | MVP | Dàn ý |
| UC-POST-04 | Ẩn / hiện / xoá tin | W, A | Kế thừa + sửa lỗi thu phí | MVP | Dàn ý |
| UC-POST-05 | Đẩy tin (reup) | W, A | Kế thừa | MVP | Dàn ý |
| UC-POST-06 | Gia hạn tin | W, A | Kế thừa | MVP | Dàn ý |
| UC-POST-07 | Nâng / hạ cấp VIP | W, A | Kế thừa | MVP | Dàn ý |
| UC-POST-08 | Hẹn giờ đẩy tin tự động | W, A | Mới | P3 | Dàn ý |
| UC-POST-09 | Thống kê tin (lượt xem, lượt bấm gọi, lượt lưu) | W, A | Mới | P2 | Dàn ý |

### 2.6 PROJECT: Dự án / landing page

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-PROJECT-01 | Tìm kiếm, xem dự án | W, A | Kế thừa | MVP | Đã làm (web, đợt 5) |
| UC-PROJECT-02 | Thiết kế landing page dự án bằng trình thiết kế. **Chỉ trên web desktop** (Q7). App chỉ xem landing page, không có trình thiết kế | W (desktop) | Kế thừa | MVP | Đã chốt (Q7) |
| UC-PROJECT-03 | Xuất bản / gia hạn / xoá landing page (trừ số dư ví, Q3). Phí gia hạn = trọng số × phí xuất bản (mặc định 100%, quản trị viên chỉnh). Trên app: xuất bản, gia hạn, xoá được; chỉnh sửa nội dung chỉ trên web (Q22) | W, A | Kế thừa | MVP | Đã chốt (Q22) |
| UC-PROJECT-04 | Thu thập khách quan tâm (form đăng ký tư vấn tích hợp sẵn thay cho Google Form) | W, A | Mới | MVP (L4) | Đã làm (web, đợt 5) |

### 2.7 WALLET: Ví & thanh toán

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-WALLET-01 | Xem số dư (ví chính, ví khuyến mãi) | W, A | Kế thừa | MVP | Dàn ý |
| UC-WALLET-02 | Nạp tiền qua PayOS (VietQR) | W | Kế thừa + sửa webhook | MVP | Dàn ý |
| UC-WALLET-03 | Nạp tiền bằng In-App Purchase (iOS). Ghi vào **cùng ví** với PayOS. Mỗi gói nạp là một sản phẩm store, map sang số tiền ví. Số tiền ví bằng mệnh giá tiêu chuẩn, không cộng thêm phí store. Ghi `transactionId` của Apple để chống cộng trùng | iOS | Mới | MVP | Đã chốt (Q2) |
| UC-WALLET-04 | Nạp tiền bằng Google Play Billing (Android). Cùng ví, cùng cơ chế chống trùng bằng `purchaseToken` | And | Mới | MVP | Đã chốt (Q2) |
| UC-WALLET-05 | Lịch sử giao dịch ví (nạp, trừ phí, hoàn). Mỗi bút toán ghi **kênh nguồn**: `PAYOS`, `APPLE_IAP`, `GOOGLE_PLAY`, `PROMO`, `ADMIN_ADJUST`. Web và app đọc cùng một lịch sử | W, A | Mới | MVP | Đã chốt (Q2) |
| UC-WALLET-06 | **Không hoàn tiền nạp ví** (quyết định 2026-11-28). Phân biệt 3 trường hợp: (1) **Lỗi hệ thống** (đã thanh toán nhưng chưa cộng ví): hệ thống tự đối soát và cộng bù, không yêu cầu người dùng khiếu nại. (2) **Hoàn từ store** (Apple/Google tự duyệt khi người dùng xin hoàn): hệ thống nhận thông báo webhook, trừ phần số dư còn lại; nếu đã tiêu thì số dư âm và **chặn đăng tin / mua mới** cho đến khi nạp bù. (3) **Chargeback** từ ngân hàng: tương tự (2), khoá tài khoản để quản trị viên xem xét. Điều khoản "không hoàn" hiển thị trước khi mua. Cần người phụ trách pháp lý xác nhận với Luật Bảo vệ quyền lợi người tiêu dùng | Hệ thống | Mới | MVP | Đã chốt (Q18) |
| UC-WALLET-07 | Xuất hoá đơn (VAT) | W | Mới | P3 | Dàn ý |

### 2.8 PACKAGE: Gói dịch vụ

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-PACKAGE-01 | Xem danh sách gói | W, A | Kế thừa | MVP | Dàn ý |
| UC-PACKAGE-02 | Mua gói một lần (Q9), kỳ hạn 1/3/6 tháng. Giá = giá 1 tháng × số tháng × trọng số (D6). **Lượt cấp theo từng tháng** (D5): mua 6 tháng = 6 kỳ, mỗi kỳ đủ lượt của gói. Web: trừ số dư ví. App: qua IAP (iOS) / Play Billing (Android), gói là sản phẩm tiêu hao có hạn do server quản lý | W, A | Thay đổi | MVP | Đã chốt (Q9) |
| UC-PACKAGE-03 | Gói đăng ký tự gia hạn hằng tháng (Q9). Giá mỗi kỳ = giá 1 tháng × trọng số (mặc định 100%, quản trị viên chỉnh, D6). App: gói tự gia hạn qua subscription của store, huỷ trong cài đặt store, server nhận webhook để cập nhật. Web: tự gia hạn bằng cách trừ số dư ví mỗi kỳ; nếu không đủ số dư thì gói ngừng và gửi thông báo. Web dùng trừ ví mỗi kỳ (T48) | W, A | Mới | MVP | Đã chốt (Q9); web làm xong đợt 3 |
| UC-PACKAGE-04 | Gói miễn phí hằng tháng | Hệ thống | Kế thừa | MVP | Dàn ý |
| UC-PACKAGE-05 | Mã khuyến mãi / voucher | W | Mới | P3 | Dàn ý |

### 2.9 NOTIFY: Thông báo

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-NOTIFY-01 | Push notification (FCM / APNs) | A | Mới | MVP | Dàn ý |
| UC-NOTIFY-02 | Email / Zalo ZNS | W, A | Mới | P2 | Dàn ý |
| UC-NOTIFY-03 | Trung tâm thông báo trong app/web | W, A | Mới | P2 | Dàn ý |
| UC-NOTIFY-04 | Các sự kiện thông báo: tin sắp hết hạn, đã hết hạn, nạp tiền thành công, tin bị từ chối, có tin mới theo bộ lọc đã lưu | Hệ thống | Mới | MVP | Dàn ý |

### 2.12 ADMIN: Quản trị

Mô tả chi tiết UC-ADMIN-01, 02, 05, 06, 07, 08, 09 (đợt 6) và câu hỏi mở A1–A13: [`ADMIN_USE_CASES.md`](ADMIN_USE_CASES.md).

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-ADMIN-01 | Quản lý người dùng (khoá, mở, điều chỉnh số dư có ghi lý do) | W | Mới | MVP | Đã làm (đợt 6) |
| UC-ADMIN-02 | Cấu hình gói, biểu phí, sản phẩm store trên giao diện. Giá ban đầu giữ nguyên hệ thống cũ (D1). Đổi phí = đóng mức cũ, thêm mức mới (giữ lịch sử giá); thêm/sửa gói, giá gốc 1 tháng, số lượt mỗi tháng theo cấp VIP; **trọng số (%) cho từng kỳ hạn và gói tự gia hạn** (100% = giữ giá, 90% = giảm 10%); phí tính theo trọng số của phí khác (ví dụ gia hạn landing page); ánh xạ sản phẩm Apple/Google (giá store phải chỉnh tay cho khớp). Mọi thay đổi ghi nhật ký quản trị | W | Mới | MVP | Đã chốt (D1). Đã làm (đợt 6): biểu phí, gói; sản phẩm store hoãn (A6) |
| UC-ADMIN-03 | Quản lý giao dịch, đối soát (PayOS, Apple, Google) | W | Mới | MVP | Dàn ý |
| UC-ADMIN-04 | Quản lý job định kỳ | W | Mới | P2 | Dàn ý |
| UC-ADMIN-05 | Dashboard (tin mới, doanh thu, người dùng) | W | Mới | P2 | Đã làm (đợt 6) |
| UC-ADMIN-06 | Quản lý nội dung SEO (mô tả trang tỉnh/phường, banner) | W | Mới | P2 | Đã làm (đợt 6) |
| UC-ADMIN-07 | Phân quyền nhân viên (admin, kiểm duyệt viên) | W | Mới | P2 | Đã làm (đợt 6) |
| UC-ADMIN-08 | Quản lý danh mục: kiểu nhà, phong cách thiết kế, loại nội thất (thêm, sửa nhãn, sắp xếp, tắt/bật). Không xoá mục đang được dùng, chỉ tắt (D3) | W | Mới | MVP | Đã chốt (D3). Đã làm (đợt 6), gồm loại BĐS (A13) |
| UC-ADMIN-09 | Quản lý ảnh nền hero trang chủ: thêm ảnh (upload lên R2 hoặc đường dẫn https), chữ thay thế (bắt buộc), nguồn/tác giả, link tuỳ chọn, sắp xếp thứ tự, bật/tắt. Trang chủ hiện tối đa 10 ảnh đang bật, tự chuyển 6 giây (T38). Ảnh nên ngang, rộng ≥ 1920 px; chỉ dùng ảnh có quyền sử dụng thương mại | W | Mới | MVP | Đã chốt (T38). Đã làm: bảng `hero_slides`, `GET /hero-slides`, slideshow trên web. Đã làm (đợt 6): màn hình quản trị `/admin/anh-nen` |

### 2.13 SEO: Tối ưu tìm kiếm (chỉ Web)

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-SEO-01 | Sitemap đầy đủ (danh sách, chi tiết tin, dự án) | W | Thay đổi (SEO-03) | MVP | Dàn ý |
| UC-SEO-02 | Metadata, canonical, JSON-LD theo loại trang | W | Thay đổi (SEO-02, SEO-10) | MVP | Dàn ý |
| UC-SEO-03 | Xử lý tin hết hạn / đã xoá (noindex, 404, 410) | W | Thay đổi (SEO-04) | MVP | Dàn ý |
| UC-SEO-04 | Giữ URL cũ, redirect 301 khi chuyển nền tảng | W | Mới | MVP | Dàn ý |
| UC-SEO-05 | App Links / Universal Links (link web mở thẳng app) | W, A | Mới | MVP | Dàn ý |

### 2.14 SYS: Hệ thống tự động

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-SYS-01 | Hết hạn tin / landing page | Hệ thống | Kế thừa | MVP | Dàn ý |
| UC-SYS-02 | Reset gói miễn phí hằng tháng | Hệ thống | Kế thừa | MVP | Dàn ý |
| UC-SYS-03 | Sinh lại sitemap | Hệ thống | Kế thừa | MVP | Dàn ý |
| UC-SYS-04 | Huỷ giao dịch PENDING quá hạn | Hệ thống | Mới | MVP | Dàn ý |
| UC-SYS-05 | Đối soát giao dịch store hằng ngày | Hệ thống | Mới | P2 | Dàn ý |
| UC-SYS-06 | Gửi thông báo theo lịch (sắp hết hạn, tin mới theo bộ lọc) | Hệ thống | Mới | P2 | Dàn ý |

### 2.15 DESIGN: Mẫu thiết kế nhà

Nhà thiết kế đã được duyệt đăng mẫu nhà gồm bản vẽ kỹ thuật, ảnh render và (P2) mô hình 3D, xuất từ Blender. Trang mẫu nhà là trang SEO quan trọng (từ khoá dạng "mẫu nhà ống 3 tầng 5x20"). URL (T19, gộp phẳng): `/mau-nha`, `/mau-nha-ong`, `/mau-biet-thu-tan-co-dien` (trang lọc), `/{slug}-md{id}` (một mẫu nhà), `/{slug}-tk{id}` (nhà thiết kế). Chi tiết: `../conventions/seo.md`.

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-DESIGN-01 | Xem danh sách mẫu nhà, lọc theo kiểu nhà, số tầng, kích thước đất (ví dụ 5×20), phong cách, số phòng ngủ, chi phí xây dựng ước tính | W, A | Mới | MVP | Dàn ý |
| UC-DESIGN-02 | Xem chi tiết mẫu: thư viện ảnh render, bản vẽ xem trước (có watermark), thông số, nhà thiết kế, danh sách nội thất. Ghi rõ "Bản vẽ mang tính tham khảo, không thay thế hồ sơ thiết kế xin phép xây dựng" | W, A | Mới | MVP | Dàn ý |
| UC-DESIGN-03 | Đăng ký làm nhà thiết kế (hồ sơ, portfolio, giấy tờ theo Q26), cam kết bản quyền và đồng ý điều khoản hiển thị. **MVP chưa làm:** ở MVP chỉ chủ dự án là nhà thiết kế (gán quyền trực tiếp) | W | Mới | P2 (TODO, Q26) | Hoãn |
| UC-DESIGN-04 | Quản trị viên duyệt / từ chối / thu hồi quyền nhà thiết kế | Admin | Mới | P2 (TODO, Q26) | Hoãn |
| UC-DESIGN-05 | Nhà thiết kế đăng, sửa, ẩn mẫu: upload ảnh render (PNG/JPG, hệ thống tự tạo bản WebP), bản vẽ (PDF/ảnh; file gốc lưu riêng tư, công khai chỉ có ảnh xem trước có watermark), mô hình 3D GLB (P2) | W desktop | Mới | MVP | Dàn ý |
| UC-DESIGN-06 | Quản trị viên duyệt mẫu thiết kế trước khi hiển thị (khác với tin BĐS ở Q5). Trạng thái mẫu: nháp → chờ duyệt → đã duyệt (hiển thị) / bị từ chối (kèm lý do) | Admin | Mới | MVP | Đã chốt (Q23) |
| UC-DESIGN-07 | Trang hồ sơ công khai của nhà thiết kế, là trang SEO: ảnh bìa (đội ngũ/văn phòng), giới thiệu, số liệu (số mẫu, lượt tải, năm thành lập, số thành viên), **thông tin liên hệ** (hotline, Zalo, email, website, địa chỉ văn phòng kèm chỉ đường, giờ làm việc), **thư viện ảnh đội ngũ và văn phòng** (tối đa 20 ảnh), danh sách mẫu lọc theo kiểu nhà. Nhà thiết kế tự sửa hồ sơ | W, A | Mới | MVP | Dàn ý |
| UC-DESIGN-08 | Xem mô hình 3D tương tác (xoay, phóng to). Chỉ tải mô hình khi người xem bấm "Xem 3D". GLB nén (Draco/Meshopt, texture nén), giới hạn dung lượng khoảng 20–30 MB | W, A | Mới | P2 | Đã chốt (Q27) |
| UC-DESIGN-09 | Lưu mẫu yêu thích, chia sẻ (link web mở thẳng app) | W, A | Mới | MVP | Dàn ý |
| UC-DESIGN-10 | Gửi yêu cầu tư vấn / thiết kế theo yêu cầu tới nhà thiết kế (form, thông báo cho nhà thiết kế) | W, A | Mới | P2 | Dàn ý |
| UC-DESIGN-11 | **Tải bộ bản vẽ miễn phí** (Q25). File gốc tải bằng link có thời hạn do backend cấp. **Bắt buộc đăng nhập để tải** (chống tải hàng loạt, biết ai quan tâm mẫu); khách chưa đăng nhập bấm "Tải bản vẽ" thì được đưa tới đăng nhập rồi quay lại. Bản vẽ có ghi tên nền tảng/nhà thiết kế. Vì miễn phí nên không vướng IAP trên app | W, A | Thay đổi (từ "mua" sang "miễn phí") | MVP | Đã chốt (Q25) |
| UC-DESIGN-12 | Thống kê cho nhà thiết kế: lượt xem, lượt lưu, lượt bấm nội thất của từng mẫu | W | Mới | P2 | Dàn ý |
| UC-DESIGN-13 | Báo cáo vi phạm bản quyền / nội dung; quản trị viên xử lý và gỡ mẫu | W, A, Admin | Mới | MVP | Dàn ý |

### 2.16 AFFILIATE: Nội thất và link tiếp thị

Mỗi món nội thất trong mẫu thiết kế có điểm bấm (hotspot), mở ra sản phẩm và link mua có gắn affiliate. Danh mục sản phẩm tách khỏi mẫu, một sản phẩm dùng lại được cho nhiều mẫu.

| Mã | Use case | Nền tảng | Nguồn | Ưu tiên | Trạng thái |
|---|---|---|---|---|---|
| UC-AFF-01 | Quản lý danh mục sản phẩm nội thất: tên, ảnh, loại, thương hiệu, link mua theo từng sàn (Shopee, Lazada, Tiki, website hãng...), giá tham khảo kèm ngày cập nhật | Admin, W | Mới | MVP | Dàn ý |
| UC-AFF-02 | Gắn điểm nội thất lên ảnh render (toạ độ 2D trên ảnh), nối với sản phẩm trong danh mục | W desktop | Mới | MVP | Dàn ý |
| UC-AFF-03 | Gắn điểm nội thất trong mô hình 3D. Hệ thống đọc tên node trong GLB theo quy ước Blender (ví dụ `FURN__sofa-3-cho__abc123`) để tự tạo sẵn danh sách điểm và vị trí; nhà thiết kế chỉ cần nối với sản phẩm | W desktop | Mới | P2 | Đã chốt (Q27) |
| UC-AFF-04 | Người xem bấm điểm nội thất, xem sản phẩm, bấm link mua. Link đi qua trang chuyển hướng `/go/{id}` để đếm lượt bấm, có `rel="sponsored nofollow"`, ghi rõ "Liên kết tiếp thị". Trên app mở ra trình duyệt/ứng dụng sàn (hàng vật lý, không cần IAP) | W, A | Mới | MVP | Dàn ý |
| UC-AFF-05 | Danh sách nội thất của mẫu và tổng chi phí tham khảo | W, A | Mới | P2 | Dàn ý |
| UC-AFF-06 | Kiểm tra link hỏng, sản phẩm ngừng bán; đánh dấu và báo quản trị viên | Hệ thống | Mới | P2 | Dàn ý |
| UC-AFF-07 | Báo cáo lượt bấm theo mẫu, sản phẩm, sàn, khoảng thời gian | Admin | Mới | P2 | Dàn ý |
| UC-AFF-08 | Quản lý link affiliate của nhà thiết kế / chia hoa hồng. Hiện tạm dùng phương án (a): mọi link dùng tài khoản affiliate của nền tảng, nhà thiết kế không nhận hoa hồng; xem lại khi mở cho nhà thiết kế khác (cùng Q26) | W, Admin | Mới | P3 | Hoãn (Q24: tạm a) |

---

## 3. Quy tắc nghiệp vụ (sẽ bổ sung)

Kế thừa từ bản cũ (xem USE_CASES.md mục 4), kèm các điểm cần xem lại:
- BR-01 Thanh toán đăng tin (đã chốt, Q5): thứ tự nguồn trả phí khi đăng tin: (1) lượt của gói miễn phí (NORMAL) còn lượt; (2) lượt của gói trả phí còn hiệu lực, cùng cấp VIP; (3) số dư ví. Nếu không đủ cả ba thì **tin không được đăng**, người dùng chỉ lưu được tin nháp. Không có bước duyệt tin trước khi hiển thị.
- BR-02 Thứ tự trừ ví: PROMO trước, MAIN sau. **Cần bàn:** tiền mua trên store có được trừ chung một ví với tiền nạp PayOS không?
- BR-03 Biểu phí. **Cần bàn:** giá trên app có cộng thêm phí store (15–30%) không?
- BR-04 Thời hạn tin / landing page / ví / gói.
- BR-05 Thứ tự hiển thị.
- BR-06 Slug.
- BR-07 Xoá mềm.

Quy tắc mới (dự kiến):
- **Ledger:** mọi thay đổi số dư (nạp, trừ, hoàn, điều chỉnh) đều ghi bút toán.
- **Ownership:** mọi thao tác trên tài nguyên phải kiểm tra chủ sở hữu ở backend.
- **Idempotency:** mỗi giao dịch từ cổng thanh toán (PayOS `order_code`, Apple `transactionId`, Google `purchaseToken`) chỉ được xử lý một lần.
- **BR-D1 Mẫu thiết kế:** chỉ nhà thiết kế đã được duyệt mới đăng mẫu (MVP: chỉ chủ dự án); mẫu chỉ hiển thị sau khi quản trị viên duyệt (Q23). File bản vẽ gốc ở bucket riêng tư, tải miễn phí qua link có thời hạn (Q25); trang công khai hiển thị ảnh xem trước.
- **BR-D2 Miễn trừ trách nhiệm:** mọi trang mẫu nhà hiển thị câu "Bản vẽ mang tính tham khảo, không thay thế hồ sơ thiết kế xin phép xây dựng" (câu chữ cuối cần pháp lý xác nhận).
- **BR-A1 Link tiếp thị:** mọi link mua đi qua `/go/{id}`, có `rel="sponsored nofollow"` và nhãn "Liên kết tiếp thị"; giá luôn là "giá tham khảo" kèm ngày cập nhật.

---

## 4. Ma trận nền tảng

| Module | Web | iOS | Android | Ghi chú |
|---|---|---|---|---|
| AUTH | ✔ | ✔ (+ Apple) | ✔ | |
| SEARCH / LISTING | ✔ | ✔ | ✔ | Trang SEO chỉ có ở web |
| POST | ✔ | ✔ | ✔ | App: chụp ảnh, lấy vị trí GPS |
| PROJECT (thiết kế) | ✔ | ? | ? | Cần bàn |
| WALLET | PayOS | IAP | Play Billing | Một ví hay tách ví? |
| PACKAGE | ✔ | ✔ (IAP) | ✔ (Play Billing) | |
| NOTIFY | web push | Push | Push | |
| CHAT | ? | ? | ? | Cần bàn |
| ADMIN / MOD | ✔ | — | — | |
| DESIGN | ✔ (đăng mẫu chỉ trên desktop) | ✔ xem, tải bản vẽ | ✔ xem, tải bản vẽ | Upload file từ Blender chỉ trên web desktop; bản vẽ miễn phí nên không cần IAP |
| AFFILIATE | ✔ | ✔ | ✔ | Link mua mở ra ngoài app, không cần IAP |

---

## 5. Câu hỏi mở (trao đổi lần lượt)

| # | Câu hỏi | Ảnh hưởng tới |
|---|---|---|
| Q1 | **Đã chốt: React Native, không dùng chung code với web.** Hệ quả: logic nghiệp vụ (phí, trạng thái tin, validation) phải nằm ở backend và app chỉ gọi API; types của app sinh từ OpenAPI của backend để tránh lệch. Các tiện ích frontend (định dạng giá, kiểm tra SĐT VN) phải viết lại cho app. | Toàn bộ |
| Q2 | **Đã chốt: web và app dùng chung một ví.** Còn mở (Q18): chính sách khi số dư âm do hoàn tiền từ store; và có cần kiểm tra lại quy định của Apple và Google về việc dùng tiền nạp qua store trên kênh khác (web). | WALLET, PACKAGE, BR-02 |
| Q18 | **Đã chốt: không hoàn tiền nạp ví.** Hệ quả: lỗi hệ thống vẫn phải cộng bù; hoàn từ store/chargeback vẫn xảy ra ngoài ý muốn của ta, nên xử lý bằng số dư âm và chặn mua (UC-WALLET-06). Còn mở (Q19): cách hiển thị điều khoản "không hoàn" và có cần đổi chính sách nếu pháp lý yêu cầu. | WALLET-06 |
| Q19 | Điều khoản "không hoàn tiền" có hợp lệ theo pháp luật Việt Nam và quy định của Apple/Google không? Cần người phụ trách pháp lý xác nhận trước khi công bố. | WALLET-06, UC-AUTH-08 |
| Q3 | **Đã chốt: app bán đủ 4 thứ: nạp ví, gói, đẩy tin/gia hạn/nâng VIP (qua số dư ví), xuất bản landing page (qua số dư ví).** Hệ quả: nạp ví và gói trên iOS/Android phải qua IAP/Play Billing; việc đăng tin và landing page trong app tiêu số dư ví, và số dư đó lấy từ IAP nên hợp lệ. Trong app **không có** nút hoặc link dẫn sang PayOS để nạp (chống "steering"). Cần xác nhận với Apple/Google rằng việc đăng tin BĐS (dịch vụ có thể coi là thực tế) được tính là nội dung số (Q20). | WALLET, PACKAGE, POST, PROJECT |
| Q20 | Đăng tin BĐS và xuất bản landing page có phải là "nội dung/tính năng số" bắt buộc qua IAP không, hay là dịch vụ thực tế được miễn? Phân loại này quyết định app có thể bán đăng tin bằng số dư ví hay phải chuyển sang IAP trực tiếp. | POST, PROJECT, WALLET-03/04 |
| Q4 | **Đã chốt: không làm đăng ký/đăng nhập bằng SĐT + OTP ở MVP.** Sau này sẽ bổ sung xác thực số điện thoại nếu cần (Q21). Hệ quả: SĐT liên hệ trên tin chưa được xác thực, nên dễ bị spam; người dùng Apple có thể không có SĐT. | AUTH |
| Q21 | Khi làm xác thực SĐT về sau: dùng nhà cung cấp OTP nào, và xác thực để làm gì (hiển thị "đã xác thực" trên tin, bắt buộc để đăng tin, hay chống spam)? | AUTH, PROFILE |
| Q5 | **Đã chốt: không duyệt tin trước khi đăng.** Tin hiển thị ngay khi đăng thành công. Thứ tự trừ phí theo BR-01 (lượt gói miễn phí → lượt gói trả phí cùng cấp → số dư ví). Không đủ thì không đăng, chỉ lưu nháp. (Ghi chú: câu trả lời của bạn tương ứng với Q5; Q6 về nhắn tin trong app vẫn đang mở, xem bên dưới.) | MOD, POST |
| Q6 | **Đã chốt: không có nhắn tin trong app.** | CHAT |
| Q7 | **Đã chốt: trình thiết kế landing page chỉ có trên web desktop.** App chỉ xem. Còn mở (Q22): xuất bản, gia hạn, xoá landing page có làm trên app không (trước đó Q3 đã chốt app bán landing page qua số dư ví)? | PROJECT |
| Q8 | **Đã chốt: có.** Môi giới chuyên nghiệp và doanh nghiệp có landing page riêng và quyền lợi riêng (gói, biểu phí cần chốt tiếp ở Q9 và Q18). | PROFILE, PACKAGE |
| Q22 | **Đã chốt: có.** Trên app: xuất bản, gia hạn, xoá landing page. Chỉnh sửa nội dung chỉ trên web. | PROJECT, WALLET |
| Q9 | **Đã chốt: cả hai.** Gói có thể mua một lần, hoặc đăng ký tự gia hạn. Cơ chế cho từng nền tảng ở UC-PACKAGE-02/03. | PACKAGE |
| Q10 | **Đã chốt: không chuyển dữ liệu cũ.** Xây dựng lại từ đầu. | Toàn bộ, SEO-04 |
| Q11 | Phạm vi MVP và mốc thời gian mong muốn? | Ưu tiên |
| Q17 | **Đã chốt: dùng PostgreSQL làm CSDL chính và giữ full-text search (không dùng Meilisearch/Elasticsearch ở MVP).** Cấu hình: `tsvector` + index GIN cho tiêu đề và mô tả (trọng số tiêu đề cao hơn), cấu hình `simple` (không có từ điển tiếng Việt sẵn), extension `unaccent` (tìm không dấu), `pg_trgm` (chịu lỗi chính tả, tìm gần đúng, prefix). Lộ trình tìm kiếm bằng AI (UC-SEARCH-07, UC-SEARCH-08): **hoãn, tính sau**, không làm trong MVP. | SEARCH-02, 07, 08 |
| Q23 | **Đã chốt: có duyệt.** Mẫu thiết kế chỉ hiển thị sau khi quản trị viên duyệt. | DESIGN-06, BR-D1 |
| Q24 | **Tạm chốt: phương án (a)**, hoa hồng về tài khoản affiliate của nền tảng. Xem lại khi mở cho nhà thiết kế khác (cùng lúc với Q26). Nội dung câu hỏi gốc: khi người xem bấm link mua nội thất trong mẫu của một nhà thiết kế **khác** (không phải chủ dự án) và mua hàng, hoa hồng affiliate từ sàn trả về tài khoản affiliate nào? (a) chỉ tài khoản của nền tảng; (b) nhà thiết kế tự gắn link affiliate của họ; (c) link của nền tảng, rồi nền tảng chia lại một phần hoa hồng cho nhà thiết kế. Ở MVP chỉ chủ dự án đăng mẫu nên tạm dùng (a); câu này cần chốt trước khi mở cho nhà thiết kế khác. | AFF-08 |
| Q25 | **Đã chốt: bản vẽ miễn phí, bắt buộc đăng nhập để tải.** | DESIGN-11, WALLET |
| Q26 | **TODO (bổ sung sau, MVP chưa cần):** điều kiện để được duyệt làm nhà thiết kế, có thu phí nhà thiết kế không. Ở MVP chỉ chủ dự án là nhà thiết kế. | DESIGN-03, DESIGN-04, PACKAGE |
| Q27 | **Đã chốt: xem 3D làm ở P2.** MVP dùng ảnh render + điểm nội thất trên ảnh. | DESIGN-08, AFF-03 |
| Q16 | **Đã chốt: đồng ý phương án C (gộp có xác nhận). Web và iOS dùng chung một tài khoản.** Việc còn lại là kỹ thuật: kiểm tra `sub` của Apple giữa Services ID (web) và bundle ID (iOS) có giống nhau không. Nếu khác nhau, một tài khoản phải có hai dòng trong `auth_identities` cho Apple. | AUTH-03, AUTH-05 |

---

## 6. Mẫu mô tả chi tiết một use case

Dùng khi chuyển một use case từ `Dàn ý` sang `Đang bàn` / `Đã chốt`.

```
### UC-XXX-NN: <Tên>
- Actor:
- Nền tảng: Web / iOS / Android (khác biệt giữa các nền tảng nếu có)
- Tiền điều kiện:
- Kích hoạt:
- Luồng chính:
  1.
- Luồng phụ / lỗi:
  - A1.
- Quy tắc nghiệp vụ: BR-xx
- Hậu điều kiện:
- Dữ liệu / API liên quan:
- Tiêu chí nghiệm thu:
- Ghi chú / câu hỏi mở:
```

---

## 7. Nhật ký quyết định

| Ngày | Quyết định | Liên quan |
|---|---|---|
| 2026-11-25 | Tạo dàn ý v0.1 | — |
| 2026-12-11 | Điều hướng: menu và footer có Dự án, Môi giới, Doanh nghiệp, Nhà thiết kế; trang danh sách `/nha-thiet-ke`; chi tiết tin dẫn tới trang môi giới hoặc doanh nghiệp của người đăng. Quyết định kỹ thuật T71 | `../decisions.md` |
| 2026-12-11 | Đợt 5 đã làm trên web: landing page dự án, môi giới, doanh nghiệp (UC-PROJECT-01..04, phần landing page của UC-PROFILE-03), tin gắn dự án (UC-POST-10), form đăng ký tư vấn kèm email báo chủ trang. Chốt L1–L12, bản đồ Google Maps Embed. Quyết định kỹ thuật T65–T70 | `PROJECT_USE_CASES.md`, `../decisions.md` |
| 2026-12-08 | Đợt 6 (quản trị): viết chi tiết UC-ADMIN-01, 02, 05, 06, 07, 08, 09 kèm câu hỏi mở A1–A13; đợt 5 làm sau. UC-ADMIN-03, 04 chưa nằm trong đợt này | `ADMIN_USE_CASES.md` |
| 2026-12-09 | Đợt 6 đã làm: chấp nhận đề xuất A1–A13 (A5: giá mới áp dụng từ kỳ gia hạn kế tiếp). Quyết định kỹ thuật T57–T63 | `ADMIN_USE_CASES.md`, `decisions.md` |
| 2026-12-08 | Làm đợt 4 trên web (MVP): UC-DESIGN-01, 02, 05, 06, 07, 09, 11, 13 và UC-AFF-01, 02, 04 kèm quản trị tối thiểu (duyệt mẫu, sản phẩm nội thất, báo cáo). Hồ sơ nhà thiết kế thêm liên hệ và ảnh đội ngũ (UC-DESIGN-07). Quyết định kỹ thuật T50–T56 | `../decisions.md` |
| 2026-12-05 | Cấu trúc URL (T19): gộp phẳng tất cả ở cấp gốc; giao dịch bán `mua-ban-`; trang từng đối tượng có mã ID ở cuối (tin `-pr{id}`); slug kho xưởng `kho-xuong`; tải bản vẽ bắt buộc đăng nhập (Q25) | `../conventions/seo.md`, UC-SEARCH-03, UC-DESIGN-11 |
| 2026-12-05 | Lượt gói không cộng dồn, hết tháng thì mất (D7). Giá tính theo trọng số làm tròn tới 1.000đ gần nhất (D8) | UC-PACKAGE-02/03, `../conventions/payments.md` |
| 2026-12-05 | Lượt gói cấp theo từng tháng (D5). Giá gói (mọi kỳ hạn, gói tự gia hạn) và phí gia hạn landing page tính theo trọng số %, quản trị viên chỉnh (D6) | UC-PACKAGE-02/03, UC-PROJECT-03, UC-ADMIN-02 |
| 2026-12-05 | Thiết kế CSDL: biểu phí và gói giữ nguyên hệ thống cũ, quản trị viên đổi trên giao diện (D1); số dư khuyến mãi hết hạn chung một ngày (D2); kiểu nhà, phong cách, loại nội thất là danh mục quản trị viên thêm bớt (D3); không lưu lịch sử chỉnh sửa tin (D4) | UC-ADMIN-02, UC-ADMIN-08, `../database/` |
| 2026-12-05 | Đợt 3: ví (số dư MAIN/PROMO, lịch sử), nạp PayOS (webhook ký, đối soát khi quay về và bằng job, huỷ lệnh quá hạn), mua gói 1/3/6 tháng bằng ví và gói tự gia hạn trừ ví, đăng tin chọn cấp VIP, đẩy tin, gia hạn, đổi VIP; BR-01 đủ 3 bước; worker job định kỳ. Chốt T45–T49 | UC-WALLET-01/02/05, UC-PACKAGE-01/02/03, UC-POST-05/06/07, UC-SYS-04, BR-01 |
| 2026-12-05 | Đợt 2: đăng nhập Google/Facebook/Apple + đăng nhập thử khi dev, liên kết/gỡ phương thức (phương án C), hồ sơ và ảnh đại diện, xoá tài khoản; đăng tin (nháp → đăng, trừ lượt gói miễn phí 5 tin thường/tháng, BR-01 bước 1), sửa, ẩn/hiện, xoá (410); tin đã lưu. Chốt T41–T44. Gói trả phí, ví, VIP để đợt 3 | UC-AUTH-01..03/05..08, UC-PROFILE-01, UC-POST-01..04, UC-LISTING-04, BR-01 |
| 2026-12-05 | Đợt 1 web: trang chủ (hero ảnh tự chuyển, tìm kiếm, tin nổi bật, tỉnh thành), trang danh sách URL phẳng, chi tiết tin, sitemap, JSON-LD. Thêm UC-ADMIN-09 (ảnh nền hero). Chốt T37–T40 | UC-SEARCH-01, UC-SEO-01/04, UC-POST-05, UC-ADMIN-09 |
| 2026-12-04 | Mẫu thiết kế phải được duyệt (Q23); bản vẽ miễn phí (Q25); đăng ký/duyệt nhà thiết kế để sau, MVP chỉ chủ dự án đăng mẫu (Q26); xem 3D và điểm nội thất 3D ở P2 (Q27); affiliate tạm dùng phương án (a), hoa hồng về tài khoản của nền tảng (Q24, xem lại cùng Q26) | Q23–Q27, UC-DESIGN-03/04/06/08/11, UC-AFF-03 |
| 2026-12-04 | Thêm module DESIGN (mẫu thiết kế nhà: bản vẽ, render, 3D từ Blender) và AFFILIATE (điểm nội thất, link tiếp thị); thêm tác nhân Nhà thiết kế; câu hỏi Q23–Q27 | 2.15, 2.16, BR-D1, BR-D2, BR-A1 |
| 2026-11-28 | Không làm đăng ký/đăng nhập SĐT + OTP ở MVP (Q4); xác thực SĐT để sau (Q21) | Q4, Q21 |
| 2026-11-28 | Đăng nhập Google/Facebook: xác minh một lần khi đăng nhập, sau đó dùng JWT nội bộ | UC-AUTH-01, UC-AUTH-02 |
| 2026-11-28 | **CSDL: PostgreSQL** (quyết định cuối). Giữ full-text search bằng `tsvector` + GIN, `unaccent`, `pg_trgm`. Thay thế mọi SQL đặc thù MariaDB (MATCH AGAINST, UPDATE LIMIT, uuid() mặc định, trigger expired_at) | Q17, UC-SEARCH-02 |
| 2026-11-28 | Gói VIP: cả mua một lần và tự gia hạn (Q9). Landing page: trên app xuất bản/gia hạn/xoá được (Q22). Không chuyển dữ liệu cũ (Q10) | Q9, Q10, Q22, UC-PACKAGE-02/03, UC-PROJECT-03 |
| 2026-11-28 | Không có nhắn tin trong app (Q6). Trình thiết kế landing page chỉ trên web desktop (Q7). Môi giới và doanh nghiệp có landing page riêng (Q8) | Q6, Q7, Q8, Q22, UC-PROJECT-02, UC-PROFILE-03 |
| 2026-11-28 | Không duyệt tin trước khi hiển thị (Q5). Thứ tự trừ phí đăng tin: lượt gói miễn phí → lượt gói trả phí cùng cấp → số dư ví; không đủ thì chỉ lưu nháp (BR-01) | Q5, BR-01, UC-POST-01 |
| 2026-11-28 | App bán đủ: nạp ví, gói, đẩy tin/gia hạn/VIP, landing page (Q3). Trong app không dẫn sang PayOS. Phân loại IAP cho đăng tin cần xác nhận (Q20) | Q3, Q20, UC-WALLET-03/04, UC-POST, UC-PROJECT |
| 2026-11-28 | Không hoàn tiền nạp ví (Q18). Lỗi hệ thống được cộng bù; hoàn từ store/chargeback xử lý bằng số dư âm và chặn mua | UC-WALLET-06; Q19 |
| 2026-11-28 | Web và app dùng chung một ví (Q2). Mọi bút toán ghi kênh nguồn; IAP ghi vào MAIN; chính sách số dư âm chờ Q18 | UC-WALLET-03..06; Q18 |
| 2026-11-28 | App mobile dùng React Native, không dùng chung code với web (Q1). Hệ quả: logic nghiệp vụ nằm ở backend, types sinh từ OpenAPI; push qua FCM/APNs; Sign in with Apple qua thư viện RN; IAP qua react-native-iap hoặc RevenueCat | Q1, UC-AUTH-03, UC-WALLET-03/04, UC-NOTIFY-01 |
| 2026-11-28 | Tìm kiếm: bộ lọc là đường chính; AI hỗ trợ tìm bằng mô tả (chip có thể sửa) ở P2; chat nhiều lượt ở P3, không thay thế trang SEO | UC-SEARCH-02, 07, 08; Q17 (chờ chốt) |
| 2026-11-28 | Gộp tài khoản đa phương thức: định danh theo `auth_identities`, gộp có xác nhận (phương án C), không gộp theo email relay của Apple. Web và iOS dùng chung một tài khoản (Q16 đã chốt) | UC-AUTH-03, UC-AUTH-05, Q16 |
