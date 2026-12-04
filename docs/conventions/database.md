# Quy ước CSDL (PostgreSQL)

## Đặt tên
- Bảng: `snake_case`, số nhiều (`posts`, `wallet_entries`, `auth_identities`).
- Cột: `snake_case`. Khoá ngoại: `<bảng số ít>_id` (`user_id`, `post_id`).
- Index: `idx_<bảng>_<cột>`; unique: `uq_<bảng>_<cột>`; check: `ck_<bảng>_<mô tả>`.

## Cột chuẩn
- `id uuid primary key`, sinh ở ứng dụng (UUIDv7, sắp xếp được theo thời gian).
- `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (cập nhật bằng trigger chung hoặc ở ứng dụng, chọn một cách và dùng thống nhất).
- Xoá mềm: cột `deleted_at timestamptz null`. Trạng thái nghiệp vụ (`DRAFT`, `PUBLISHED`, `EXPIRED`) là cột `status` riêng, không lẫn với xoá.

## Kiểu dữ liệu
- Tiền: `bigint` (đồng). Không dùng `numeric`, `real`, `double precision` cho tiền.
- Diện tích, toạ độ: `numeric(12,2)` / `double precision` cho toạ độ là chấp nhận được.
- Enum: `text` + `CHECK (status IN (...))`, không dùng kiểu `enum` của Postgres (khó sửa khi thêm giá trị).
- JSON có cấu trúc (ví dụ section của landing page): `jsonb`, có schema kiểm tra ở ứng dụng.
- Thời gian: luôn `timestamptz`.

## Full-text search
- Cột `search_vector tsvector` sinh tự động (generated column hoặc trigger) từ tiêu đề (trọng số A) và mô tả (trọng số B).
- Cấu hình `simple` + hàm `unaccent` bọc trong một hàm `IMMUTABLE` riêng (bắt buộc để dùng trong index).
- Index GIN trên `search_vector`; index GIN `gin_trgm_ops` cho trường cần tìm gần đúng (tiêu đề, tên dự án).

## Migration
- Mọi thay đổi schema qua migration trong `backend/`. Không sửa tay DB ở bất kỳ môi trường nào.
- Chỉ tiến, không sửa migration đã chạy ở môi trường chung. Sai thì viết migration mới.
- Tên file: `<số thứ tự hoặc timestamp>_<mô_tả>.sql`.
- Migration dữ liệu lớn: chạy theo lô, không khoá bảng lâu.
- Thêm cột `NOT NULL` vào bảng có dữ liệu: thêm cột nullable → điền dữ liệu → thêm ràng buộc.
- Dữ liệu danh mục (tỉnh/phường, loại BĐS, biểu phí mặc định) nạp bằng migration seed riêng.

## Truy vấn
- Mọi truy vấn có tham số hoá. Không nối chuỗi SQL từ đầu vào người dùng.
- Thao tác nhiều bảng liên quan tiền hoặc trạng thái chạy trong một transaction.
- Tránh N+1: nạp quan hệ bằng join hoặc truy vấn theo lô.
- Job cập nhật hàng loạt chạy theo lô có giới hạn (ví dụ 1000 dòng mỗi lần) bằng `WHERE id IN (SELECT ... LIMIT ...)`, vì Postgres không có `UPDATE ... LIMIT`.
