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
- Index GIN trên `search_vector`; index GIN `gin_trgm_ops` cho trường cần tìm gần đúng (tên dự án, tên đường, tên sản phẩm).
- `pg_trgm` bắt lỗi chính tả kém với âm tiết tiếng Việt ngắn (đã kiểm chứng, xem `docs/database/README.md`). Không dựa vào nó để sửa lỗi gõ ở ô tìm kiếm chính.
- Schema hiện tại: migration trong `backend/src/database/migrations/`; giải thích thiết kế: `docs/database/README.md`.

## Migration
- Mọi thay đổi schema qua migration trong `backend/`. Không sửa tay DB ở bất kỳ môi trường nào.
- Chỉ tiến, không sửa migration đã chạy ở môi trường chung. Sai thì viết migration mới.
- Tên file: `<số thứ tự hoặc timestamp>_<mô_tả>.sql`.
- Migration dữ liệu lớn: chạy theo lô, không khoá bảng lâu.
- Thêm cột `NOT NULL` vào bảng có dữ liệu: thêm cột nullable → điền dữ liệu → thêm ràng buộc.
- Dữ liệu danh mục (tỉnh/phường, loại BĐS, biểu phí mặc định) nạp bằng migration seed riêng.

## TypeORM (decisions T7)

**Migration**
- `synchronize: false` ở **mọi môi trường**, kể cả dev. Schema chỉ đổi qua migration.
- Migration là file TypeScript trong `backend/src/database/migrations/`, tên `{timestamp}-{TenMoTa}.ts`, thân viết **SQL thuần** bằng `queryRunner.query(...)`, có cả `up` và `down`.
- Được dùng `migration:generate` để gợi ý, nhưng phải đọc lại và sửa tay. TypeORM không hiểu đầy đủ hàm, trigger, cột sinh tự động, index một phần, index biểu thức: những thứ này luôn viết tay.
- Index, ràng buộc chỉ khai báo trong migration (không phải trong entity) thì đánh dấu `synchronize: false` trên decorator nếu có khai báo trong entity, để `migration:generate` không đòi xoá.

**Entity**
- Khoá chính: `@PrimaryColumn('uuid')`, giá trị UUIDv7 sinh ở ứng dụng (thư viện `uuid`, hàm `v7`). **Không** dùng `@PrimaryGeneratedColumn('uuid')` (sinh UUIDv4 ở DB).
- Cột `public_id` (identity): khai báo chỉ đọc (`insert: false, update: false`), giá trị do DB sinh.
- Cột sinh tự động (`search_vector`, `price_per_m2`, `vip_rank`): khai báo `insert: false, update: false` (và `select: false` cho `search_vector`); biểu thức nằm trong migration.
- Enum dạng `text` + `CHECK`: entity dùng kiểu union của TypeScript (`'DRAFT' | 'PUBLISHED' | ...`), `CHECK` nằm trong migration.
- **`bigint` và `numeric` được driver `pg` trả về dạng chuỗi.** Bắt buộc dùng transformer chung:
  - tiền (`bigint`): chuyển sang `number`, kiểm tra `Number.isSafeInteger` (giới hạn khoảng 9 triệu tỷ đồng, đủ dùng), lỗi thì ném exception;
  - `numeric` (diện tích, toạ độ, trọng số %): chuyển sang `number`.
  Không để chuỗi tiền lọt vào logic nghiệp vụ (cộng chuỗi sẽ ra kết quả sai mà không báo lỗi).
- `timestamptz` ↔ `Date`, luôn UTC.

**Transaction và khoá dòng**
- Thao tác tiền, lượt gói: `dataSource.transaction(async (manager) => ...)`, khoá dòng bằng `.setLock('pessimistic_write')` (sinh `SELECT ... FOR UPDATE`).
- Repository và query builder bên trong transaction phải lấy từ `manager` của transaction đó, không dùng repository inject sẵn (sẽ chạy ngoài transaction).
- Không dùng `save()` cho bảng sổ cái; dùng `insert()` (bảng chỉ thêm).

**Truy vấn**
- Truy vấn danh sách, tìm kiếm full-text, báo cáo: dùng query builder hoặc SQL thuần có tham số; không nạp quan hệ thừa (tránh `relations` lồng nhiều cấp).
- Không dùng `eager: true` trên quan hệ.

## Truy vấn
- Mọi truy vấn có tham số hoá. Không nối chuỗi SQL từ đầu vào người dùng.
- Thao tác nhiều bảng liên quan tiền hoặc trạng thái chạy trong một transaction.
- Tránh N+1: nạp quan hệ bằng join hoặc truy vấn theo lô.
- Job cập nhật hàng loạt chạy theo lô có giới hạn (ví dụ 1000 dòng mỗi lần) bằng `WHERE id IN (SELECT ... LIMIT ...)`, vì Postgres không có `UPDATE ... LIMIT`.
