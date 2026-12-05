# mobile: React Native (Expo)

**Trạng thái: hoãn phát triển (decisions T36: làm web trước).** Khung đã khởi tạo và chạy được; chưa làm tính năng.

Bổ sung cho `../CLAUDE.md`. Đọc thêm `../docs/conventions/security.md`, `payments.md`.

## Vai trò
App iOS + Android đầy đủ chức năng người dùng như web, **trừ**: trình thiết kế landing page (chỉ xem, xuất bản, gia hạn, xoá; Q7, Q22), trang quản trị, nhắn tin (Q6).

## Cấu trúc
```
src/
  app/              Expo Router: mỗi file là một màn hình, _layout.tsx là navigator (chỉ đặt màn hình ở đây)
    (tabs)/         tab chính: trang chủ, tìm kiếm, đăng tin, quản lý, tài khoản (khi làm)
    (auth)/         đăng nhập (khi làm)
  components/
  features/         nhóm theo nghiệp vụ (posts, wallet, projects...)
  theme/tokens.ts   token màu, bo góc, khoảng cách (cùng giá trị với web, docs/conventions/ui.md)
  lib/
    api/            client sinh từ OpenAPI
    auth/           lưu token bằng expo-secure-store, làm mới token
    iap/            RevenueCat (`react-native-purchases`): cấu hình, mua, khôi phục giao dịch
    format/         định dạng giá, SĐT, ngày (test theo docs/conventions/test-cases)
  messages/         chuỗi hiển thị tiếng Việt
app.json            cấu hình Expo (tên, scheme `nhadepqua`, plugin)
.env                EXPO_PUBLIC_API_URL (không hard-code URL API; biến EXPO_PUBLIC_* bị nhúng vào app nên không chứa bí mật)
```

Phiên bản: Expo SDK 58, React Native 0.88, Expo Router. **Đọc `AGENTS.md`** (do Expo cung cấp): API Expo thay đổi theo từng SDK, phải tra tài liệu đúng phiên bản trước khi viết code. Thêm thư viện bằng `npx expo install <gói>` (chọn phiên bản tương thích SDK), không dùng `pnpm add` trực tiếp.

## Luật riêng
- **Không dùng chung code với web** (Q1). Viết lại tiện ích cần thiết, dùng chung bộ ca kiểm thử ở `docs/conventions/test-cases/`.
- Không tính phí, quyền, trạng thái ở app. Hiển thị theo backend.
- Refresh token lưu trong `expo-secure-store`.
- Thanh toán trong app **chỉ** qua Apple IAP / Google Play Billing, dùng **RevenueCat** (decisions T13). Không có nút, link hay chữ hướng người dùng sang thanh toán trên web/PayOS.
- Gọi `Purchases.logIn(userId)` với `users.id` của hệ thống ngay sau khi đăng nhập; gọi `logOut` khi đăng xuất. Không mua khi chưa đăng nhập.
- App không tự cộng số dư hay cấp gói: backend nhận webhook từ RevenueCat rồi mới ghi sổ; app tải lại số dư/gói từ backend sau khi mua.
- Có nút "Khôi phục giao dịch" (Apple yêu cầu với gói đăng ký).
- Đăng nhập: Google, Facebook, **Apple (bắt buộc trên iOS)**. Màn hình tài khoản phải có **xoá tài khoản** (Apple yêu cầu).
- Deep link / Universal Links / App Links: link web của tin, dự án mở thẳng màn hình tương ứng.
- Ảnh: nén trước khi upload, upload thẳng lên storage bằng presigned URL do backend cấp.
- App đã phát hành không cập nhật ngay được: xử lý được trường mới/lạ trong API, hiển thị thông báo yêu cầu cập nhật khi backend báo phiên bản quá cũ.
- Màn hình mới: skill `mobile-screen`.

## Lệnh
- `pnpm install` · `pnpm start` · `pnpm ios` · `pnpm android`
- `pnpm lint` · `pnpm typecheck` · `npx expo-doctor` (chạy cả ba trước khi coi là xong)
- Chưa có: `pnpm test` (Jest + React Native Testing Library), `pnpm api:generate`; thêm khi làm use case đầu tiên.
- Build/phát hành: EAS (`npx eas-cli@latest build`, `submit`). Chưa đặt bundle ID iOS / package Android: cần chốt trước lần build đầu.
