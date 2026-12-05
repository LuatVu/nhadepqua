---
name: db-migration
description: Tạo hoặc sửa schema PostgreSQL của nhadepqua-platform bằng migration (bảng, cột, index, full-text search, trigger, dữ liệu danh mục). Dùng mỗi khi thay đổi cấu trúc CSDL hoặc nạp dữ liệu seed.
---

# Migration CSDL

Đọc trước: `docs/conventions/database.md` (đặc biệt phần TypeORM), `docs/database/README.md`.

## Các bước
1. Mô tả thay đổi và lý do (use case liên quan).
2. Tạo migration TypeORM mới (`pnpm migration:create <TenMoTa>`), viết SQL thuần trong `up` và `down`. **Không sửa migration đã chạy** ở môi trường chung. Nếu dùng `migration:generate` để gợi ý thì đọc lại và sửa tay.
3. Viết schema theo quy ước:
   - Bảng số nhiều `snake_case`, `id uuid`, `created_at`, `updated_at` (`timestamptz`), `deleted_at` nếu xoá mềm.
   - Tiền `bigint`. Enum là `text` + `CHECK`. JSON có cấu trúc là `jsonb`.
   - Khoá ngoại có index. Đặt tên index/ràng buộc theo quy ước.
4. Full-text search (nếu có): cột `search_vector` sinh tự động, hàm `unaccent` bọc `IMMUTABLE`, index GIN; `pg_trgm` cho tìm gần đúng.
5. Bảng có dữ liệu: thêm cột `NOT NULL` theo 3 bước (thêm nullable → điền dữ liệu → thêm ràng buộc); cập nhật lớn chạy theo lô.
6. Cập nhật entity TypeORM cho khớp migration: khoá chính `@PrimaryColumn('uuid')` (UUIDv7 sinh ở ứng dụng); cột sinh tự động và `public_id` khai báo `insert: false, update: false`; cột `bigint`/`numeric` dùng transformer chung.
7. Chạy migration trên **DB sạch** (từ đầu) và trên DB có dữ liệu mẫu.
8. Chạy test integration.

## Kiểm tra trước khi xong
- [ ] Không có kiểu float/numeric cho tiền.
- [ ] Không dùng kiểu `enum` của Postgres.
- [ ] Không có `UPDATE ... LIMIT` (không hợp lệ trên Postgres); cập nhật theo lô bằng subquery.
- [ ] Migration chạy được từ đầu trên DB trống, và `migration:revert` chạy được.
- [ ] `synchronize` vẫn tắt.
- [ ] Đã ghi chú trong PR nếu migration khoá bảng hoặc chạy lâu.
