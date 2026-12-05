# infra

## Môi trường dev (đã có)

`docker-compose.dev.yml`: PostgreSQL 16 + Redis 7 cho máy dev. Mật khẩu trong file chỉ dùng cho dev, khớp `backend/.env.example`.

```bash
docker compose -f infra/docker-compose.dev.yml up -d --wait   # chạy
docker compose -f infra/docker-compose.dev.yml down           # dừng (giữ dữ liệu)
docker compose -f infra/docker-compose.dev.yml down -v        # dừng và xoá dữ liệu
```

## Production (chưa làm)

Theo `docs/architecture.md`: `docker-compose.app.yml` (caddy, web, api, worker, redis) cho VPS-APP, cài đặt PostgreSQL trên VPS-DB, `Caddyfile`, Dockerfile cho `backend/` và `web/`, workflow GitHub Actions, file bí mật mã hoá SOPS + age. Bí mật không commit; dùng `.env.example` để mô tả biến cần có.
