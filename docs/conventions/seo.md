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
| Bộ lọc phụ | query string `q`, `gia-tu`, `gia-den` (VND), `sap-xep` (`moi-nhat`, `gia-tang`, `gia-giam`, `dien-tich-giam`); `noindex`, canonical về trang không lọc |

- Slug phường trùng nhau trong cùng tỉnh (khác nhau chỉ ở dấu, ví dụ Xã Bà Tô / Xã Ba Tơ) thì **cả hai** thêm hậu tố mã phường: `xa-ba-to-21484`, `xa-ba-to-21523` (migration `SeedLocations`).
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

**Nhà thiết kế (T71):** `/nha-thiet-ke` liệt kê nhà thiết kế có mẫu đã duyệt, chỉ một trang gốc (không theo tỉnh), tham số `?q=`, `?sap-xep=moi` (có tham số này thì `noindex`, canonical về `/nha-thiet-ke`) và `?trang=`; JSON-LD `ItemList` + breadcrumb.

**Landing page (đợt 5, T70):** danh sách `/du-an`, `/moi-gioi`, `/doanh-nghiep` và `/{gốc}-{tỉnh}` (không theo phường, L6), chỉ tham số `?trang=`. Mỗi trang có thêm `/{slug}-da{id}/tin-dang` (cả `-mg`, `-dn`): danh sách tin đầy đủ. Trang hết hạn giữ URL, `noindex`; trang bị gỡ do vi phạm trả 404; trang bị xoá trả 410.

### Cài đặt (đã làm, T37)
- Backend: `GET /api/v1/seo/resolve?path=` trả `listing` / `post` / `redirect` / `gone` / `not_found` (bảng tra cứu ~60.000 slug dựng trong bộ nhớ khi danh mục đổi; `seo_redirects`; nhận dạng URL cũ).
- Web: `src/proxy.ts` gọi resolve (cache 60 giây) rồi trả 301, hoặc HTML của `/khong-tim-thay` (404) và `/da-go` (410) kèm đúng mã. Trang `app/[slug]` chỉ render các trường hợp 200.
- Trang cố định mới ở cấp gốc phải thêm vào `STATIC_SEGMENTS` (`web/src/lib/routes.ts`), có test kiểm tra.

### URL cũ (không chuyển dữ liệu, Q10)
- Trang danh sách cũ: 301 sang URL phẳng tương ứng, ví dụ `/mua-ban-nha-dat/ha-noi/phuong-ba-dinh` → `/mua-ban-nha-dat-ha-noi-phuong-ba-dinh`.
- Chi tiết tin và landing page cũ: 410. Nhận dạng: `/{slug}-{13 chữ số}`, `/post/{id}`, `/du-an/{id}`.
- Đoạn phường trong URL cũ có thể thiếu tiền tố `phuong-`/`xa-`; chỉ chuyển hướng khi khớp đúng một phường, không đoán.

## Metadata (mỗi trang công khai)
- `title` và `description` riêng, sinh từ dữ liệu trang (loại, khu vực, giá). Không để trùng giữa các trang.
- `canonical` tuyệt đối.
- Open Graph và ảnh OG.
- `robots`: `index` mặc định; `noindex` theo quy tắc bên dưới.

## Index / noindex / mã trạng thái
| Trường hợp | Xử lý |
|---|---|
| Tin `PUBLISHED` | index |
| Tin hết hạn | giữ trang, ghi rõ "đã hết hạn", `noindex` (đã chốt, T39) |
| Tin nháp / đã xoá / không tồn tại | 404 |
| Trang danh sách dưới 3 tin (T40) | `noindex, follow`, không đưa vào sitemap |
| Trang có bộ lọc phụ | `noindex`, canonical về trang gốc |
| Trang người dùng, quản trị, đăng tin | `noindex`, chặn trong `robots.txt` |

## Structured data (JSON-LD)
| Loại trang | Schema |
|---|---|
| Trang chủ | `Organization`, `WebSite` + `SearchAction` |
| Danh sách | `BreadcrumbList`, `ItemList` |
| Chi tiết tin | `RealEstateListing` (hoặc `Product` + `Offer`), `BreadcrumbList` |
| Dự án / landing page | `Residence` (kèm `geo` khi có vị trí), `BreadcrumbList` |
| Môi giới / doanh nghiệp | `RealEstateAgent` / `Organization` |
| Bài viết | `Article`, `BreadcrumbList` |

## Sitemap và robots
- Đã làm: `/sitemap.xml` (index) → `/sitemaps/pages.xml`, `/sitemaps/listings.xml`, `/sitemaps/posts-{n}.xml` (45.000 URL/file), dữ liệu từ `GET /api/v1/seo/sitemap*`.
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
