# Quy ước SEO (web)

Mục tiêu kinh doanh chính của v2 là **tăng traffic SEO**. Mọi trang công khai phải theo quy ước này.

## Render
- Trang công khai là Server Component, render phía server (SSR hoặc ISR). Không chọn giao diện mobile/desktop bằng JavaScript; dùng CSS responsive.
- Nội dung chính (tiêu đề, giá, mô tả, danh sách tin) có trong HTML trả về lần đầu, không tải sau bằng client.
- Link nội bộ dùng thẻ `<a href>` (qua `next/link`), không điều hướng chỉ bằng `onClick`.

## URL
- Cấu trúc URL công khai: **chưa chốt** (xem `decisions.md` T19). Khi chốt, ghi bảng mẫu URL vào đây.
- Nguyên tắc đã thống nhất: tiếng Việt không dấu, chữ thường, nối bằng `-`, không có `/` cuối; mỗi vị trí segment chỉ mang một loại thông tin; chi tiết tin có ID cố định để slug đổi không hỏng link (slug sai thì 301 về URL chuẩn).
- Bộ lọc phụ (giá, diện tích, sắp xếp) ở query string, mặc định `noindex` và canonical về trang không lọc.
- Phân trang: canonical tự trỏ về chính trang đó.

## Metadata (mỗi trang công khai)
- `title` và `description` riêng, sinh từ dữ liệu trang (loại, khu vực, giá). Không để trùng giữa các trang.
- `canonical` tuyệt đối.
- Open Graph và ảnh OG.
- `robots`: `index` mặc định; `noindex` theo quy tắc bên dưới.

## Index / noindex / mã trạng thái
| Trường hợp | Xử lý |
|---|---|
| Tin `PUBLISHED` | index |
| Tin hết hạn | giữ trang, ghi rõ "đã hết hạn", `noindex` (hoặc 410, chốt khi làm) |
| Tin nháp / đã xoá / không tồn tại | 404 |
| Trang danh sách có quá ít tin (ngưỡng chốt khi làm) | `noindex, follow`, không đưa vào sitemap |
| Trang có bộ lọc phụ | `noindex`, canonical về trang gốc |
| Trang người dùng, quản trị, đăng tin | `noindex`, chặn trong `robots.txt` |

## Structured data (JSON-LD)
| Loại trang | Schema |
|---|---|
| Trang chủ | `Organization`, `WebSite` + `SearchAction` |
| Danh sách | `BreadcrumbList`, `ItemList` |
| Chi tiết tin | `RealEstateListing` (hoặc `Product` + `Offer`), `BreadcrumbList` |
| Dự án / landing page | `Place` hoặc `Residence`, `BreadcrumbList` |
| Môi giới / doanh nghiệp | `RealEstateAgent` / `Organization` |
| Bài viết | `Article`, `BreadcrumbList` |

## Sitemap và robots
- Sitemap index chia chunk (tối đa 50.000 URL/file), gồm: trang danh sách đủ điều kiện, chi tiết tin, dự án, trang môi giới/doanh nghiệp, bài viết. `lastmod` theo thời điểm cập nhật thật.
- `robots.txt` chặn trang người dùng, quản trị, API, tham số tracking.

## Hiệu năng
- Ảnh dùng `next/image`, ảnh đầu trang có `priority`, có `width/height` để tránh giật layout.
- Font qua `next/font`. Không preload tài nguyên không tồn tại.
- Giảm JavaScript phía client trên trang công khai; chỉ đánh dấu `"use client"` cho phần thật sự cần tương tác.
- Mục tiêu Core Web Vitals: LCP < 2,5 s, CLS < 0,1, INP < 200 ms.

## Nội dung
- Ảnh có `alt` mô tả (loại BĐS + khu vực).
- Mỗi trang danh sách có đoạn mô tả riêng theo khu vực/loại (quản trị viên chỉnh được).
- Breadcrumb và liên kết nội bộ tới khu vực lân cận, loại BĐS liên quan, tin tương tự.
