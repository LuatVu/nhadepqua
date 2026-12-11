# web: Next.js App Router

Bổ sung cho `../CLAUDE.md`. Đọc thêm `../docs/conventions/ui.md` (bắt buộc trước khi làm giao diện), `seo.md`, `security.md`.

## Vai trò
- Trang công khai (SEO là ưu tiên số 1): trang chủ, danh sách, chi tiết tin, dự án, môi giới/doanh nghiệp, bài viết.
- Trang người dùng: đăng tin, quản lý tin, ví, gói, hồ sơ.
- Trình thiết kế landing page (chỉ desktop, Q7).
- Trang quản trị `/admin` (chỉ có trên web).

## Cấu trúc
```
src/
  app/
    (public)/       trang công khai, Server Component, có generateMetadata
    (account)/      trang người dùng, noindex
    admin/          trang quản trị, noindex, kiểm tra role
    api/            route handler mỏng (đăng nhập, cookie, proxy khi cần)
    sitemap.xml/, robots.ts
  components/       UI dùng lại
  features/         nhóm theo nghiệp vụ (posts, wallet, projects...), gồm component + hook + gọi API
  lib/
    api/            client sinh từ OpenAPI + lớp gọi chung (xử lý lỗi, token)
    seo/            hàm sinh metadata, JSON-LD
    format/         định dạng giá, SĐT, ngày (test theo docs/conventions/test-cases)
  messages/         chuỗi hiển thị tiếng Việt
```

## Luật riêng
- Mặc định Server Component. Chỉ dùng `"use client"` cho phần cần tương tác, đặt ở lá của cây component.
- Không chọn giao diện mobile/desktop bằng JavaScript; responsive bằng CSS.
- Gọi backend bằng client sinh từ OpenAPI. Không viết tay types của API, không gọi `fetch` thô rải rác.
- Token: cookie `httpOnly`; client component không đọc token.
- Trang cần đăng nhập nằm trong `app/(account)/` (noindex), thêm segment vào `SIGNED_IN_SEGMENTS` trong `src/lib/routes.ts`; `proxy.ts` lo làm mới token. Dữ liệu đọc ở server qua `src/lib/api/me.ts` + `withSession()`; client component gọi `bff` (`src/lib/api/bff.ts`, typed, đi qua `/api/bff`). Sau khi đổi trạng thái tin, BFF làm mới cache công khai (T41, T44). Thao tác trả phí gửi header `Idempotency-Key` (một UUID cho mỗi lần mở hộp thoại xác nhận, BFF chuyển tiếp). Webhook PayOS vào `/api/webhooks/payos` rồi chuyển nguyên body sang API (T47).
- Trang của một vai trò (nhà thiết kế `/thiet-ke`, quản trị `/admin`): đọc dữ liệu bằng `withRole()` (`src/lib/auth/role-page.ts`), API trả 403 thì hiện `<Forbidden>`; menu chỉ ẩn/hiện theo `roles` của `/me`, API luôn kiểm tra lại (T54). Ghi nào làm đổi trang công khai (tin, mẫu nhà, khoá tài khoản, phí/gói, danh mục, ảnh nền, SEO) thì khai báo tag cần làm mới trong `PUBLIC_WRITES` của `src/app/api/bff/[...path]/route.ts`. Chuỗi hiển thị của trang quản trị: `src/features/admin/messages.ts`. Nhân viên (ADMIN, MODERATOR) vào thẳng `/admin` khi đăng nhập hoặc mở trang chủ từ ngoài site (`src/lib/auth/staff.ts`, `proxy.ts`, T64).
- Không tính phí, quyền, trạng thái ở web. Hiển thị theo dữ liệu backend trả về (ví dụ backend trả `bumpFee`, web chỉ hiển thị).
- Một form dùng chung cho tạo và sửa (ví dụ tin đăng), không tách hai bản mobile/desktop.
- Trang công khai mới: skill `seo-page`.

## Giao diện (theme)
- Theme: **theo theme của dự án cũ** (xanh dương `#0065FF` / `#003E9C`, Roboto, bo góc 8–12 px, icon VIP cũ). Chi tiết và token: `../docs/conventions/ui.md`.
- Styling bằng Tailwind CSS 4; token khai báo một lần trong `src/app/globals.css` (`@theme`), component chỉ dùng token (ví dụ `bg-action`, `text-price`, `rounded-md`). Không viết mã màu hex, cỡ chữ, bóng đổ trực tiếp trong component.
- Không gradient, không emoji làm icon. Icon chung dùng `lucide-react` (tìm trên iconbuddy.com, bộ Lucide); icon không có trong Lucide lấy theo mục Icon của `../docs/conventions/ui.md`. Logo và icon VIP lấy từ `public/brand/` (chép từ `../docs/brand/` khi khởi tạo).
- Font Roboto nạp qua `next/font`.
- Danh mục (tỉnh, phường, loại BĐS) lấy từ API danh mục, cache phía server; không khai báo lại trong code web.

## Phiên bản
Next.js 16 (App Router, `cacheComponents`), React 19, Tailwind CSS 4, TypeScript. **Đọc `AGENTS.md`** (do Next.js sinh): API có thay đổi so với các bản trước, tra tài liệu đi kèm trong `node_modules/next/dist/docs/` trước khi viết code.

## Lệnh
- `pnpm install` · `pnpm dev` · `pnpm build` · `pnpm start` (chạy bản standalone giống Docker; cần `pnpm build` trước)
- `pnpm lint` · `pnpm typecheck` (chạy `next typegen` rồi `tsc`)
- `pnpm test`: Vitest + Testing Library (file `src/**/*.test.tsx`). Server Component async không test được bằng Vitest: dùng e2e.
- `pnpm test:e2e`: Playwright (thư mục `e2e/`), tự build và chạy bản standalone, test cả giao diện desktop và mobile. Lần đầu: `pnpm exec playwright install chromium`.
- `pnpm api:generate`: sinh `src/lib/api/schema.d.ts` từ `../backend/openapi.json` (chạy `pnpm openapi:generate` ở backend trước). Dữ liệu công khai đọc qua `src/lib/api/public.ts` (hàm `"use cache"`), gọi bên dưới `<Suspense>` để `next build` không cần backend.
- e2e cần backend + `pnpm seed:dev` cho phần có dữ liệu; thiếu backend thì các test đó tự bỏ qua.
- Docker image: `web/Dockerfile` (build trên CI, deploy bằng `infra/app/deploy.sh`).
- Biến môi trường: `.env.example` → `.env.local`.

## Điều hướng
- Mục menu và nhóm của footer khai báo một lần ở `src/components/nav-links.ts` (T71); header dùng `DesktopNav`/`MobileNav` (`site-nav.tsx`). Trang công khai mới cần có trong menu thì thêm ở đó.

## Landing page (đợt 5)
- Trang công khai trong `src/features/projects/` (dựng qua `app/[slug]` và `app/[slug]/tin-dang`), trình soạn và trang quản lý trong `src/features/my-landing/` (`/landing-page`, `/khach-dang-ky`). Trình soạn chỉ hiện trên màn hình `lg` trở lên (Q7).
- Form đăng ký tư vấn và đếm lượt xem không cần đăng nhập: trình duyệt gọi `/api/landing/{kind}/{id}/{leads|views}` (kiểm tra cùng nguồn, chuyển IP), không đi qua BFF.
- Bản đồ: Leaflet + OSM trong trình soạn (nạp động, chỉ phía client); trang công khai dùng Google Maps Embed với `GOOGLE_MAPS_EMBED_KEY` (T68).
