# Quyết định kỹ thuật

Trạng thái: `Đã chốt` · `Đề xuất` (dùng tạm, chờ chủ dự án xác nhận) · `Mở` (chưa chọn, không được tự chọn khi code) · `Hoãn` (cố ý chưa làm ở giai đoạn đầu).
Quyết định sản phẩm (Q1, Q2, ...) nằm trong use case ở `docs/product/`.

| # | Hạng mục | Quyết định | Trạng thái | Ghi chú |
|---|---|---|---|---|
| T1 | Cấu trúc repo | Một repo, thư mục riêng `backend/`, `web/`, `mobile/`, `infra/`, `docs/`; không chia sẻ code giữa web và mobile | Đã chốt | Q1 |
| T2 | Backend | NestJS (TypeScript), Node.js 24 LTS | Đã chốt | Chuyển từ Node 22 (hết hỗ trợ 4/2027) ngày 2026-12-05; áp dụng cho cả web, mobile, Docker, CI |
| T3 | CSDL | PostgreSQL, full-text search bằng `tsvector` + GIN, `unaccent`, `pg_trgm` | Đã chốt | Q17 |
| T4 | Web | Next.js App Router | Đã chốt | |
| T5 | Mobile | React Native với Expo (dev builds, EAS Build/Submit) | Đã chốt | |
| T6 | Trình quản lý gói | pnpm, cài riêng từng thư mục | Đã chốt | |
| T7 | ORM / migration | **TypeORM** (với NestJS). Migration viết tay (SQL thuần trong `queryRunner.query`), không dùng `synchronize`; quy tắc riêng trong `docs/conventions/database.md` | Đã chốt | |
| T8 | Hợp đồng API | OpenAPI sinh từ NestJS (`@nestjs/swagger`), client sinh bằng `openapi-typescript` (hoặc tương đương) | Đã chốt | |
| T9 | Xác thực | JWT nội bộ (access ngắn hạn + refresh token xoay vòng); Google/Facebook/Apple chỉ xác minh một lần khi đăng nhập | Đã chốt | UC-AUTH-01..03 |
| T10 | Liên kết tài khoản | Bảng `auth_identities`, gộp có xác nhận (phương án C) | Đã chốt | Q16 |
| T11 | Lưu ảnh | Cloudflare R2, upload thẳng bằng presigned URL | Đã chốt | Kế thừa R2 từ hệ thống cũ |
| T12 | Thanh toán web | PayOS (VietQR) | Đã chốt | |
| T13 | Thanh toán app | Apple IAP + Google Play Billing qua **RevenueCat** (SDK `react-native-purchases`, webhook về backend). Ví và sổ cái vẫn ở backend; RevenueCat chỉ là nguồn báo giao dịch | Đã chốt | Có thể chuyển sang tự xác minh sau nếu phí RevenueCat lớn |
| T14 | Ví | Một ví chung cho web và app; sổ cái ghi kênh nguồn; tiền là `bigint` VND | Đã chốt | Q2 |
| T15 | Hoàn tiền | Không hoàn tiền nạp ví; xử lý hoàn từ store/chargeback bằng số dư âm + chặn mua | Đã chốt | Q18, Q19 chờ pháp lý |
| T16 | Cache | Redis | Đã chốt | |
| T17 | Job định kỳ | Chạy trong backend, có khoá phân tán (chỉ một instance chạy mỗi job) | Đã chốt | Chi tiết ở T28 |
| T18 | Push notification | Expo Notifications (FCM/APNs) | Đã chốt | |
| T19 | Cấu trúc URL công khai | **Gộp phẳng tất cả ở cấp gốc.** Trang lọc theo danh mục (`/mua-ban-{loại}-{tỉnh}-{phường}`, `/mau-nha-ong`, `/du-an-ha-noi`...) đọc bằng bảng tra cứu sinh sẵn có kiểm tra trùng; trang từng đối tượng `/{slug}-{mã}{id}` (tin `pr`, mẫu nhà `md`, dự án `da`, môi giới `mg`, doanh nghiệp `dn`, nhà thiết kế `tk`); slug kho xưởng `kho-xuong` | Đã chốt | `docs/conventions/seo.md` |
| T20 | Tìm kiếm bằng AI | Tính sau; tạm ghi UC-SEARCH-07 ở P2, UC-SEARCH-08 ở P3, chưa làm trong MVP | Hoãn | Q17 |
| T21 | Theme giao diện | Theo theme dự án cũ (logo, thang màu primary/secondary/text/red/yellow, icon VIP, Roboto), bỏ gradient | Đã chốt | `docs/conventions/ui.md`; mobile dùng cùng giá trị token |
| T22 | CSS cho web | Tailwind CSS 4, token trong `@theme` | Đã chốt | Dự án cũ cũng dùng Tailwind |
| T23 | Icon chung | `lucide-react` (web); logo và icon VIP từ `docs/brand/` | Đã chốt | |
| T24 | Hạ tầng | Web + backend trên VPS-APP; PostgreSQL trên VPS-DB riêng; nhà cung cấp **Nhân Hoà** | Đã chốt | `docs/architecture.md`, A1 |
| T25 | Chạy dịch vụ | Docker Compose trên VPS-APP: caddy, web, api, worker, redis | Đã chốt | |
| T26 | Reverse proxy | Caddy, chỉ nhận traffic từ Cloudflare | Đã chốt | |
| T27 | Kết nối APP–DB | Mạng nội bộ của Nhân Hoà (IP nội bộ VPS-DB:5432), không dùng WireGuard. Postgres chỉ lắng nghe IP nội bộ, `pg_hba` chỉ cho VPS-APP, tường lửa chặn 5432 phía công khai; TLS khuyến nghị | Đã chốt | A1 |
| T28 | Job và hàng đợi | Tiến trình `worker` riêng (cùng code NestJS), BullMQ trên Redis, khoá phân tán | Đã chốt | Thay cho T17 |
| T29 | Gọi API từ web | Trình duyệt → route handler Next.js (cookie httpOnly) → `api` qua mạng nội bộ; mobile gọi thẳng `api.nhadepqua.com.vn` | Đã chốt | |
| T30 | CI/CD | GitHub Actions → GHCR → SSH + docker compose; bí mật SOPS + age (như dự án cũ); migration chạy trước khi cập nhật `api` | Đã chốt | |
| T31 | Sao lưu | WAL + bản đầy đủ hằng ngày sang bucket R2 riêng; thử khôi phục hằng tháng | Đã chốt | **Đã làm:** bản đầy đủ hằng ngày (`infra/db/backup.sh`). **Chưa làm:** lưu WAL liên tục, cần trước khi có giao dịch tiền thật |
| T32 | CDN, DNS | Cloudflare (DNS, TLS, CDN, WAF), ảnh trên R2 qua `images.nhadepqua.com.vn` | Đã chốt | A2 |
| T33 | Giám sát | Hoãn. Tối thiểu: healthcheck, tự khởi động lại, email khi sao lưu lỗi. Sau này: Sentry + uptime + cảnh báo tài nguyên | Hoãn | A5 |
| T34 | Email giao dịch | Google Workspace (SMTP relay hoặc Gmail API) qua `MailService`; SPF/DKIM/DMARC; không dùng cho email hàng loạt | Đã chốt | A3 |
| T35 | Staging | Chưa có; thử trên máy dev và CI với DB sạch trước khi deploy | Hoãn | A4 |
| T36 | Thứ tự triển khai | **Web trước, app sau.** Khung `mobile/` giữ nguyên, chưa phát triển tính năng; nghiên cứu Expo/EAS và phát hành app sau | Hoãn (app) | Use case có nền tảng A làm phần web trước |
| T37 | Mã trạng thái URL công khai | `web/src/proxy.ts` gọi `GET /seo/resolve` (cache 60 giây trong bộ nhớ) trước khi render: 301 cho URL cũ/sai slug, 404 và 410 trả HTML tĩnh của `/khong-tim-thay`, `/da-go` kèm đúng mã. Lý do: với Cache Components trang stream với mã 200 trước khi biết dữ liệu; rewrite kèm `status` bị bỏ qua ở bản production | Đã chốt | `docs/conventions/seo.md` |
| T38 | Ảnh nền hero trang chủ | Bộ ảnh tự chuyển (6 giây), quản trị viên quản lý danh sách trong bảng `hero_slides` (UC-ADMIN-09). Có nút dừng, không tự chạy khi người dùng bật giảm chuyển động; lớp phủ màu đặc, không gradient. Ảnh mẫu dev lấy từ Unsplash (giấy phép Unsplash, không dùng Unsplash+) | Đã chốt | `docs/brand/hero-credits.md` |
| T39 | Tin hết hạn | Giữ trang chi tiết, hiện thông báo "đã hết hạn", `noindex`; không trả 410 (người dùng vẫn xem được, link từ nơi khác không gãy) | Đã chốt | `seo.md` |
| T41 | Phiên đăng nhập web | Cookie `ndq_at` (access, httpOnly), `ndq_rt` (refresh, httpOnly), `ndq_user` (tên hiển thị, không bí mật, để header hiện trạng thái không cần gọi API). Client component gọi `/api/bff/<me\|uploads>/...`; route này gắn token, tự làm mới khi 401. `proxy.ts` làm mới token trước khi render trang cần đăng nhập, hết phiên thì về `/dang-nhap?next=`. Sau đăng nhập/đăng xuất tải lại trang đầy đủ để bỏ cache router của phiên cũ | Đã chốt | `security.md`, `web/CLAUDE.md` |
| T42 | Đăng tin qua 2 bước | `POST /me/posts` luôn tạo nháp; `POST /me/posts/{id}/publish` trừ lượt (BR-01) trong cùng transaction, khoá `POST_PUBLISH:{postId}`. Hết lượt: 402, tin giữ nháp. Lượt FREE_MONTHLY cấp lười theo tháng lịch giờ Việt Nam, unique theo (user, tháng). Ẩn tin không dừng thời hạn, không mất phí | Đã chốt | `payments.md`, UC-POST-01/04 |
| T43 | Tải ảnh | Trình duyệt PUT thẳng lên R2 bằng URL ký sẵn (10 phút, server chọn key); `POST /uploads/{id}/complete` đọc file thật: ≤ 10 MB, magic bytes JPG/PNG/WebP (không SVG), cạnh 200–12.000 px. Chỉ ảnh đã kiểm tra mới gắn được vào tin/hồ sơ. Ảnh bị bỏ đánh dấu `ORPHANED` để job dọn | Đã chốt | `security.md` |
| T44 | Tin bị xoá | Xoá mềm; trang tin trả **410**. Tin ẩn hoặc nháp trả 404 (có thể hiện lại). Web làm mới cache (`revalidateTag` + cache resolve của proxy) ngay khi người dùng đổi trạng thái tin | Đã chốt | `seo.md` |
| T45 | Trả phí thao tác tin (BR-01 đủ 3 bước) | `ChargeService` duy nhất: khoá user → ví, rồi lượt gói miễn phí → lượt gói trả phí cùng cấp (hết hạn sớm dùng trước) → ví (PROMO trước, MAIN sau). Lượt gói chỉ dùng cho **đăng** và **gia hạn**; đẩy tin và nâng VIP chỉ trả bằng ví. Ví âm hoặc bị khoá chặn cả khi còn lượt gói. Đăng tin chọn cấp VIP trong body `POST /me/posts/{id}/publish` | Đã chốt | `payments.md` |
| T46 | Đẩy tin / gia hạn / đổi VIP | Cần header `Idempotency-Key` (web tạo UUID mỗi lần mở hộp thoại). Gia hạn: cộng `duration_days` của POST_RENEW vào hạn hiện tại (hết hạn thì tính từ bây giờ và tin lên đầu lại); được gia hạn cả tin đang ẩn. Đẩy tin: chỉ tin đang hiển thị, đặt `bumped_at = now`. Nâng VIP: trả **trọn** phí POST_UPGRADE của cấp mới, hiệu lực tới hết hạn tin (không tính theo ngày còn lại); hạ cấp miễn phí, không hoàn. Gửi lại cùng key không trừ lần hai và không đổi trạng thái tin | Đã chốt | UC-POST-05/06/07 |
| T47 | Nạp tiền PayOS | Tự viết client REST nhỏ (không dùng SDK): tạo link, tra cứu, huỷ, kiểm chữ ký HMAC-SHA256. Lệnh nạp 10.000–50.000.000đ, bội 1.000đ, hết hạn 15 phút, tối đa 5 lệnh đang mở; nội dung CK `NDQ{orderCode}`. Webhook PayOS gọi web `/api/webhooks/payos` (API nằm trong mạng nội bộ, T29), web chuyển nguyên body sang API. Ba đường cộng tiền cùng một khoá `PAYOS:{orderCode}`: webhook, trang quay về hỏi lại PayOS (≥ 3 s/lần), job hết hạn hỏi PayOS trước khi đóng lệnh. Tiền về sau khi lệnh hết hạn vẫn cộng. Số tiền lệch: không cộng, lệnh `FAILED` chờ quản trị viên | Đã chốt | UC-WALLET-02, UC-SYS-04 |
| T48 | Mua gói bằng ví | Kỳ đầu bắt đầu lúc mua, các kỳ sau nối tiếp theo tháng lịch (mỗi kỳ một dòng `user_packages`). Mua nhiều gói chồng thời gian được. Gói tự gia hạn trên web trừ ví mỗi kỳ (PayOS không dùng cho định kỳ): tối đa một gói tự gia hạn đang chạy cho mỗi loại gói; kỳ mới tính giá đang áp dụng; không đủ tiền thì dừng (`EXPIRED`); tắt tự gia hạn thì dùng tới hết kỳ rồi `CANCELED`. Chưa có thông báo khi gói dừng (chờ module thông báo) | Đã chốt | UC-PACKAGE-02/03 |
| T49 | Tiến trình worker | `dist/worker.js` (`pnpm start:worker`): BullMQ job scheduler trên Redis giao mỗi lượt cho một worker; mỗi job thêm khoá advisory Postgres để không chạy chồng và ghi `job_runs`. Job: `payments.expire-topups` (5 phút), `packages.renew-subscriptions` (10 phút), `wallet.expire-promo` (60 phút). Chạy tay: `pnpm job <tên>` (không cần Redis) | Đã chốt | T28 |
| T40 | Trang danh sách ít tin | Dưới **3** tin đang hiển thị: `noindex, follow` và không đưa vào sitemap (`LISTING_INDEX_MIN_POSTS` ở backend, trả qua `indexMinPosts`) | Đã chốt | `seo.md` |
