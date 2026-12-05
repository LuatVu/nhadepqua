# Quy ước SEO (web)

Mục tiêu kinh doanh chính của v2 là **tăng traffic SEO**. Mọi trang công khai phải theo quy ước này.

## Render
- Trang công khai là Server Component, render phía server (SSR hoặc ISR). Không chọn giao diện mobile/desktop bằng JavaScript; dùng CSS responsive.
- Nội dung chính (tiêu đề, giá, mô tả, danh sách tin) có trong HTML trả về lần đầu, không tải sau bằng client.
- Link nội bộ dùng thẻ `<a href>` (qua `next/link`), không điều hướng chỉ bằng `onClick`.

## URL
- Nguyên tắc: tiếng Việt không dấu, chữ thường, nối bằng `-`, không có `/` cuối.

### Trang danh sách: gộp phẳng một đoạn (đã chốt, decisions T19)
```
/{giao-dịch}-{loại}[-{tỉnh}[-{phường}]]
```
- `{giao-dịch}`: `mua-ban` hoặc `cho-thue`. `{loại}`: slug loại BĐS, hoặc `nha-dat` = tất cả loại. `{tỉnh}`, `{phường}`: slug trong danh mục (slug phường có sẵn tiền tố `phuong-` / `xa-` / `dac-khu-`).
- Thứ tự luôn cố định; có phường thì phải có tỉnh.

| Trang | URL |
|---|---|
| Tất cả tin bán | `/mua-ban-nha-dat` |
| Theo loại | `/mua-ban-can-ho-chung-cu` |
| Theo tỉnh | `/mua-ban-nha-dat-ha-noi` |
| Loại + tỉnh | `/mua-ban-can-ho-chung-cu-ha-noi` |
| Loại + tỉnh + phường | `/mua-ban-can-ho-chung-cu-ha-noi-phuong-ba-dinh` |
| Cho thuê | `/cho-thue-nha-rieng-da-nang-phuong-hai-chau` |
| Phân trang | `?trang=2` (canonical tự trỏ về chính trang đó) |
| Bộ lọc phụ (giá, diện tích, phòng ngủ, sắp xếp) | query string, `noindex`, canonical về trang không lọc |

- **Đọc URL bằng bảng tra cứu sinh sẵn** từ danh mục (mọi tổ hợp hợp lệ, khoảng 60.000 dòng, cache trong bộ nhớ/Redis). Không tách chuỗi theo dấu `-`. Khi sinh bảng, hai tổ hợp ra cùng slug thì **dừng và báo lỗi**. Sinh lại khi danh mục đổi.
- Tiền tố `mua-ban-` và `cho-thue-` **dành riêng** cho trang danh sách và chi tiết tin; không trang cố định nào được bắt đầu bằng hai tiền tố này (có test kiểm tra).

### Mọi trang công khai đều gộp phẳng ở cấp gốc (đã chốt, phương án B)

**Trang lọc theo danh mục** (sinh từ danh mục, đọc bằng bảng tra cứu như trang danh sách tin):

| Trang | Mẫu | Ví dụ |
|---|---|---|
| Tất cả mẫu nhà | `/mau-nha` | |
| Mẫu nhà theo kiểu | `/mau-{kiểu nhà}` | `/mau-nha-ong`, `/mau-biet-thu`, `/mau-nha-cap-4` |
| Mẫu nhà theo phong cách | `/mau-nha-{phong cách}` | `/mau-nha-hien-dai` |
| Kiểu + phong cách | `/mau-{kiểu nhà}-{phong cách}` | `/mau-biet-thu-tan-co-dien` |
| Tất cả dự án | `/du-an` | |
| Dự án theo khu vực | `/du-an-{tỉnh}[-{phường}]` | `/du-an-ha-noi`, `/du-an-ha-noi-phuong-tay-ho` |
| Danh sách môi giới | `/moi-gioi[-{tỉnh}]` | `/moi-gioi-da-nang` |
| Danh sách doanh nghiệp | `/doanh-nghiep[-{tỉnh}]` | |
| Danh sách nhà thiết kế | `/nha-thiet-ke` | |

**Trang của từng đối tượng:** `/{slug}-{mã loại}{public_id}`. Slug sinh từ tiêu đề/tên, **không cần duy nhất** (ID bảo đảm URL duy nhất); tra theo `public_id`, slug không khớp thì 301 về URL chuẩn.

| Đối tượng | Mã | Ví dụ |
|---|---|---|
| Tin đăng | `pr` | `/ban-can-ho-2pn-view-ho-tay-pr10234` |
| Mẫu nhà | `md` | `/mau-nha-ong-3-tang-5x20-md123` |
| Dự án (landing page) | `da` | `/du-an-vinhomes-smart-city-da45` |
| Môi giới | `mg` | `/moi-gioi-nguyen-van-a-mg78` |
| Doanh nghiệp | `dn` | `/cong-ty-abc-dn12` |
| Nhà thiết kế | `tk` | `/kts-tran-thi-b-tk5` |

Các mã loại trên đã chốt (decisions T19). Thêm loại đối tượng mới thì chọn mã 2 chữ chưa dùng và cập nhật bảng này.

### Tiền tố dành riêng
`mua-ban-`, `cho-thue-`, `mau-`, `du-an`, `moi-gioi`, `doanh-nghiep`, `nha-thiet-ke`. Không trang cố định nào được bắt đầu bằng các tiền tố này. Tên trang cố định mới phải kiểm tra danh sách này (có test).

### Thứ tự xử lý một đường dẫn ở cấp gốc `/{x}`
1. Trang cố định (`/dang-nhap`, `/tai-khoan`, `/dang-tin`, `/quan-ly-tin`, `/admin`, `/go/...`...).
2. Kết thúc bằng `-(pr|md|da|mg|dn|tk){số}`: trang của đối tượng tương ứng (lấy lần khớp cuối cùng trong chuỗi).
3. Có trong bảng tra cứu (danh sách tin, mẫu nhà, dự án, môi giới, doanh nghiệp, nhà thiết kế): trang lọc.
4. Có trong `seo_redirects`: 301 hoặc 410.
5. Còn lại: 404.

Bảng tra cứu gộp mọi trang lọc vào một chỗ; khi sinh bảng, hai tổ hợp ra cùng slug thì dừng và báo lỗi.

### URL cũ (không chuyển dữ liệu, Q10)
- Trang danh sách cũ: 301 sang URL phẳng tương ứng, ví dụ `/mua-ban-nha-dat/ha-noi/phuong-ba-dinh` → `/mua-ban-nha-dat-ha-noi-phuong-ba-dinh`.
- Chi tiết tin và landing page cũ: 410.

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
