# nhadepqua-platform

Nền tảng bất động sản **nhadepqua.com.vn** phiên bản 2, xây lại từ đầu. Gồm web (SEO là ưu tiên số 1), app iOS/Android, backend API, và trang quản trị (chỉ trên web).

File này là luật chung cho toàn repo. Mỗi thư mục con có `CLAUDE.md` riêng, bổ sung luật cho phần đó. Khi hai file mâu thuẫn, file ở thư mục con thắng trong phạm vi thư mục đó, trừ các **Luật bắt buộc** bên dưới (luôn áp dụng).

## Cấu trúc repo

```
nhadepqua-platform/
├── backend/      NestJS (TypeScript) + PostgreSQL: API cho web, app, admin; job định kỳ; webhook thanh toán
├── web/          Next.js App Router: trang công khai (SEO), trang người dùng, trang quản trị /admin
├── mobile/       React Native (Expo): app iOS + Android
├── infra/        docker-compose, cấu hình deploy, CI
└── docs/
    ├── decisions.md        Các quyết định kỹ thuật và trạng thái
    ├── conventions/        Quy ước chi tiết (git, API, DB, bảo mật, thanh toán, SEO, test)
    └── product/            Use case, tài liệu nghiệp vụ
```

- **Không có code dùng chung** giữa web và mobile (quyết định Q1). Mỗi thư mục có `package.json` riêng, cài đặt và build độc lập.
- Thứ duy nhất được chia sẻ là **hợp đồng API**: backend sinh OpenAPI, web và mobile sinh types/client từ đó. Không viết tay types của API ở client.

## Nguồn sự thật

| Nội dung | Ở đâu |
|---|---|
| Nghiệp vụ, use case, quyết định sản phẩm | `docs/product/USE_CASES_V2.md` |
| Quyết định kỹ thuật | `docs/decisions.md` |
| Kiến trúc hệ thống, hạ tầng | `docs/architecture.md` |
| Schema CSDL | Thiết kế: `docs/database/`; sau khi triển khai: `backend/` migrations, không sửa tay CSDL |
| Hợp đồng API | OpenAPI do backend sinh ra |
| Danh mục (tỉnh/phường, loại BĐS, cấp VIP, biểu phí) | Backend (DB + API). Client không khai báo lại |

Trước khi làm một tính năng, đọc use case tương ứng. Nếu yêu cầu mâu thuẫn với use case hoặc `decisions.md`, dừng lại và hỏi, không tự chọn.

## Luật bắt buộc (áp dụng mọi nơi)

Các luật này rút ra từ lỗi thật của hệ thống cũ. Không được vi phạm kể cả khi được yêu cầu "làm nhanh".

1. **Danh tính chỉ lấy từ token.** `userId` luôn lấy từ JWT đã xác thực, không bao giờ từ body, query hay path do client gửi.
2. **Kiểm tra chủ sở hữu ở backend** cho mọi thao tác đọc riêng tư hoặc thay đổi tài nguyên (tin, landing page, ảnh, gói, hồ sơ). Không có ngoại lệ "endpoint nội bộ".
3. **Logic nghiệp vụ chỉ ở backend.** Phí, trạng thái tin, quyền, hạn dùng được tính ở server. Web và mobile chỉ hiển thị kết quả server trả về, có thể kiểm tra đầu vào để báo lỗi sớm nhưng không quyết định.
4. **Tiền là số nguyên VND** (`bigint`, đơn vị đồng). Không dùng float/double/decimal cho tiền ở bất kỳ tầng nào.
5. **Mọi thay đổi số dư đi qua sổ cái (ledger)** trong một transaction có khoá dòng. Không cập nhật số dư trực tiếp. Xem `docs/conventions/payments.md`.
6. **Webhook và giao dịch từ cổng thanh toán phải idempotent** (PayOS `orderCode`, Apple `transactionId`, Google `purchaseToken`).
7. **Không lặp code nghiệp vụ.** Một quy tắc chỉ có một chỗ cài đặt. Thấy cần copy lần thứ hai thì tách hàm/service.
8. **Trang công khai trên web phải render phía server** và có metadata, canonical, JSON-LD theo `docs/conventions/seo.md`.
9. **Không commit bí mật.** Biến môi trường mới phải thêm vào `.env.example` (không có giá trị thật) của thư mục tương ứng.
10. **Không để file rác**: không `*_bk*`, `*.bak`, code comment-out dài, file thử nghiệm. Dùng git để giữ lịch sử.
11. **Code liên quan tiền, quyền, xác thực phải có test** trước khi merge.

## Ngôn ngữ

- Code, tên biến, tên file, commit message, comment trong code: **tiếng Anh**.
- Nội dung hiển thị cho người dùng: **tiếng Việt** (chỉ hỗ trợ tiếng Việt, không cần i18n). Gom chuỗi hiển thị vào file hằng số/messages của từng app, không rải trong logic.
- Tài liệu trong `docs/`: tiếng Việt, giữ nguyên thuật ngữ kỹ thuật tiếng Anh.

## Công cụ chung

- Node.js 24 LTS (`.nvmrc`; chạy `nvm use` trong repo), **pnpm** (mỗi thư mục cài riêng, không dùng workspace chia sẻ code).
- TypeScript `strict: true` ở cả ba thư mục.
- ESLint + Prettier. Không tắt lint khi build.
- Múi giờ: lưu UTC (`timestamptz`), hiển thị `Asia/Ho_Chi_Minh`.

## Quy trình làm việc

- Git, commit, PR: `docs/conventions/git.md`.
- Thêm endpoint: skill `new-api-endpoint`. Đổi schema: skill `db-migration`. Trang công khai trên web: skill `seo-page`. Đụng tới tiền: skill `payment-flow`. Màn hình app: skill `mobile-screen`. Làm một use case trọn vẹn: skill `implement-use-case`.
- Khi thay đổi API: cập nhật OpenAPI, sinh lại client ở web và mobile trong cùng PR (hoặc ghi rõ PR theo sau).
- Khi đưa ra một quyết định kỹ thuật mới: ghi vào `docs/decisions.md`.

## Quy ước chi tiết

- `docs/conventions/git.md`
- `docs/conventions/api.md`
- `docs/conventions/database.md`
- `docs/conventions/security.md`
- `docs/conventions/payments.md`
- `docs/conventions/seo.md`
- `docs/conventions/testing.md`
- `docs/conventions/ui.md` (theme, token, component giao diện)
