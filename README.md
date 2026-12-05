# nhadepqua-platform

Nền tảng bất động sản nhadepqua.com.vn v2: web (Next.js), app iOS/Android (Expo), API (NestJS + PostgreSQL).
Luật và quy ước cho người và AI làm việc trên repo: [`CLAUDE.md`](CLAUDE.md). Nghiệp vụ: [`docs/product/USE_CASES_V2.md`](docs/product/USE_CASES_V2.md).

## Yêu cầu
- Node.js 24 LTS (`nvm use` đọc `.nvmrc`), pnpm 10
- Docker (PostgreSQL, Redis cho dev)

## Chạy dev

```bash
# Chạy và xem log ngay trong terminal (Ctrl+C dừng API và web)
./scripts/dev.sh            # CSDL + API + web
./scripts/dev.sh web        # chỉ web (http://localhost:3000)
./scripts/dev.sh api        # CSDL + API (http://localhost:4000/api/v1, Swagger: /api/docs)

# Chạy nền: terminal trả lại ngay, log ghi vào .dev/logs/
./scripts/dev.sh up         # CSDL + API + web (hoặc: up web / up api)
./scripts/dev.sh status     # cái gì đang chạy
./scripts/dev.sh logs       # xem log (hoặc: logs api / logs web); Ctrl+C chỉ thoát xem log
./scripts/dev.sh down       # dừng API và web chạy nền

# CSDL và kiểm tra
./scripts/dev.sh db         # chỉ bật PostgreSQL + Redis
./scripts/dev.sh db-stop    # tắt PostgreSQL + Redis (giữ dữ liệu)
./scripts/dev.sh reset-db   # xoá CSDL local, tạo lại, chạy migration
./scripts/dev.sh seed       # nạp tin demo và ảnh hero mẫu
./scripts/dev.sh check      # lint, typecheck, test cho backend và web
```

Script tự chuyển sang Node 24 (`.nvmrc`), tạo `.env` từ `.env.example` nếu chưa có, cài thư viện khi lockfile thay đổi, bật Docker và chạy migration.
Mobile (đang hoãn, decisions T36): `cd mobile && cp .env.example .env && pnpm install && pnpm start`.

Mỗi thư mục cài đặt và build độc lập; không có code dùng chung giữa web và mobile (decisions T1).

## Nguồn ảnh

Ảnh mẫu khối hero trang chủ (`web/public/hero-samples/`) lấy từ Unsplash (Unsplash License, dùng thương mại miễn phí). Tác giả và đường dẫn từng ảnh: [docs/brand/hero-credits.md](docs/brand/hero-credits.md). Nguồn ảnh chỉ ghi trong mã nguồn, không hiển thị trên giao diện.
