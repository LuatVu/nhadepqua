# Kiến trúc hệ thống (v1.0)

> Trạng thái: **Đã chốt** (2026-12-05; các quyết định T24–T35 trong `decisions.md`). Ràng buộc đã chốt: web + backend chạy trên **một VPS (VPS-APP)**, CSDL chạy trên **một VPS khác (VPS-DB)**, cả hai thuê ở **Nhân Hoà**; DNS/CDN qua **Cloudflare**; email gửi qua **Google**; chưa có staging và giám sát ở giai đoạn đầu (xem mục 12).
> Các quyết định trong file này được ghi vào `decisions.md` (T24–T33).

## 1. Sơ đồ tổng thể

```
   Trình duyệt          App iOS / Android          PayOS · Apple · Google (webhook)
        │                       │                                │
        ▼                       ▼                                ▼
 ┌──────────────────────────── Cloudflare ──────────────────────────────┐
 │  DNS · TLS · CDN · WAF · chống DDoS · rate limit                     │
 │  nhadepqua.com.vn        api.nhadepqua.com.vn      images.nhadepqua…  │
 └──────────┬─────────────────────────┬──────────────────────┬──────────┘
            │                         │                      │
            ▼                         ▼                      ▼
 ┌──────────────── VPS-APP (Docker Compose) ───────────┐   Cloudflare R2
 │  caddy (reverse proxy, :443, chỉ nhận IP Cloudflare)│   (ảnh tin, landing
 │    ├─► web     Next.js (SSR/ISR)          :3000     │    page, avatar,
 │    └─► api     NestJS (REST /api/v1)      :4000     │    sitemap tĩnh)
 │  web ──(mạng nội bộ docker)──► api                  │        ▲
 │  worker   NestJS (cùng code, chạy job + hàng đợi)   │        │ upload bằng
 │  redis    cache · rate limit · hàng đợi · khoá job  │        │ presigned URL
 └───────────────────────┬─────────────────────────────┘        │
                         │ mạng nội bộ Nhân Hoà                  │
                         │ IP nội bộ VPS-DB:5432 (TLS khuyến nghị)│
                         ▼                                       │
 ┌──────────────── VPS-DB ─────────────────────────────┐        │
 │  PostgreSQL 16+ (unaccent, pg_trgm)                 │        │
 │  PgBouncer (tuỳ chọn, khi số kết nối tăng)          │        │
 │  sao lưu: WAL + bản đầy đủ hằng ngày ───────────────┼────────┘ (bucket backup riêng, khác bucket ảnh)
 └─────────────────────────────────────────────────────┘

 Dịch vụ ngoài: Google/Facebook/Apple (đăng nhập) · RevenueCat (IAP/Play Billing) · Expo Push (FCM/APNs) · email Google · Sentry · giám sát uptime
```

## 2. Thành phần trên VPS-APP

| Dịch vụ | Vai trò | Ghi chú |
|---|---|---|
| `caddy` | Reverse proxy, TLS (chứng chỉ Cloudflare Origin hoặc Let's Encrypt), nén, header bảo mật | Chỉ mở cổng 443 cho dải IP Cloudflare; 80 chuyển hướng |
| `web` | Next.js: trang công khai (SSR/ISR, SEO), trang người dùng, `/admin` | Gọi `api` qua mạng nội bộ Docker (`http://api:4000`), không đi vòng ra internet |
| `api` | NestJS: REST `/api/v1`, xác thực, nghiệp vụ, webhook thanh toán | Không giữ trạng thái; có thể chạy 2 bản để deploy không gián đoạn |
| `worker` | Cùng code NestJS, chế độ worker: job định kỳ, hàng đợi (gửi push/email, xác minh store, sinh sitemap, đối soát) | Tách khỏi `api` để job nặng không làm chậm request |
| `redis` | Cache danh mục, rate limit, hàng đợi (BullMQ), khoá phân tán cho job | Dữ liệu tạm; mất thì tự tạo lại. Bật AOF để hàng đợi không mất khi khởi động lại |

Mỗi dịch vụ có healthcheck; Compose giới hạn RAM/CPU để `web` (SSR) và `api` không giành tài nguyên của nhau.

## 3. VPS-DB
- PostgreSQL chạy trực tiếp trên VPS (hoặc Docker có volume riêng), **chỉ lắng nghe trên IP riêng**, không mở cổng 5432 ra internet.
- Kết nối từ VPS-APP: qua **mạng nội bộ của Nhân Hoà** (đã xác nhận có), `api`/`worker` trỏ thẳng tới `IP-nội-bộ-VPS-DB:5432`. Không dùng WireGuard.
- Dù là mạng nội bộ, vẫn giữ các lớp bảo vệ sau (ít tốn công):
  - Postgres `listen_addresses` chỉ gồm IP nội bộ (và `localhost`), **không** lắng nghe trên IP công khai.
  - `pg_hba.conf` chỉ cho IP nội bộ của VPS-APP, xác thực `scram-sha-256`.
  - Tường lửa VPS-DB: cổng 5432 chỉ mở cho IP nội bộ của VPS-APP; phía IP công khai chỉ mở SSH.
  - Khuyến nghị bật TLS cho Postgres (`hostssl`), vì không chắc mạng nội bộ của nhà cung cấp tách riêng hoàn toàn với khách hàng khác.
- Khi thuê: yêu cầu Nhân Hoà đặt hai VPS **cùng trung tâm dữ liệu**, hỏi có snapshot/sao lưu máy, và băng thông giữa hai máy.
- Người dùng CSDL tách quyền: `app` (đọc/ghi bảng nghiệp vụ, không DDL), `migrator` (chạy migration), `readonly` (báo cáo, tra cứu).
- Extension: `unaccent`, `pg_trgm`, `pgcrypto` (nếu cần).
- PgBouncer: chưa cần ở MVP (một VPS-APP, số kết nối nhỏ); thêm khi chạy nhiều bản `api`/`worker`.

## 4. Luồng chính

**Trang công khai (SEO):** trình duyệt → Cloudflare (cache tài nguyên tĩnh, ảnh) → caddy → `web` render (ISR, cache theo thời gian) → `api` → Postgres/Redis. Ảnh tải thẳng từ `images.nhadepqua.com.vn` (R2 qua Cloudflare), không đi qua VPS.

**Web khi đã đăng nhập:** trình duyệt gửi request tới chính `nhadepqua.com.vn` (cookie `httpOnly`), route handler của Next.js chuyển tiếp tới `api` kèm token. Trình duyệt không gọi thẳng `api` → không cần CORS, token không lộ cho JavaScript.

**App mobile:** gọi thẳng `api.nhadepqua.com.vn` với access token (Bearer); refresh token trong `expo-secure-store`.

**Upload ảnh:** client xin presigned URL từ `api` → tải ảnh thẳng lên R2 → báo `api` để kiểm tra và gắn vào tin. Ảnh không đi qua VPS.

**Thanh toán:** PayOS (web) và RevenueCat (thay mặt Apple/Google cho app) gọi webhook vào `api.nhadepqua.com.vn/api/v1/webhooks/{payos|revenuecat}` → `api` xác minh, ghi sổ cái trong transaction → đẩy việc phụ (gửi thông báo) vào hàng đợi cho `worker`.

**Job định kỳ:** `worker` chạy lịch (BullMQ repeatable job), mỗi job lấy khoá Redis trước khi chạy, ghi lịch sử vào bảng `job_runs`.

**Sitemap:** `worker` sinh file sitemap định kỳ, lưu vào R2 hoặc bảng riêng; `web` phục vụ `/sitemap.xml`.

**Email:** `worker` gửi email qua tài khoản Google của domain (Google Workspace, qua SMTP relay hoặc Gmail API), không gửi trong request của người dùng. Việc gửi email đặt sau một lớp `MailService` để sau này đổi sang nhà cung cấp chuyên dụng (Amazon SES, Brevo...) mà không sửa nghiệp vụ.
- Google giới hạn số email gửi mỗi ngày cho mỗi tài khoản (mức cụ thể tuỳ gói, cần kiểm tra lúc cài đặt). Đủ cho MVP (email xác nhận, thông báo nạp tiền, nhắc tin hết hạn), **không dùng cho email marketing hàng loạt**.
- Cấu hình SPF, DKIM, DMARC cho domain trên Cloudflare DNS để email không vào thư rác.
- Dùng địa chỉ gửi riêng (ví dụ `no-reply@nhadepqua.com.vn`), không dùng hộp thư cá nhân.

## 5. Tên miền
| Tên miền | Trỏ tới | Ghi chú |
|---|---|---|
| `nhadepqua.com.vn` | `web` | Trang web, trang quản trị `/admin` |
| `api.nhadepqua.com.vn` | `api` | App mobile, webhook. `/api/v1/admin/**` chỉ nhận request từ `web` hoặc IP được phép |
| `images.nhadepqua.com.vn` | R2 (bucket công khai) | Ảnh, có cache CDN và resize ảnh của Cloudflare |

## 6. Triển khai (CI/CD)
- Giữ cách làm của dự án cũ: **GitHub Actions → build image → GHCR → SSH vào VPS → `docker compose pull && up -d`**; bí mật mã hoá bằng **SOPS + age** trong repo, giải mã trên VPS lúc deploy.
- Mỗi thư mục (`backend/`, `web/`) có workflow riêng, chỉ chạy khi thư mục đó thay đổi. `mobile/` build bằng EAS.
- Thứ tự deploy backend: build image → chạy **migration** bằng container một lần (người dùng `migrator`) → cập nhật `api` và `worker` → kiểm tra healthcheck. Migration lỗi thì dừng, không cập nhật `api`.
- Migration phải tương thích ngược với bản `api` đang chạy (thêm trước, xoá sau), để deploy không gián đoạn.
- Cấu hình `infra/`: `docker-compose.app.yml` (VPS-APP), `docker-compose.db.yml` hoặc script cài Postgres (VPS-DB), `Caddyfile`, file `.env.*.enc`.

## 7. Sao lưu và khôi phục
- Postgres: lưu WAL liên tục + bản sao lưu đầy đủ hằng ngày (pgBackRest hoặc WAL-G) sang **bucket R2 riêng cho backup** (khác tài khoản/khoá với bucket ảnh nếu có thể). Giữ 7 bản hằng ngày, 4 bản hằng tuần, 6 bản hằng tháng.
- **Thử khôi phục mỗi tháng** trên một máy tạm; sao lưu chưa từng khôi phục thử coi như chưa có.
- Mục tiêu: mất tối đa khoảng 5 phút dữ liệu (RPO), khôi phục trong khoảng 2 giờ (RTO).
- **Hiện trạng (2026-12-05):** mới có bản đầy đủ hằng ngày (`infra/db/backup.sh`), nên tạm thời có thể mất tối đa khoảng 24 giờ dữ liệu. Lưu WAL liên tục phải xong trước khi nhận thanh toán thật. Cách cài đặt và khôi phục: `infra/README.md`.
- Redis không cần sao lưu (dữ liệu tạm). Ảnh trên R2 bật versioning hoặc lifecycle để tránh xoá nhầm.

## 8. Bảo mật hạ tầng
- SSH chỉ bằng khoá, tắt đăng nhập root và mật khẩu; `fail2ban`; tường lửa (`ufw`) chỉ mở 22 (giới hạn IP nếu được) và 443.
- VPS-APP chỉ nhận HTTPS từ dải IP Cloudflare (chặn truy cập thẳng IP gốc).
- VPS-DB không có cổng nào mở ra internet ngoài SSH.
- Container chạy bằng user không phải root; image cập nhật bản vá định kỳ.
- Bí mật không nằm trong image; nạp qua biến môi trường lúc chạy.

## 9. Giám sát

> **Hoãn** (A5): chưa tích hợp ở giai đoạn đầu. Các mục dưới đây là kế hoạch khi tích hợp.
> Tối thiểu nên giữ ngay từ đầu (gần như không tốn công): healthcheck + `restart: unless-stopped` trong Docker Compose, và **email cảnh báo khi sao lưu CSDL thất bại** (gửi qua email Google). Không có cảnh báo sao lưu thì có thể mất dữ liệu mà không biết.

- **Lỗi ứng dụng:** Sentry cho `web`, `api`, `worker`, `mobile`.
- **Uptime:** dịch vụ kiểm tra từ bên ngoài cho trang chủ, `api /health`, webhook.
- **Tài nguyên:** CPU, RAM, ổ đĩa của hai VPS; dung lượng và kết nối Postgres; độ dài hàng đợi.
- **Log:** log JSON từ container; MVP xem bằng `docker logs` + giữ có hạn; khi cần thì thêm Loki/Grafana hoặc dịch vụ ngoài.
- **Cảnh báo:** ổ đĩa > 80%, Postgres không phản hồi, sao lưu thất bại, webhook lỗi liên tục, job không chạy.

## 10. Cấu hình máy tham khảo (MVP)
| Máy | Gợi ý | Lý do |
|---|---|---|
| VPS-APP | 4 vCPU, 8 GB RAM, 80 GB SSD | Next.js SSR + NestJS + worker + Redis cùng chạy |
| VPS-DB | 2–4 vCPU, 8 GB RAM, SSD 100 GB+ (NVMe nếu có) | Postgres hưởng lợi từ RAM cho cache và ổ nhanh |

Hai VPS **phải ở cùng khu vực/trung tâm dữ liệu** (độ trễ giữa chúng dưới khoảng 2 ms), vì mỗi request trang có thể gọi CSDL nhiều lần. Con số trên là điểm xuất phát, cần đo lại khi có traffic thật.

## 11. Hạn chế đã biết và hướng mở rộng
- **Mỗi VPS là một điểm lỗi duy nhất.** VPS-APP chết thì web và API ngừng; VPS-DB chết thì phải khôi phục từ sao lưu. Chấp nhận ở MVP; giảm rủi ro bằng sao lưu thử khôi phục được và script dựng lại máy nhanh.
- Mở rộng theo thứ tự khi cần:
  1. Tăng cấu hình VPS (dọc).
  2. Tách `worker` + Redis sang VPS riêng.
  3. Thêm Postgres bản sao (replica) chỉ đọc trên máy khác, dùng cho báo cáo và làm dự phòng.
  4. Nhiều VPS-APP sau load balancer của Cloudflare (lúc đó cần PgBouncer và Redis dùng chung).

## 12. Câu hỏi và trả lời
| # | Câu hỏi | Trả lời | Hệ quả |
|---|---|---|---|
| A1 | Nhà cung cấp VPS? | **Nhân Hoà**, có mạng nội bộ giữa các VPS | Nối qua IP nội bộ, không cần WireGuard; vẫn giới hạn Postgres theo IP nội bộ, tường lửa, khuyến nghị TLS (mục 3) |
| A2 | Dùng Cloudflare cho domain? | **Có** | DNS, TLS, CDN, WAF qua Cloudflare; VPS-APP chỉ nhận IP Cloudflare; ảnh qua R2 |
| A3 | Email giao dịch? | **Email của Google** | Gửi qua Google Workspace, có giới hạn số lượng/ngày; cấu hình SPF/DKIM/DMARC; `MailService` để đổi sau (mục 4) |
| A4 | Môi trường staging? | **Chưa cần**, làm sau | Migration và tính năng mới phải chạy thử trên máy dev và CI (DB sạch) trước khi deploy production; cẩn thận hơn với thay đổi tiền và schema |
| A5 | Giám sát? | **Tích hợp sau** | Giữ mức tối thiểu: healthcheck, tự khởi động lại, email khi sao lưu lỗi (mục 9) |
