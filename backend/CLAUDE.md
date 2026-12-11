# backend: NestJS + PostgreSQL

Bổ sung cho `../CLAUDE.md`. Đọc thêm `../docs/conventions/api.md`, `database.md`, `security.md`, `payments.md`.

## Vai trò
API duy nhất cho web, mobile và trang quản trị. Chứa toàn bộ logic nghiệp vụ, job định kỳ, xử lý webhook thanh toán, sinh sitemap, sinh OpenAPI.

## Cấu trúc
```
src/
  main.ts
  app.module.ts
  common/            guard, decorator (@CurrentUser, @Public, @Roles), filter lỗi chung, interceptor, pipe
  config/            đọc và validate biến môi trường (fail ngay khi thiếu)
  database/          DataSource TypeORM, transformer chung (bigint/numeric), migrations/
  modules/
    auth/            đăng nhập Google/Facebook/Apple, JWT, refresh token, auth_identities
    users/           hồ sơ, xoá tài khoản
    catalog/         tỉnh/phường, loại BĐS, cấp VIP, biểu phí (nguồn danh mục duy nhất)
    posts/           tin đăng, tìm kiếm, full-text
    projects/        dự án, landing page
    billing/         LedgerService (ghi sổ ví duy nhất), FeesService, ChargeService (BR-01), hàm giá
    wallet/          ví, lịch sử, nạp tiền PayOS + webhook (Apple, Google sau)
    packages/        gói, lượt (PackagesService), mua gói, gói tự gia hạn
    media/           presigned URL R2, kiểm tra ảnh
    notifications/   push, email
    seo/             sitemap, dữ liệu trang SEO
    admin/           API quản trị
  jobs/              job định kỳ của worker (BullMQ + khoá advisory, ghi job_runs)
  worker.ts          tiến trình worker (pnpm start:worker), không có HTTP
test/                e2e, integration
```
Mỗi module: `*.module.ts`, `*.controller.ts`, `*.service.ts`, `dto/`, `*.repository.ts` (nếu cần truy vấn riêng), `*.spec.ts`.

## Luật riêng
- Controller mỏng; service chứa nghiệp vụ; truy cập DB qua repository hoặc ORM trong service, không truy vấn trong controller.
- Module khác **không** ghi trực tiếp vào bảng ví/gói. Mọi trừ/cộng tiền, trừ lượt gói đi qua `wallet`/`packages` service.
- Lỗi nghiệp vụ ném exception có `code` (ví dụ `InsufficientBalanceException`), filter chung chuyển thành định dạng lỗi chuẩn. Không trả `Map`/object lỗi tự chế từ service.
- Không `catch` rồi nuốt lỗi; không trả `e.message` ra client.
- Biến môi trường đọc qua module `config` có schema validate; không đọc `process.env` rải rác.
- Job định kỳ: mỗi job có khoá phân tán, ghi lịch sử chạy (bắt đầu, kết thúc, số dòng, lỗi), xử lý theo lô. Thêm job: hàm trong `jobs/*-jobs.service.ts` + một dòng trong `scheduledJobs()`; chạy thử `pnpm job <tên>`.
- Thao tác trả phí: lấy client key bằng `@IdempotencyKey()` (+ `@ApiIdempotencyKey()`), trả tiền qua `ChargeService`/`LedgerService` trong cùng transaction với thay đổi nghiệp vụ (T45).
- Thêm endpoint: dùng skill `new-api-endpoint`. Đổi schema: skill `db-migration`. Đụng tiền: skill `payment-flow`.

## Phiên bản và skill đi kèm
NestJS 12 (ESM: import nội bộ có đuôi `.js`), TypeORM 1.x, Vitest, oxlint. Thư mục `.claude/skills/nestjs*` (và `.agents/`) là bộ skill chính thức của NestJS (`@nestjs/skills`): dùng để tham khảo cách viết NestJS. **Khi mâu thuẫn, quy ước của dự án (file này và `docs/conventions/`) được ưu tiên.**

## Lệnh
- `pnpm install` · `cp .env.example .env` · CSDL dev: `docker compose -f ../infra/docker-compose.dev.yml up -d`
- `pnpm start:dev` (API tại `http://localhost:4000/api/v1`, Swagger tại `/api/docs` khi `SWAGGER_ENABLED=true`)
- `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm test:e2e` (e2e cần CSDL dev)
- `pnpm migration:create <TenMoTa>` (tạo migration trống, viết SQL tay) · `pnpm migration:run` · `pnpm migration:revert`
- Không bao giờ bật `synchronize` (xem `../docs/conventions/database.md`, phần TypeORM).
- `pnpm openapi:generate` (xuất `backend/openapi.json` cho web và mobile; cần CSDL dev đang chạy). Commit `openapi.json` cùng thay đổi API.
- Migration chạy từ bản build (`dist/`), nên `migration:run` / `migration:revert` tự biên dịch trước bằng `tsc` (không xoá `dist/`, an toàn khi API đang watch).
- `pnpm seed:dev` (hoặc `./scripts/dev.sh seed`): dữ liệu demo cho máy dev (150 tin, ảnh hero mẫu); chạy lại thay tin demo, giữ ảnh hero đã sửa; từ chối chạy khi `NODE_ENV=production`. Biên dịch bằng `tsc` (không xoá `dist/`), chạy được khi API đang watch.
- `pnpm build` xoá `dist/`: nếu `scripts/dev.sh` đang chạy API ở chế độ watch, sửa một file trong `src/` để nó build lại.

## Đăng nhập, quyền (đợt 2)
- `@nestjs/authentication` chạy guard toàn cục: endpoint công khai phải có `@Public()`. Người dùng hiện tại: `@CurrentUser() user: UserEntity` (nạp lại mỗi request, tài khoản khoá/xoá bị từ chối ngay).
- Tài nguyên của người dùng: điều kiện `user_id` nằm trong câu truy vấn; không phải của mình thì 404.
- Lượt gói chỉ đổi qua `PackagesService.consume()` (khoá dòng user, idempotency key), trong transaction của thao tác nghiệp vụ.
- Endpoint nhạy cảm dùng `@UseGuards(AppThrottlerGuard)` + `@Throttle(...)`.
- Test: `test/app.ts` có `devSignIn()`; kho refresh token có test hợp đồng của thư viện (`test/refresh-token-store.e2e-spec.ts`).

## Landing page, email (đợt 5)
- `modules/projects/`: trang dự án/môi giới/doanh nghiệp (`landing_pages`), khách đăng ký (`leads`). Điều kiện hiển thị dùng chung ở `landing-visibility.ts` (`landingLive`, `landingShown`); quy tắc khối, giới hạn, URL ở `landing-rules.ts`. Phí qua `ChargeService.chargeLanding()` (T65).
- Email: `MailService.enqueue(em, ...)` ghi `mail_outbox` trong transaction của nghiệp vụ; job `mail.send` gửi (T69). Không gửi email trực tiếp từ service nghiệp vụ. Dev không có `SMTP_HOST`: email chỉ ghi log.
- Tài khoản tạo bằng `/auth/dev` không có `users.email` (chỉ email đã xác minh của Google/Facebook/Apple được lưu): test cần email thì tự đặt.
