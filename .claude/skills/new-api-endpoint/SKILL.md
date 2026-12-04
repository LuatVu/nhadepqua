---
name: new-api-endpoint
description: Thêm hoặc sửa một endpoint REST trong backend NestJS của nhadepqua-platform. Dùng khi tạo controller/route mới, thêm hành động cho tài nguyên (đăng tin, đẩy tin, gia hạn...), hoặc đổi request/response của API.
---

# Thêm endpoint API

Đọc trước: `docs/conventions/api.md`, `docs/conventions/security.md`, use case liên quan trong `docs/product/`.

## Các bước
1. **Xác định use case** (mã UC-...) và quy tắc nghiệp vụ (BR-...). Nếu không có use case hoặc yêu cầu mâu thuẫn, hỏi lại trước khi code.
2. **Thiết kế đường dẫn** theo `api.md`: `/api/v1/...`, tài nguyên của chính người dùng đặt dưới `/me/...`, hành động là `POST .../{id}/<động-từ>`.
3. **DTO**: tạo DTO đầu vào (`class-validator`) và DTO đầu ra. Không trả entity/row DB.
4. **Controller**: mỏng; lấy người dùng bằng `@CurrentUser()`; endpoint công khai đánh dấu `@Public()`; quản trị dùng `@Roles(...)`.
5. **Service**:
   - Truy vấn tài nguyên riêng luôn kèm chủ sở hữu (`id` + `userId`).
   - Lỗi nghiệp vụ ném exception có `code`; không trả object lỗi.
   - Đụng tiền/lượt gói: gọi `LedgerService` / `PackagesService`, đọc skill `payment-flow`.
   - Thao tác nhiều bảng: một transaction.
6. **OpenAPI**: `@ApiOperation`, `@ApiResponse` cho mã thành công và mã lỗi chính.
7. **Test**:
   - Happy path.
   - Người dùng khác gọi trên tài nguyên không phải của mình bị chặn (404/403).
   - Dữ liệu sai trả `VALIDATION_ERROR`.
   - Nếu có tiền: test theo `payments.md`.
8. **Sinh lại hợp đồng**: chạy lệnh xuất OpenAPI; nhắc sinh lại client ở `web/` và `mobile/`.

## Kiểm tra trước khi xong
- [ ] Không có `userId` lấy từ body/query/path cho tài nguyên của chính người dùng.
- [ ] Không có logic nghiệp vụ trong controller.
- [ ] Lỗi trả đúng định dạng `{ error: { code, message } }`, message tiếng Việt.
- [ ] Không lặp logic đã có ở service khác.
- [ ] Lint, typecheck, test qua.
