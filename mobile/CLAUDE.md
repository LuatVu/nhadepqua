# mobile: React Native (Expo)

Bổ sung cho `../CLAUDE.md`. Đọc thêm `../docs/conventions/security.md`, `payments.md`.

## Vai trò
App iOS + Android đầy đủ chức năng người dùng như web, **trừ**: trình thiết kế landing page (chỉ xem, xuất bản, gia hạn, xoá; Q7, Q22), trang quản trị, nhắn tin (Q6).

## Cấu trúc
```
app/                Expo Router (màn hình theo file)
  (tabs)/           tab chính: trang chủ, tìm kiếm, đăng tin, quản lý, tài khoản
  (auth)/           đăng nhập
src/
  components/
  features/         nhóm theo nghiệp vụ (posts, wallet, projects...)
  lib/
    api/            client sinh từ OpenAPI
    auth/           lưu token bằng expo-secure-store, làm mới token
    iap/            In-App Purchase / Play Billing
    format/         định dạng giá, SĐT, ngày (test theo docs/conventions/test-cases)
  messages/         chuỗi hiển thị tiếng Việt
app.config.ts       cấu hình theo môi trường (không hard-code URL API)
```

## Luật riêng
- **Không dùng chung code với web** (Q1). Viết lại tiện ích cần thiết, dùng chung bộ ca kiểm thử ở `docs/conventions/test-cases/`.
- Không tính phí, quyền, trạng thái ở app. Hiển thị theo backend.
- Refresh token lưu trong `expo-secure-store`.
- Thanh toán trong app **chỉ** qua Apple IAP / Google Play Billing. Không có nút, link hay chữ hướng người dùng sang thanh toán trên web/PayOS. App gửi biên lai lên backend để xác minh; không tự cộng số dư.
- Đăng nhập: Google, Facebook, **Apple (bắt buộc trên iOS)**. Màn hình tài khoản phải có **xoá tài khoản** (Apple yêu cầu).
- Deep link / Universal Links / App Links: link web của tin, dự án mở thẳng màn hình tương ứng.
- Ảnh: nén trước khi upload, upload thẳng lên storage bằng presigned URL do backend cấp.
- App đã phát hành không cập nhật ngay được: xử lý được trường mới/lạ trong API, hiển thị thông báo yêu cầu cập nhật khi backend báo phiên bản quá cũ.
- Màn hình mới: skill `mobile-screen`.

## Lệnh (cập nhật khi khởi tạo dự án)
- `pnpm install` · `pnpm start` · `pnpm ios` · `pnpm android`
- `pnpm lint` · `pnpm typecheck` · `pnpm test`
- `pnpm api:generate`
- Build/phát hành: EAS (`eas build`, `eas submit`)
