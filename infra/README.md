# infra

| Thư mục / file | Chạy ở đâu | Nội dung |
|---|---|---|
| `docker-compose.dev.yml` | Máy dev | PostgreSQL 16 + Redis 7 |
| `app/` | VPS-APP | caddy, web, api, redis; `deploy.sh`; `Caddyfile` |
| `db/` | VPS-DB | PostgreSQL 16; tạo user; `backup.sh` |
| `../.github/workflows/` | GitHub Actions | kiểm tra, build image, deploy |
| `../.sops.yaml` | Máy dev | quy tắc mã hoá `.env` bằng SOPS + age |

Kiến trúc: `docs/architecture.md`. Quyết định: `docs/decisions.md` (T24–T35).

## Dev

```bash
docker compose -f infra/docker-compose.dev.yml up -d --wait   # chạy
docker compose -f infra/docker-compose.dev.yml down           # dừng (giữ dữ liệu)
docker compose -f infra/docker-compose.dev.yml down -v        # dừng và xoá dữ liệu
```

## Production: cài đặt lần đầu

Làm theo thứ tự. Thay `DEPLOY_DIR` bằng thư mục bạn chọn trên VPS-APP, ví dụ `/opt/nhadepqua`.

### 1. Khoá mã hoá (SOPS + age), trên máy dev
1. Cài `age` và `sops`. Tạo cặp khoá: `age-keygen -o age-key.txt` (file này **không** commit; cất vào trình quản lý mật khẩu).
2. Thay `age1REPLACE_WITH_YOUR_AGE_PUBLIC_KEY` trong `.sops.yaml` bằng dòng `public key: age1...`.
3. Tạo `infra/app/.env` và `infra/db/.env` từ các file `.env.example`, điền mật khẩu mạnh (mỗi mật khẩu khác nhau).
4. Mã hoá rồi commit file `.env.enc` (không commit `.env`):
   ```bash
   sops --encrypt --input-type dotenv --output-type dotenv infra/app/.env > infra/app/.env.enc
   sops --encrypt --input-type dotenv --output-type dotenv infra/db/.env  > infra/db/.env.enc
   ```

### 2. Cả hai VPS (Nhân Hoà)
- Cài Docker Engine + Docker Compose plugin, `sops`; tạo user deploy (không dùng root), đăng nhập SSH bằng khoá, tắt đăng nhập root và mật khẩu, bật `fail2ban`.
- Tường lửa `ufw`: mặc định chặn chiều vào, chỉ mở SSH (22). Không cần mở 80/443 bằng `ufw`: cổng Docker công bố đi vòng qua `ufw`, nên việc chỉ nhận Cloudflare được làm trong Caddy (`abort` khi IP không thuộc Cloudflare).
- Xác nhận hai VPS cùng trung tâm dữ liệu và ghi lại IP nội bộ của mỗi máy.

### 3. VPS-DB
1. Chép thư mục `infra/db/` lên máy, ví dụ `/opt/nhadepqua/db/`; giải mã: `SOPS_AGE_KEY=... sops --decrypt --input-type dotenv --output-type dotenv .env.enc > .env`, `chmod 600 .env`.
2. `docker compose up -d --wait`. Lần chạy đầu, `initdb/01-roles.sh` tạo 3 user (`migrator`, `app`, `readonly`) và giới hạn kết nối chỉ từ IP nội bộ của VPS-APP.
   (Đổi IP VPS-APP về sau: sửa `pg_hba.conf` trong volume rồi `docker compose exec postgres psql -U <superuser> -d <db> -c "select pg_reload_conf()"`.)
3. Tạo bucket R2 riêng cho sao lưu (khác bucket ảnh), bật lifecycle trên Cloudflare: giữ 7 bản hằng ngày, 4 hằng tuần, 6 hằng tháng.
4. Cron sao lưu (đường dẫn theo nơi bạn đặt):
   `15 2 * * * cd /opt/nhadepqua/db && ./backup.sh >> backups/backup.log 2>&1`
5. Chạy `./backup.sh` một lần bằng tay, kiểm tra file xuất hiện trên R2.

### 4. Cloudflare
- DNS: `nhadepqua.com.vn`, `www`, `api` trỏ về IP công khai VPS-APP, bật proxy (đám mây cam).
- SSL/TLS: chế độ **Full (strict)**. Tạo **Origin Certificate** cho `nhadepqua.com.vn` và `*.nhadepqua.com.vn`; đặt lên VPS-APP tại `DEPLOY_DIR/app/certs/origin.pem` và `origin-key.pem` (`chmod 600` cho key; không commit).
- Email: thêm bản ghi SPF, DKIM (từ Google Workspace), DMARC.

### 5. VPS-APP
1. Tạo `DEPLOY_DIR/app/certs/` với chứng chỉ ở bước 4. Các file còn lại do GitHub Actions chép lên mỗi lần deploy.
2. Chạy `update-cloudflare-ips.sh` định kỳ (ví dụ cron hằng tuần) để cập nhật dải IP Cloudflare.

### 6. GitHub (repo → Settings)
- **Environment** `production`, với các secret:
  | Secret | Giá trị |
  |---|---|
  | `VPS_APP_HOST`, `VPS_APP_USER`, `VPS_APP_SSH_KEY` | SSH vào VPS-APP bằng user deploy |
  | `SOPS_AGE_KEY` | Khoá bí mật age (`AGE-SECRET-KEY-...`) |
  | `GHCR_USER`, `GHCR_READ_TOKEN` | Tài khoản GitHub và token chỉ có quyền `read:packages`, để VPS kéo image |
- **Variable** `DEPLOY_DIR` (ví dụ `/opt/nhadepqua`). Khi biến này chưa có, job deploy được bỏ qua: chỉ chạy kiểm tra và build image.

### 7. Deploy
- Push lên `productive`: workflow `backend` / `web` chạy kiểm tra → build image `ghcr.io/<owner>/nhadepqua-{backend,web}:<sha>` → SSH vào VPS-APP chạy `deploy.sh`.
- `deploy.sh api <tag>`: giải mã `.env` → kéo image → **chạy migration bằng user `migrator`** → cập nhật `api` (chờ healthy) → xoá `.env` đã giải mã.
- Deploy tay (trên VPS-APP): `SOPS_AGE_KEY=... GHCR_USER=... GHCR_READ_TOKEN=... ./deploy.sh web <tag>`.
- Quay lại phiên bản cũ: chạy `deploy.sh` với tag (sha) trước đó. Migration không tự quay lại: chỉ dùng migration tương thích ngược (`docs/conventions/database.md`).

## Sao lưu và khôi phục

Hiện tại: **bản sao đầy đủ hằng ngày** (`pg_dump`) lên R2, email cảnh báo khi lỗi. Mất tối đa khoảng 24 giờ dữ liệu nếu VPS-DB hỏng hoàn toàn. Mục tiêu 5 phút trong `docs/architecture.md` cần thêm lưu WAL liên tục (WAL-G hoặc pgBackRest): việc làm tiếp theo, trước khi có giao dịch tiền thật.

**Thử khôi phục mỗi tháng** (trên máy tạm, không phải production):
```bash
docker run -d --name restore-test -e POSTGRES_PASSWORD=x postgres:16
docker cp nhadepqua-<stamp>.dump restore-test:/tmp/
docker exec restore-test createdb -U postgres nhadepqua
docker exec restore-test pg_restore -U postgres -d nhadepqua --no-owner /tmp/nhadepqua-<stamp>.dump
docker exec restore-test psql -U postgres -d nhadepqua -c "select count(*) from users"
docker rm -f restore-test
```

## Đã kiểm chứng trên máy dev (2026-12-05)
- Image `backend` và `web` build được; container chạy, healthcheck đạt.
- Postgres với `initdb/01-roles.sh`: `migrator` chạy được migration; `app` đọc ghi được nhưng không tạo được bảng; `readonly` không ghi được; máy có IP khác bị `pg_hba` từ chối.
- Caddy: cấu hình hợp lệ; chuyển tiếp web/api; chặn `/api/v1/admin` ở tên miền công khai; `www` chuyển về tên miền chính; request không từ dải Cloudflare bị cắt.
- `backup.sh`: tạo bản dump đọc được; khi lỗi thì thoát mã khác 0, xoá file hỏng và gửi cảnh báo.
- Workflow qua `actionlint`; script qua `shellcheck`.

**Chưa kiểm chứng** (cần môi trường thật): workflow chạy trên GitHub, SSH/scp tới VPS, giải mã SOPS trên VPS, chứng chỉ Cloudflare Origin, tải lên R2, gửi email qua Google.
