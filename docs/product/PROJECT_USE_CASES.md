# Use case chi tiết: Landing page dự án, trang môi giới (đợt 5)

> **Trạng thái:** Đã làm trên web (2026-12-11). Chốt L1–L12 (L4, L6, L10, L12 và bản đồ theo trả lời của chủ dự án; L1–L3, L5, L7–L9, L11 theo đề xuất) và duyệt prototype giao diện. Quyết định kỹ thuật T65–T70 trong `../decisions.md`. Bản chi tiết của UC-PROJECT-01..04 và phần landing page của UC-PROFILE-03 trong `USE_CASES_V2.md`.
> **Phạm vi đợt 5:** web (trang công khai, trình thiết kế trên desktop, quản lý, quản trị). App mới có khung, phần xem/xuất bản trên app làm khi làm app (Q22 vẫn giữ).
> Các điểm ghi **(Đề xuất)** đã được chủ dự án chấp nhận khi duyệt bắt đầu code (2026-12-11).

## Đã có sẵn từ các đợt trước

- Bảng `landing_pages` (InitSchema): `kind` = `PROJECT` | `AGENT_PAGE` | `BUSINESS_PAGE`, `public_id`, `slug`, tỉnh/phường, địa chỉ, SĐT, `sections` (jsonb), ảnh bìa, `status` DRAFT/PUBLISHED/EXPIRED, `published_at`, `expires_at`, xoá mềm, full-text.
- Biểu phí `LANDING_PUBLISH` (100.000đ, 90 ngày) và `LANDING_RENEW` (100% phí xuất bản, trọng số), sửa được ở `/admin/bieu-phi`. Đợt 5 tách thành phí riêng cho từng loại trang (L10).
- URL đã chốt (T19, `seo.md`): dự án `/{slug}-da{id}`, môi giới `/{slug}-mg{id}`, doanh nghiệp `/{slug}-dn{id}`; tiền tố dành riêng `du-an`, `moi-gioi`, `doanh-nghiep`. URL cũ `/du-an/{id}` đã trả 410.
- `ChargeService` / `LedgerService` (trừ ví PROMO trước, MAIN sau; idempotency key), báo cáo vi phạm và nhật ký quản trị (đợt 4, 6).

## Khác biệt so với hệ thống cũ (lỗi cũ không lặp lại)

| Hệ thống cũ | Đợt 5 |
|---|---|
| Sửa landing page không kiểm tra chủ sở hữu | Mọi thao tác lọc theo `owner_user_id` lấy từ token; không phải của mình trả 404 |
| `id` do trình duyệt sinh | Server sinh `id`, `public_id` |
| Xuất bản lại trang EXPIRED không trừ phí, không gia hạn | Trang hết hạn chỉ mở lại bằng **gia hạn** (trả `LANDING_RENEW`) |
| Màu nền, màu chữ, cỡ chữ tuỳ ý; Markdown tự do | Khối nội dung có sẵn, theo theme (L3); văn bản dùng Markdown giới hạn đã có ở đợt 6 |
| Link Google Form | Nút gọi, Zalo, form đăng ký tư vấn tích hợp sẵn (L4) |
| Phí xuất bản copy-paste 3 chỗ | Một hàm trả phí dùng chung với tin đăng (T45) |

---

### UC-PROJECT-02: Thiết kế landing page (web desktop)

- **Actor:** người dùng đã đăng nhập. Trang `/landing-page/moi`, `/landing-page/{id}/sua` (nhóm trang tài khoản, noindex). Màn hình dưới 1024 px: báo "Trình thiết kế chỉ dùng trên máy tính" (Q7).
- **Thông tin chung** (dùng cho tìm kiếm, SEO, thẻ trong danh sách):
  - Loại trang: Dự án / Trang môi giới / Trang doanh nghiệp (L1, L2). Không đổi được sau khi xuất bản lần đầu.
  - Tên (dự án, môi giới, doanh nghiệp), mô tả ngắn (≤ 300 ký tự, làm meta description), ảnh bìa (bắt buộc khi xuất bản; trang công khai đặt ảnh bìa làm nền hero, có lớp phủ tối như trang chủ; trang môi giới/doanh nghiệp có thêm ảnh đại diện hoặc logo).
  - Tỉnh, phường, địa chỉ; SĐT liên hệ, Zalo (tuỳ chọn).
  - Vị trí trên bản đồ (tuỳ chọn, mỗi trang một điểm): kéo ghim trên bản đồ Leaflet + OpenStreetMap, hoặc dán link Google Maps (server đọc toạ độ). Không tự đổi địa chỉ ra toạ độ (geocoding).
  - Riêng dự án (Đề xuất, L5): chủ đầu tư, loại hình (lấy từ danh mục loại BĐS), quy mô, giá từ (VND, số nguyên), tình trạng (sắp mở bán, đang bán, đã bàn giao).
- **Khối nội dung** (Đề xuất, L3): thêm, xoá, kéo đổi thứ tự. Mỗi khối có kiểu cố định, giao diện theo theme của site:
  - Văn bản (tiêu đề + Markdown giới hạn), Ảnh (1 ảnh, chú thích), Văn bản + ảnh (ảnh trái/phải), Bộ ảnh (2–12 ảnh), Tiện ích (danh sách mục có icon chọn sẵn), Bảng giá / mặt bằng (bảng tối đa 6 cột × 30 dòng), Video YouTube (chỉ link youtube.com/youtu.be), Bản đồ (chọn chỗ đặt bản đồ trên trang; vị trí lấy từ thông tin chung).
  - Mỗi khối có thể chọn nền trắng / nền nhạt / nền thương hiệu (3 lựa chọn, không chọn màu tự do).
  - Tối đa 30 khối, 60 ảnh mỗi trang; ảnh tải lên qua mục đích `LANDING_IMAGE` (JPG/PNG/WebP ≤ 10 MB, server tạo WebP).
- **Lưu:** "Lưu nháp" bất cứ lúc nào (không mất phí). Xem trước đúng như trang công khai trước khi xuất bản.
- **Kiểm tra ở server:** cấu trúc `sections` theo schema từng kiểu khối; link chỉ `/...` hoặc `https://`; ảnh phải là upload của chính người dùng.

### UC-PROJECT-03: Xuất bản, sửa, gia hạn, xoá

- **Phí theo loại trang (L10, đã chốt):** ba loại có biểu phí riêng, độc lập: `PROJECT_PUBLISH`/`PROJECT_RENEW`, `AGENT_PAGE_PUBLISH`/`AGENT_PAGE_RENEW`, `BUSINESS_PAGE_PUBLISH`/`BUSINESS_PAGE_RENEW` (thay `LANDING_PUBLISH`/`LANDING_RENEW`). Mỗi phí có số tiền và số ngày hiển thị; phí gia hạn đặt bằng số tiền hoặc % phí xuất bản cùng loại. Quản trị viên đổi ở `/admin/bieu-phi` (giữ lịch sử, T59). Giá khởi đầu: cả ba 100.000đ / 90 ngày, gia hạn 100%.
- **Xuất bản** (từ trình thiết kế hoặc trang quản lý): hộp thoại hiện phí, số dư, ngày hết hạn; trả phí xuất bản của loại trang qua `ChargeService` (chỉ ví, không dùng lượt gói, như hệ thống cũ), header `Idempotency-Key`. Thành công: `PUBLISHED`, `expires_at = now + duration_days`.
  - Thiếu thông tin bắt buộc (tên, tỉnh, SĐT, ít nhất 1 khối): 400, giữ nháp. Thiếu tiền: 402, giữ nháp.
- **Sửa khi đang xuất bản:** lưu là hiện ngay, không mất phí, không duyệt lại (L7). Không đưa về nháp được.
- **Gia hạn:** trả `LANDING_RENEW`, cộng `duration_days` vào hạn hiện tại (đã hết hạn thì tính từ lúc gia hạn), giống gia hạn tin (T46). Trang `EXPIRED` chỉ mở lại bằng gia hạn.
- **Xoá:** xoá mềm, có hộp thoại xác nhận; không hoàn phí. URL trả 410.
- **Hết hạn** (UC-SYS-01): job định kỳ chuyển `EXPIRED`. Trang hết hạn: giữ URL, hiện thông báo "đã hết hạn", `noindex`, ẩn khỏi danh sách và sitemap (giống tin hết hạn, T39) (L8).
- **Quản lý:** trang `/quan-ly-landing-page` (hoặc tab trong "Quản lý tin", L9): danh sách trang của mình, trạng thái, hạn, lượt xem, nút sửa / xuất bản / gia hạn / xoá.

### UC-PROJECT-01: Tìm kiếm, xem dự án (trang công khai, SEO)

- **Chi tiết** `/{slug}-da{id}`: render phía server, metadata, canonical, JSON-LD `Residence` (dự án) hoặc `RealEstateAgent` (môi giới), `BreadcrumbList`. Slug sai: 301 về URL chuẩn. Nháp hoặc của tài khoản bị khoá: 404. Đã xoá: 410.
- Trên trang: ảnh bìa, thông tin chung, các khối nội dung, khối liên hệ cố định (gọi, Zalo, form đăng ký tư vấn), nút báo cáo vi phạm.
- **Bản đồ (đã chốt 2026-12-11):** Google Maps Embed API (miễn phí, không giới hạn lượt xem), key chỉ bật Embed API và giới hạn theo tên miền. Ban đầu hiện ô giữ chỗ, khách bấm "Xem bản đồ" mới tải khung Google. Luôn có nút "Chỉ đường" mở Google Maps (trên điện thoại mở app). Chưa cấu hình key thì chỉ hiện nút "Chỉ đường". JSON-LD có `geo` (`GeoCoordinates`) khi có toạ độ. Không dùng Maps JavaScript API, Goong/VietMap trong đợt này (tính phí; cân nhắc khi làm UC-SEARCH-04).
- Trang dự án: khối **"Tin đăng trong dự án"** (tin đang hiển thị gắn với dự án, UC-POST-10), link tới danh sách đầy đủ.
- **Danh sách** (L6, đã chốt: chỉ theo tỉnh, không theo phường): `/du-an` (toàn quốc) và `/du-an-{tỉnh}` (ví dụ `/du-an-ha-noi`), lọc theo loại hình, tình trạng bằng tham số (`noindex`, canonical về trang gốc). Ít hơn ngưỡng (T40) thì `noindex`. Sắp xếp: xuất bản mới nhất.
- Trang chủ: khối "Dự án nổi bật" (6 dự án mới nhất có ảnh bìa). Sitemap riêng `/sitemaps/projects.xml`.
- Đếm lượt xem (không lưu IP thô, như T52).

### UC-PROFILE-03 (phần landing page): Trang môi giới, trang doanh nghiệp

- Cùng trình thiết kế, cùng phí, cùng vòng đời với dự án; chỉ khác `kind`, URL (`mg` / `dn`) và phần tự động (Đề xuất, L1):
  - Dưới các khối nội dung tự hiện **các tin đang hiển thị của chủ trang** (tối đa 12, có link "Xem tất cả").
  - Trang doanh nghiệp: thêm danh sách dự án đang xuất bản của chủ trang.
- Mỗi tài khoản tối đa **1** trang môi giới và **1** trang doanh nghiệp (dự án thì không giới hạn) (L2).
- Xác thực giấy tờ và huy hiệu "đã xác thực" (phần còn lại của UC-PROFILE-03) vẫn để P3. Đợt này trang không có huy hiệu.
- Danh sách `/moi-gioi`, `/moi-gioi-{tỉnh}` (L6).

### UC-PROJECT-04: Đăng ký tư vấn (L4, đã chốt: làm đợt này)

- **Khách** (không cần đăng nhập) điền: họ tên, SĐT (bắt buộc, kiểm tra định dạng VN), nhu cầu (mua / thuê / tư vấn chung), ghi chú (≤ 500 ký tự), ô đồng ý "Chủ trang được liên hệ lại với tôi" (bắt buộc).
- **Chống spam:** ô ẩn (honeypot); tối đa 5 lần/giờ mỗi IP và 3 lần/ngày cho mỗi SĐT trên cùng một trang; trùng SĐT trên cùng trang trong 24 giờ thì gộp, không tạo dòng mới. Chỉ nhận khi trang đang `PUBLISHED`.
- **Chủ trang:** trang "Khách đăng ký" (theo từng landing page hoặc tất cả): tên, SĐT (bấm gọi), nhu cầu, ghi chú, thời gian, trạng thái xử lý (mới / đã liên hệ / bỏ qua) và ghi chú riêng. Số khách mới hiện trên menu tài khoản. Xuất CSV.
- **Thông báo (đã chốt 2026-12-11):**
  - Trên web: số khách mới trên menu tài khoản.
  - **Email cho chủ trang** mỗi khi có khách mới: tên, SĐT, nhu cầu, ghi chú, tên landing page và link tới trang "Khách đăng ký". Gửi tới email của tài khoản chủ trang; tài khoản không có email thì chỉ báo trên web. Khách gộp (trùng SĐT trong 24 giờ) không gửi lại.
  - Gửi qua `MailService` (T34, làm trong đợt này), sau khi lưu khách thành công; gửi lỗi thì thử lại, không làm hỏng việc lưu khách.
  - Push trên app, Zalo ZNS, SMS: để sau (UC-PROFILE-05).
- **Dữ liệu cá nhân:** chỉ chủ trang xem được (kiểm tra chủ sở hữu ở backend); quản trị viên không xem trong giao diện. Giữ 12 tháng rồi xoá tự động; xoá landing page thì xoá khách đăng ký sau 30 ngày.

### UC-POST-10: Gắn tin đăng vào dự án (L12, đã chốt: làm đợt này)

- **Khi đăng / sửa tin:** ô "Thuộc dự án" (tuỳ chọn), tìm theo tên trong các dự án đang xuất bản **cùng tỉnh** với tin. Ai đăng tin cũng gắn được (môi giới bán căn trong dự án của chủ đầu tư khác), không cần chủ dự án đồng ý.
- **Trang tin:** hiện "Thuộc dự án: [tên]" link tới trang dự án; dự án hết hạn hoặc bị gỡ thì chỉ hiện tên, không link.
- **Trang dự án:** khối "Tin đăng trong dự án" (mới nhất, tối đa 12) và trang đầy đủ `/{slug}-da{id}/tin-dang` (`noindex` nếu ít tin, T40). Chủ dự án **ẩn** được một tin khỏi trang dự án của mình (tin vẫn hiển thị ở nơi khác).
- **Dữ liệu:** cột `posts.project_id` (tham chiếu `landing_pages` loại `PROJECT`), kiểm tra ở backend: dự án đang xuất bản, cùng tỉnh.
- Lọc tin theo dự án trên trang danh sách tin: để sau.

### Quản trị (bổ sung vào đợt 6)

- Báo cáo vi phạm mở rộng cho landing page (cùng lý do, cùng màn hình `/admin/bao-cao`); quản trị viên/kiểm duyệt viên **gỡ** trang (ghi lý do, chủ trang thấy lý do; không hoàn phí) (L7).
- Khoá tài khoản ẩn luôn landing page (dùng `ownerActive`, T57).
- Dashboard: thêm số landing page mới xuất bản và tiền từ landing page (đã có trong "dùng theo thao tác").

---

## Câu hỏi (L1–L12), đã chốt 2026-12-11

| # | Câu hỏi | Đề xuất | Ảnh hưởng |
|---|---|---|---|
| L1 | Trang môi giới là landing page tự thiết kế, có phí (như Q8), hay trang hồ sơ miễn phí tự sinh từ tin đăng (UC-PROFILE-04)? | Landing page có phí như Q8, **kèm** tự hiện tin đang hiển thị của chủ trang. Trang hồ sơ miễn phí (UC-PROFILE-04) để P2 | PROFILE-03, PROFILE-04 |
| L2 | Làm trang doanh nghiệp (`dn`) trong đợt này? Mỗi tài khoản được mấy trang môi giới / doanh nghiệp? | Làm luôn (chỉ khác loại và phần tự động); tối đa 1 trang môi giới + 1 trang doanh nghiệp mỗi tài khoản | PROFILE-03 |
| L3 | Trình thiết kế: khối có sẵn theo theme, hay cho chọn màu, cỡ chữ tự do như bản cũ? | Khối có sẵn (8 kiểu ở trên), 3 kiểu nền; không chọn màu/cỡ chữ tự do (đúng `ui.md`, trang luôn đẹp và nhanh) | PROJECT-02 |
| L4 | Liên hệ: chỉ nút gọi + Zalo, hay làm luôn form đăng ký tư vấn (UC-PROJECT-04, đang P2)? | **Đã chốt (2026-12-11): làm luôn form đăng ký tư vấn** (chi tiết ở UC-PROJECT-04) | PROJECT-04 |
| L5 | Dự án có trường thông tin cố định (chủ đầu tư, loại hình, quy mô, giá từ, tình trạng) không? | Có, để lọc, để SEO và hiện trên thẻ danh sách | PROJECT-01, 02 |
| L6 | Trang danh sách: `/du-an`, `/du-an-{tỉnh}`, `/moi-gioi`, `/moi-gioi-{tỉnh}`; có cần theo phường không? | **Đã chốt (2026-12-11): chỉ theo tỉnh, không theo phường** | PROJECT-01, SEO |
| L7 | Landing page có cần quản trị viên duyệt trước khi hiện (như mẫu nhà, Q23) không? | Không duyệt (như tin đăng): trả phí là hiện; báo cáo vi phạm + gỡ trang | PROJECT-03, ADMIN |
| L8 | Trang hết hạn: giữ URL với thông báo (như tin, T39) hay trả 410? | Giữ URL, thông báo, `noindex` (giống tin) | SEO |
| L9 | Quản lý landing page: trang riêng hay gộp vào "Quản lý tin" như bản cũ? | Trang riêng "Landing page của tôi" (hai thứ khác nhau về thao tác, gộp làm rối) | UI |
| L10 | Thời hạn và phí: giữ 100.000đ / 90 ngày, gia hạn 100%? Trang môi giới có giá khác dự án không? | **Đã chốt (2026-12-11): ba loại có ba mức phí và thời hạn riêng, độc lập**, quản trị viên cấu hình. Giá khởi đầu 100.000đ / 90 ngày cho cả ba | PROJECT-03, ADMIN-02 |
| L11 | Gỡ trang do vi phạm có hoàn phí không? | Không hoàn (như tin đăng bị gỡ) | ADMIN |
| L12 | Có gắn tin đăng vào dự án (tin "thuộc dự án X") ở đợt này không? | **Đã chốt (2026-12-11): làm đợt này** (UC-POST-10) | POST, PROJECT |
