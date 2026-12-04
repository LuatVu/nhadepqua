# Quy ước kiểm thử

## Bắt buộc có test trước khi merge
- Tiền, ví, gói, thứ tự trả phí (BR-01), webhook thanh toán.
- Xác thực, liên kết tài khoản, kiểm tra chủ sở hữu (thử truy cập tài nguyên của người khác phải bị chặn).
- Job định kỳ (hết hạn tin, reset gói, sitemap).
- Hàm tạo slug, định dạng giá, kiểm tra SĐT Việt Nam (web và mobile dùng **cùng bộ ca kiểm thử** ở `docs/conventions/test-cases/` vì không chia sẻ code).

## Backend (NestJS)
- Unit test cho service (Jest). Không mock CSDL trong test liên quan tiền hoặc truy vấn phức tạp.
- Integration test với PostgreSQL thật (Testcontainers hoặc DB test trong docker-compose), chạy migration từ đầu.
- E2E test cho endpoint quan trọng (Supertest): đăng nhập, đăng tin, trừ phí, webhook.
- Test đồng thời cho ledger: chạy song song nhiều request trừ tiền trên cùng ví.

## Web (Next.js)
- Unit/component test (Vitest hoặc Jest + Testing Library) cho logic hiển thị.
- E2E (Playwright) cho luồng chính: tìm kiếm, xem tin, đăng nhập, đăng tin, nạp tiền (sandbox).
- Kiểm tra SEO tự động cho mẫu trang: có title, description, canonical, JSON-LD hợp lệ, mã trạng thái đúng (404/410).

## Mobile (Expo)
- Unit/component test (Jest + React Native Testing Library).
- Luồng IAP/Play Billing kiểm tra trên môi trường sandbox của Apple/Google trước mỗi lần phát hành.

## Chung
- Test đặt tên mô tả hành vi: `it('rejects bump when post belongs to another user')`.
- CI chạy lint, type-check, test cho thư mục có thay đổi. Không merge khi CI đỏ.
- Dữ liệu test không dùng dữ liệu thật của người dùng.
