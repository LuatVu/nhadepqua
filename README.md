# nhadepqua-platform

Nền tảng bất động sản nhadepqua.com.vn v2: web (Next.js), app iOS/Android (Expo), API (NestJS + PostgreSQL).
Luật và quy ước cho người và AI làm việc trên repo: [`CLAUDE.md`](CLAUDE.md). Nghiệp vụ: [`docs/product/USE_CASES_V2.md`](docs/product/USE_CASES_V2.md).

## Yêu cầu
- Node.js 24 LTS (`nvm use` đọc `.nvmrc`), pnpm 10
- Docker (PostgreSQL, Redis cho dev)

## Chạy dev

```bash
# 1. CSDL và Redis
docker compose -f infra/docker-compose.dev.yml up -d --wait

# 2. Backend: http://localhost:4000/api/v1/health
cd backend
cp .env.example .env
pnpm install
pnpm migration:run
pnpm start:dev

# 3. Web: http://localhost:3000
cd ../web
cp .env.example .env.local
pnpm install
pnpm dev

# 4. Mobile (Expo)
cd ../mobile
cp .env.example .env
pnpm install
pnpm start
```

Mỗi thư mục cài đặt và build độc lập; không có code dùng chung giữa web và mobile (decisions T1).
