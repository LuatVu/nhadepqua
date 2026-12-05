# Quy ước bảo mật

## Xác thực
- Đăng nhập Google/Facebook/Apple: backend xác minh token của nhà cung cấp **một lần** khi đăng nhập, rồi cấp JWT nội bộ. Không chấp nhận token của nhà cung cấp ở các request API khác.
- Access token: ngắn hạn (khoảng 15 phút). Refresh token: dài hạn, lưu dạng băm trong DB, xoay vòng mỗi lần dùng, thu hồi khi đăng xuất, xoá tài khoản, hoặc phát hiện dùng lại token cũ.
- Web: lưu token trong cookie `httpOnly`, `Secure`, `SameSite=Lax`. Không lưu trong `localStorage`. Chi tiết: T41 (cookie `ndq_at`/`ndq_rt`, BFF `/api/bff`, chỉ cho `me/*` và `uploads/*`; request ghi phải cùng origin).
- Cài đặt: `@nestjs/authentication` (guard toàn cục, `@Public()`), refresh token lưu băm SHA-256 ở bảng `refresh_tokens`, dùng lại token đã xoay vòng thì thu hồi cả họ token. Đăng nhập thử `POST /auth/dev` chỉ khi `DEV_LOGIN_ENABLED=true`, app từ chối khởi động nếu bật ở production.
- Email trùng tài khoản khác: trả `409 ACCOUNT_LINK_REQUIRED` (email che bớt), không tự gộp. Chỉ so email đã xác minh và không phải relay của Apple.
- Refresh token của Apple lưu mã hoá AES-256-GCM (`TOKEN_ENCRYPTION_KEY`), dùng để thu hồi khi xoá tài khoản.
- Giới hạn tần suất (`@nestjs/throttler`, theo user nếu đã đăng nhập, không thì theo IP do web chuyển tiếp qua `X-Forwarded-For`, chỉ tin proxy loopback/mạng nội bộ): đăng nhập 10/phút, tải ảnh 60/phút, tạo tin 20/giờ.
- Mobile: lưu refresh token trong `expo-secure-store`. Không lưu trong AsyncStorage.
- Định danh người dùng: bảng `auth_identities(provider, provider_user_id, user_id)`. Gộp tài khoản chỉ khi người dùng xác nhận (phương án C). Không gộp theo email relay của Apple.

## Phân quyền
- Mặc định mọi endpoint yêu cầu đăng nhập; endpoint công khai phải đánh dấu rõ (ví dụ decorator `@Public()`).
- `userId` lấy từ token. Truy vấn tài nguyên riêng luôn kèm điều kiện chủ sở hữu (`WHERE id = $1 AND user_id = $2`), không lấy theo id rồi mới kiểm tra.
- Không phải chủ sở hữu: trả 404 (không lộ sự tồn tại) hoặc 403, chọn thống nhất theo từng loại tài nguyên.
- API quản trị (`/admin`) kiểm tra role ở guard; mọi thao tác quản trị thay đổi dữ liệu ghi nhật ký (ai, khi nào, cái gì, lý do).

## Dữ liệu đầu vào
- Validate mọi đầu vào bằng DTO. Danh sách giá trị (enum, mã tỉnh/phường) kiểm tra theo danh mục trong DB.
- Nội dung do người dùng nhập (mô tả tin, landing page) được làm sạch trước khi render HTML. Markdown render với danh sách thẻ cho phép.
- Upload ảnh: chỉ jpg/png/webp, kiểm tra magic bytes ở server, giới hạn dung lượng, không cho SVG. Tên file trên storage do server sinh.

## Dữ liệu ra
- Không trả email, số điện thoại riêng của người dùng ở API công khai, trừ SĐT liên hệ người dùng đã chọn hiển thị.
- Lỗi trả cho client không chứa stack trace, SQL, đường dẫn nội bộ.
- Log không ghi token, mật khẩu, số thẻ, nội dung webhook có dữ liệu nhạy cảm (che bớt).

## Hạ tầng
- Bí mật qua biến môi trường hoặc trình quản lý bí mật; `.env` không commit, `.env.example` không có giá trị thật.
- Giới hạn tần suất (rate limit) cho đăng nhập, tạo tin, gọi AI, webhook công khai.
- Webhook thanh toán: kiểm chữ ký trước mọi việc khác (PayOS: HMAC-SHA256 bằng checksum key, so sánh thời gian hằng); không tin số tiền trong webhook nếu không khớp đơn; mỗi sự kiện ghi `webhook_events` một lần (T47).
- CORS: chỉ cho domain web chính thức và môi trường dev.
- Trang quản trị: bắt buộc tài khoản có role, khuyến nghị thêm xác thực hai lớp.
