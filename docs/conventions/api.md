# Quy ước API (backend NestJS)

## Đường dẫn
- Tiền tố phiên bản: `/api/v1/...`.
- Danh từ số nhiều, kebab-case: `/api/v1/posts`, `/api/v1/landing-pages`, `/api/v1/wallet/transactions`.
- Tài nguyên của người dùng hiện tại: `/api/v1/me/...` (ví dụ `/me/posts`, `/me/wallet`). Không đặt `userId` trong path cho tài nguyên của chính mình.
- Trang quản trị: `/api/v1/admin/...`, chỉ role quản trị truy cập.
- Webhook: `/api/v1/webhooks/{payos|revenuecat}` (app thanh toán qua RevenueCat, decisions T13).
- Hành động không phải CRUD: động từ ở cuối, `POST /api/v1/me/posts/{id}/bump`, `/renew`, `/publish`.

## Phương thức và mã trạng thái
| Hành động | Phương thức | Thành công |
|---|---|---|
| Đọc | GET | 200 |
| Tạo | POST | 201 |
| Cập nhật một phần | PATCH | 200 |
| Thay thế toàn bộ | PUT | 200 |
| Xoá (mềm) | DELETE | 204 |
| Hành động | POST | 200 hoặc 202 |

Lỗi: 400 dữ liệu sai · 401 chưa đăng nhập · 403 không có quyền / không phải chủ sở hữu · 404 không tồn tại (cũng dùng khi không muốn lộ tài nguyên của người khác) · 409 xung đột (trùng, sai trạng thái) · 402 không đủ số dư · 422 vi phạm quy tắc nghiệp vụ · 429 vượt giới hạn · 500 lỗi hệ thống.

## Định dạng dữ liệu
- JSON, khoá `camelCase`.
- Thời gian: ISO 8601 có múi giờ (`2026-11-28T06:00:00Z`).
- Tiền: số nguyên VND (`"price": 2500000000`). Không gửi tiền dạng chuỗi định dạng.
- Enum: chuỗi IN_HOA theo mã (`"status": "PUBLISHED"`). Nhãn tiếng Việt lấy từ API danh mục, client không tự map.
- ID: chuỗi (UUID). ID công khai ngắn (nếu dùng cho URL) là trường riêng.

## Bao gói phản hồi
Thành công:
```json
{ "data": { ... } }
{ "data": [ ... ], "meta": { "page": 1, "pageSize": 20, "total": 134 } }
```
Lỗi (một định dạng duy nhất cho mọi endpoint):
```json
{ "error": { "code": "INSUFFICIENT_BALANCE", "message": "Số dư không đủ để đăng tin.", "details": { ... } } }
```
- `code`: mã ổn định, IN_HOA, client dùng để xử lý.
- `message`: tiếng Việt, hiển thị được cho người dùng. Không chứa stack trace, câu SQL, tên class.
- Lỗi validation: `code = VALIDATION_ERROR`, `details.fields = [{ field, message }]`.

## Phân trang, lọc, sắp xếp
- Query: `page` (bắt đầu từ 1), `pageSize` (mặc định 20, tối đa 100), `sort=-createdAt`.
- Bộ lọc dùng tên trường rõ ràng: `provinceCode`, `wardCode`, `propertyType`, `priceMin`, `priceMax`.

## Quy tắc cài đặt
- Mỗi endpoint có DTO đầu vào với `class-validator` và DTO đầu ra riêng. Không trả entity/row DB trực tiếp.
- Controller mỏng: nhận request, gọi service, trả DTO. Không có logic nghiệp vụ trong controller.
- Lấy người dùng hiện tại bằng decorator (ví dụ `@CurrentUser()`), không đọc từ body.
- Mọi endpoint có mô tả OpenAPI (`@ApiOperation`, `@ApiResponse`), kể cả mã lỗi chính.
- Endpoint thay đổi tiền hoặc tạo giao dịch nhận header `Idempotency-Key`.
- Thay đổi phá vỡ tương thích (xoá trường, đổi kiểu): tạo `/api/v2` hoặc giữ trường cũ một thời gian. App đã phát hành không cập nhật ngay được.
