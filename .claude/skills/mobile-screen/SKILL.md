---
name: mobile-screen
description: Tạo hoặc sửa một màn hình trong app React Native (Expo) của nhadepqua-platform. Dùng khi thêm màn hình, luồng điều hướng, form, hoặc tính năng mua trong app.
---

# Màn hình app (Expo)

Đọc trước: `mobile/CLAUDE.md`, use case liên quan (cột Nền tảng phải có `A`, `iOS` hoặc `And`).

## Các bước
1. Kiểm tra use case có hỗ trợ trên app không (trình thiết kế landing page, quản trị, nhắn tin **không** có trên app).
2. Tạo màn hình bằng Expo Router trong `src/app/` (chỉ màn hình và `_layout.tsx`); logic và component đặt trong `src/features/<nghiệp-vụ>/`. Màu, khoảng cách lấy từ `src/theme/tokens.ts`. Thêm thư viện bằng `npx expo install`. Icon dùng `lucide-react-native`, tìm trên https://iconbuddy.com/ (bộ Lucide); icon không có trong Lucide lấy theo mục Icon trong `docs/conventions/ui.md` (icon dự án v1 hoặc SVG trên iconbuddy).
3. Gọi backend bằng client sinh từ OpenAPI; xử lý trạng thái đang tải, lỗi (hiển thị `message` tiếng Việt từ backend), rỗng.
4. Không tính phí/quyền/trạng thái trong app; hiển thị giá trị backend trả về.
5. Chuỗi hiển thị đặt trong `src/messages/`.
6. Nếu màn hình có mua bán: chỉ dùng IAP/Play Billing qua `src/lib/iap/`, gửi biên lai lên backend; không có link sang web/PayOS.
7. Nếu màn hình tương ứng một trang web công khai (tin, dự án): đăng ký deep link để link web mở đúng màn hình.
8. Kiểm tra trên cả iOS và Android, màn hình nhỏ, chế độ tối (nếu hỗ trợ).
9. Viết test component cho logic hiển thị quan trọng.

## Kiểm tra trước khi xong
- [ ] Không import code từ `web/`.
- [ ] Không lưu token ngoài `expo-secure-store`.
- [ ] Không có hướng dẫn thanh toán ngoài store.
- [ ] Lint, typecheck, test qua.
