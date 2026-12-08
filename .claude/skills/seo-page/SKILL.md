---
name: seo-page
description: Tạo hoặc sửa một trang công khai trên web Next.js của nhadepqua-platform (trang chủ, danh sách theo khu vực/loại, chi tiết tin, dự án, môi giới, doanh nghiệp, bài viết) sao cho đạt chuẩn SEO. Dùng cho mọi trang mà công cụ tìm kiếm có thể index.
---

# Trang công khai chuẩn SEO

Đọc trước: `docs/conventions/seo.md`, `web/CLAUDE.md`.

## Các bước
1. **URL**: theo bảng mẫu URL trong `seo.md`. Nếu chưa chốt (decisions T19), hỏi lại, không tự đặt mẫu mới.
2. **Server Component**: lấy dữ liệu phía server bằng client API; nội dung chính có trong HTML lần đầu.
3. **Trạng thái**:
   - Không tồn tại / nháp / đã xoá → `notFound()` (404).
   - Hết hạn / ít tin / có bộ lọc phụ → xử lý theo bảng index/noindex trong `seo.md`.
   - Slug không khớp ID → redirect 301 về URL chuẩn.
4. **`generateMetadata`**: title, description riêng từ dữ liệu; canonical tuyệt đối; Open Graph; robots.
5. **JSON-LD**: chọn schema theo loại trang (bảng trong `seo.md`), dùng hàm trong `lib/seo/`; luôn có `BreadcrumbList` trừ trang chủ.
6. **Breadcrumb + liên kết nội bộ**: khu vực cha/lân cận, loại BĐS liên quan, tin tương tự.
7. **Giao diện và icon**: theo `docs/conventions/ui.md`. Nút hành động có icon Lucide (`lucide-react`) trước chữ; tìm icon trên https://iconbuddy.com/ (bộ Lucide). Icon không có trong Lucide (Zalo, Facebook...) lấy từ icon dự án v1 hoặc SVG trên iconbuddy, theo mục Icon trong `ui.md`.
8. **Hiệu năng**: `next/image` (ảnh đầu có `priority`, có kích thước), hạn chế `"use client"`.
9. **Sitemap**: nếu là loại trang mới, thêm vào nguồn sitemap ở backend (module `seo`).
10. **Test**: kiểm tra có title, description, canonical, JSON-LD hợp lệ, mã trạng thái đúng.

## Kiểm tra trước khi xong
- [ ] Xem nguồn HTML (không chạy JS) vẫn thấy nội dung chính.
- [ ] Không chọn giao diện bằng JS theo kích thước màn hình.
- [ ] Title/description không trùng với trang cùng loại khác.
- [ ] JSON-LD qua công cụ kiểm tra Rich Results không lỗi.
- [ ] Trang không nên index đã có `noindex`.
