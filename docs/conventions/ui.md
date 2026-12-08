# Quy ước giao diện (web)

Theme đã chốt: **theo theme của dự án cũ** (`real-estate-site/app/globals.css`), đã làm gọn lại (phong cách D trên canvas thiết kế). Bản xem trước: https://claude.ai/artifact/BTtCrWn5xvMtY7EZa6HPFa#artboard-Legacy

Áp dụng cho `web/`. Mobile dùng **cùng giá trị token** (màu, chữ, bo góc) nhưng cài đặt riêng (Q1).

## 1. Nguyên tắc
- **Responsive, một bộ component cho mọi màn hình**, thiết kế từ mobile lên. Không tách component desktop/mobile, không chọn giao diện bằng JavaScript (xem `web/CLAUDE.md`, `seo.md`).
- **Chỉ dùng token.** Không viết mã màu hex, cỡ chữ, bo góc, bóng đổ trực tiếp trong component. Thiếu token thì thêm vào file token, không chế tại chỗ.
- **Không gradient** cho nền, chữ, nút. Trang chủ cũ dùng gradient tím/xanh; v2 bỏ hẳn.
- **Ảnh là trung tâm** của thẻ tin và trang chi tiết; giao diện xung quanh giữ đơn giản.
- Không dùng emoji làm icon.

## 2. Thương hiệu
- Logo: `docs/brand/nhadepqua_logo.svg` (màu `#003E9C`, dùng trên nền sáng) và `nhadepqua_logo_white.svg` (dùng trên nền tối, ví dụ khối hero `primary-p500`). Khi khởi tạo `web/`, chép vào `web/public/brand/`.
- Kích thước hiển thị tối thiểu: rộng 120 px. Chừa khoảng trống quanh logo ít nhất bằng chiều cao chữ "N".
- Không đổi màu, kéo giãn, thêm hiệu ứng cho logo.
- Icon VIP: `docs/brand/VipDiamond.svg`, `VipGold.svg`, `VipSilver.svg`, `VipNormal.svg` (giữ nguyên từ dự án cũ).
- Favicon: chữ **Q** trắng trên nền tròn xanh `#003E9C`, `docs/brand/favicon.ico` (giữ nguyên từ dự án cũ, 9 kích thước 16–256 px). Trên web đặt tại `web/src/app/favicon.ico` (Next.js tự thêm thẻ `<link rel="icon">`).

## 3. Màu

### 3.1 Thang màu (giữ nguyên tên và giá trị cũ)
| Thang | 50 | 75 | 100 | 200 | 300 | 400 | 500 |
|---|---|---|---|---|---|---|---|
| primary `p` | `#E6F0FF` | `#96C0FF` | `#6BA6FF` | `#2B7FFF` | `#0065FF` | `#0047B3` | `#003E9C` |
| secondary `s` | `#FEFEFF` | `#FAFBFD` | `#F7F9FC` | `#F4F7FB` | `#F2F5FA` | `#A9ACAF` | `#949599` |
| text `t` | `#E7E7E8` | `#9D9D9F` | `#747577` | `#38393C` | `#0F1114` | `#0B0C0E` | `#090A0C` |
| red `r` | `#F7EAE9` | `#DDA9A5` | `#CF8680` | `#BB5249` | `#AD2E24` | `#792019` | `#6A1C16` |
| yellow `y` | `#FFFBF0` | `#FFEFC0` | `#FEE8A6` | `#FEDE80` | `#FED766` | `#B29747` | `#9B833E` |

### 3.2 Màu theo vai trò (component dùng tên này, không dùng tên thang)
| Token | Giá trị | Dùng cho |
|---|---|---|
| `--color-brand` | p500 `#003E9C` | Logo, nền hero, điểm nhấn thương hiệu |
| `--color-action` | p300 `#0065FF` | Nút chính, tab đang chọn, viền focus |
| `--color-action-hover` | p400 `#0047B3` | Hover/nhấn của nút chính; chữ link |
| `--color-action-soft` | p50 `#E6F0FF` | Nền mục điều hướng đang chọn, nền khối ảnh chờ |
| `--color-action-border` | p75 `#96C0FF` | Viền nút phụ |
| `--color-bg` | s100 `#F7F9FC` | Nền trang |
| `--color-surface` | `#FFFFFF` | Thẻ, form, header, popup |
| `--color-surface-muted` | s300 `#F2F5FA` | Khối phụ, nền ô ảnh dự án |
| `--color-border` | t50 `#E7E7E8` | Đường kẻ, viền thẻ |
| `--color-border-input` | s400 `#A9ACAF` | Viền ô nhập |
| `--color-text` | t300 `#0F1114` | Chữ chính, tiêu đề |
| `--color-text-secondary` | t200 `#38393C` | Chữ phụ, nhãn form, thông số |
| `--color-text-muted` | t100 `#747577` | Chú thích, vị trí, thời gian (**chỉ trên nền trắng**, xem 3.4) |
| `--color-price` | r300 `#AD2E24` | Giá tin đăng |
| `--color-danger` | r300 `#AD2E24` | Lỗi, xoá |
| `--color-danger-soft` | r50 `#F7EAE9` | Nền thông báo lỗi |
| `--color-highlight` | y300 `#FED766` | Nút nổi bật (nâng VIP, khuyến mãi), luôn đi với chữ `--color-text` |
| `--color-highlight-soft` | y50 `#FFFBF0` | Nền nhãn "Dự án", thông báo khuyến mãi |

### 3.3 Màu VIP
| Cấp | Icon | Màu icon (giữ từ dự án cũ) | Màu chữ nhãn |
|---|---|---|---|
| Kim cương | `VipDiamond.svg` | r300 `#AD2E24` | r300 `#AD2E24` |
| Vàng | `VipGold.svg` | y400 `#B29747` | `#6E5A20` (token mới `--color-vip-gold-text`) |
| Bạc | `VipSilver.svg` | p300 `#0065FF` | p400 `#0047B3` |
| Tin thường | `VipNormal.svg` | s400 `#A9ACAF` | t200 `#38393C` |

Nhãn VIP: nền trắng, bo tròn, icon 20 px + chữ 13 px đậm. Không dùng y400 `#B29747` làm màu chữ (độ tương phản chỉ khoảng 2,8:1).

### 3.4 Độ tương phản
- Chữ thường đạt tối thiểu 4,5:1; chữ lớn (≥ 24 px, hoặc ≥ 19 px đậm) tối thiểu 3:1.
- `--color-text-muted` (t100) đạt khoảng 4,6:1 trên trắng nhưng **không đạt** trên nền `--color-bg` (s100). Trên nền s100 dùng `--color-text-secondary`.
- Không dùng t75, s400, s500, y300, y400 làm màu chữ trên nền sáng.
- Phân biệt trạng thái không chỉ bằng màu (thêm icon, chữ hoặc gạch chân).

## 4. Chữ
- Font: **Roboto** (có đủ dấu tiếng Việt), nạp bằng `next/font`, các độ đậm 400, 500, 700. Dự phòng: `system-ui, sans-serif`.
- Số (giá, diện tích) dùng `font-variant-numeric: tabular-nums`.
- Thang chữ (thay cho `heading-h1..h10` cũ, vốn quá lớn cho web):

| Token | Cỡ / dòng | Độ đậm | Dùng cho |
|---|---|---|---|
| `display` | 46 / 1.15 | 700 | Tiêu đề hero trang chủ (mobile: 32) |
| `h1` | 38 / 1.2 | 700 | Tiêu đề trang (mobile: 28) |
| `h2` | 30 / 1.25 | 700 | Tiêu đề khu vực (mobile: 24) |
| `h3` | 24 / 1.3 | 500 | Tiêu đề khối |
| `h4` | 20 / 1.35 | 700 | Giá trên thẻ, tiêu đề nhỏ |
| `body` | 16 / 1.5 | 400 | Nội dung |
| `body-strong` | 16 / 1.5 | 500 | Tiêu đề thẻ tin, nhãn nút |
| `small` | 14 / 1.45 | 400 | Thông số, vị trí, nhãn form |
| `caption` | 13 / 1.4 | 500–700 | Nhãn, huy hiệu |

- Không dùng chữ nhỏ hơn 12 px.
- Định dạng giá: "4,2 tỷ", "850 triệu", "15 triệu/tháng", "≈ 62 triệu/m²" (hàm định dạng chung, test theo `test-cases/price-format.json`).

## 5. Khoảng cách, bố cục, bo góc, bóng
- Khoảng cách theo bội số 4 px: 4, 8, 12, 16, 20, 24, 32, 40, 56, 72.
- Container: rộng tối đa **1240 px**, đệm ngang 24 px (16 px dưới 640 px).
- Breakpoint (mặc định Tailwind): `sm` 640, `md` 768, `lg` 1024, `xl` 1280.
- Bo góc: `--radius-sm` 8 px (nút, ô nhập, tab dạng pill nhỏ) · `--radius-md` 12 px (thẻ, form, popup) · `--radius-full` 999 px (huy hiệu, chip).
- Bóng: `--shadow-card` `0 2px 8px rgba(9,10,12,0.06)` · `--shadow-pop` `0 12px 32px rgba(9,10,12,0.18)` (form nổi, popup, menu). Không dùng bóng khác.

## 6. Thành phần

### Nút
| Biến thể | Nền | Chữ | Viền | Dùng cho |
|---|---|---|---|---|
| Chính | action | trắng | không | Hành động chính của màn hình (Tìm kiếm, Đăng tin, Thanh toán) |
| Phụ (viền) | surface | action-hover | action-border | Hành động phụ (Đăng nhập, Huỷ) |
| Nổi bật | highlight | text | không | Nâng VIP, khuyến mãi; tối đa một nút mỗi màn hình |
| Nguy hiểm | danger | trắng | không | Xoá, huỷ gói |

- Cao tối thiểu 44 px, chữ `body-strong`, bo `--radius-sm`. Hover dùng màu 400 của thang; trạng thái disabled giảm độ đậm, có `aria-disabled`.
- Mỗi màn hình chỉ một nút Chính nổi bật.

### Ô nhập, chọn
- Cao 48 px, viền `--color-border-input`, bo `--radius-sm`, nhãn luôn hiển thị phía trên (không chỉ dùng placeholder).
- Focus: viền hoặc vòng 2 px màu action. Lỗi: viền danger + dòng chữ lỗi bên dưới.

### Điều hướng
- Header nền surface, cao 64 px, viền dưới `--color-border`; logo bên trái.
- Mục đang chọn: nền action-soft, chữ action-hover, bo `--radius-sm`.
- Tab (Mua bán / Cho thuê / Dự án): gạch chân 2 px màu action cho tab đang chọn.
- Mobile: menu thu gọn vào nút có `aria-label`; thao tác chính (Đăng tin) vẫn trong tầm tay.

### Thẻ tin đăng
- Nền surface, viền border, bo `--radius-md`, `--shadow-card`.
- Ảnh tỷ lệ **4:3**, `next/image`; nhãn VIP góc trên trái (mục 3.3).
- Thứ tự nội dung cố định: tiêu đề (`body-strong`, tối đa 2 dòng) → giá (`h4`, màu price) + diện tích (muted) → thông số (`small`, secondary) → vị trí + thời gian (`small`, muted).
- Cả thẻ là một link tới trang chi tiết (thẻ `<a>`), nút phụ trong thẻ (lưu tin) có `aria-label`.

### Khối hero trang chủ
- Nền là **bộ ảnh tự chuyển** do quản trị viên quản lý (T38, UC-ADMIN-09); không có ảnh thì dùng nền brand (p500).
- Trên ảnh phủ một lớp màu đặc `--color-hero-overlay` (không gradient) để chữ trắng đủ tương phản.
- Ảnh đầu có trong HTML server (LCP, `priority`); chuyển ảnh 6 giây bằng mờ dần; có nút dừng/tiếp tục và chấm chọn ảnh (có `aria-label`); dừng khi rê chuột hoặc tab ẩn; không tự chạy khi người dùng bật `prefers-reduced-motion`.
- Không hiển thị nguồn ảnh/tác giả trên giao diện; nguồn ảnh ghi trong tài liệu mã nguồn (`docs/brand/hero-credits.md`). Trường `credit` của `hero_slides` chỉ để quản trị viên lưu nguồn.
- Form tìm kiếm nằm trên thẻ surface, `--shadow-pop`.

### Huy hiệu, chip
- Huy hiệu: `caption`, bo full. "Dự án": nền highlight-soft, viền y200, chữ `#6E5A20`. "Đã xác thực": nền action-soft, chữ action-hover.
- Chip bộ lọc: cao ≥ 40 px, viền border; đang chọn thì nền action-soft, viền action.

### Icon
- Icon chung: bộ **Lucide** (nét 1.5–2 px), cỡ 20 hoặc 24 px, màu theo chữ (`currentColor`). Web dùng `lucide-react`, app dùng `lucide-react-native`.
- Nút hành động có icon đứng trước chữ (Lưu mẫu, Chia sẻ, Tải bản vẽ, Gọi, Gửi duyệt, Xoá...). Icon và chữ cách nhau 8 px.
- **Tìm icon** trên [iconbuddy.com](https://iconbuddy.com/), chọn bộ **Lucide** (ví dụ `https://iconbuddy.com/lucide/share-2`). Tên icon trên iconbuddy trùng tên component: `share-2` là `Share2`.
- Bộ Lucide không có icon cần dùng (chủ yếu logo mạng xã hội, ví điện tử, ngân hàng):
  1. Dùng lại icon của dự án cũ (v1) trong `real-estate-site/public/icons/`, ví dụ `zaloIcon.svg`, `facebookIcon.svg`, `youtube.svg`, `tiktok.svg`, `momo.svg`.
  2. Không có ở v1 thì tải SVG trên iconbuddy, ưu tiên bộ Simple Icons (logo thương hiệu) hoặc Phosphor. Kiểm tra giấy phép của bộ icon trên trang icon, chỉ dùng bộ cho phép dùng thương mại (MIT, ISC, CC0, Apache 2.0).
  3. Lưu file SVG vào `docs/brand/icons/`, đặt tên kebab-case (`zalo.svg`). Web chép sang `web/public/brand/icons/`, app chép sang `mobile/assets/icons/`. Tối ưu SVG trước khi commit (bỏ metadata, bỏ ảnh nhúng base64).
- Icon VIP và logo: dùng file trong `docs/brand/`, không vẽ lại.
- Icon trang trí có `aria-hidden="true"`; nút chỉ có icon phải có `aria-label`.

## 7. File token (mẫu khi khởi tạo web)

Đặt trong `web/src/app/globals.css` (Tailwind CSS 4, theo decisions T22):

```css
@import "tailwindcss";

@theme {
  /* Thang màu */
  --color-primary-50: #E6F0FF;  --color-primary-75: #96C0FF;  --color-primary-100: #6BA6FF;
  --color-primary-200: #2B7FFF; --color-primary-300: #0065FF; --color-primary-400: #0047B3;
  --color-primary-500: #003E9C;
  --color-secondary-50: #FEFEFF; --color-secondary-75: #FAFBFD; --color-secondary-100: #F7F9FC;
  --color-secondary-200: #F4F7FB; --color-secondary-300: #F2F5FA; --color-secondary-400: #A9ACAF;
  --color-secondary-500: #949599;
  --color-ink-50: #E7E7E8;  --color-ink-75: #9D9D9F;  --color-ink-100: #747577;
  --color-ink-200: #38393C; --color-ink-300: #0F1114; --color-ink-400: #0B0C0E; --color-ink-500: #090A0C;
  --color-red-50: #F7EAE9;  --color-red-75: #DDA9A5;  --color-red-100: #CF8680;
  --color-red-200: #BB5249; --color-red-300: #AD2E24; --color-red-400: #792019; --color-red-500: #6A1C16;
  --color-yellow-50: #FFFBF0;  --color-yellow-75: #FFEFC0; --color-yellow-100: #FEE8A6;
  --color-yellow-200: #FEDE80; --color-yellow-300: #FED766; --color-yellow-400: #B29747;
  --color-yellow-500: #9B833E;

  /* Vai trò */
  --color-brand: var(--color-primary-500);
  --color-action: var(--color-primary-300);
  --color-action-hover: var(--color-primary-400);
  --color-action-soft: var(--color-primary-50);
  --color-action-border: var(--color-primary-75);
  --color-bg: var(--color-secondary-100);
  --color-surface: #FFFFFF;
  --color-surface-muted: var(--color-secondary-300);
  --color-border: var(--color-ink-50);
  --color-border-input: var(--color-secondary-400);
  --color-text: var(--color-ink-300);
  --color-text-secondary: var(--color-ink-200);
  --color-text-muted: var(--color-ink-100);
  --color-price: var(--color-red-300);
  --color-danger: var(--color-red-300);
  --color-danger-soft: var(--color-red-50);
  --color-highlight: var(--color-yellow-300);
  --color-highlight-soft: var(--color-yellow-50);
  --color-vip-diamond: var(--color-red-300);
  --color-vip-gold: var(--color-yellow-400);
  --color-vip-gold-text: #6E5A20;
  --color-vip-silver: var(--color-primary-300);
  --color-vip-normal: var(--color-secondary-400);

  /* Hình khối */
  --radius-sm: 8px;
  --radius-md: 12px;
  --shadow-card: 0 2px 8px rgba(9, 10, 12, 0.06);
  --shadow-pop: 0 12px 32px rgba(9, 10, 12, 0.18);

  /* Chữ */
  --font-sans: var(--font-roboto), system-ui, sans-serif;
}
```

- Tên thang `text` cũ đổi thành `ink` để không trùng tiện ích `text-*` của Tailwind; giá trị giữ nguyên.
- Thay đổi token phải cập nhật đồng thời file này và mục 3 ở trên.

## 8. Kiểm tra trước khi merge giao diện
- [ ] Không có mã màu, cỡ chữ, bo góc, bóng viết tay ngoài file token.
- [ ] Không có gradient.
- [ ] Xem ở 375 px, 768 px, 1280 px: không tràn ngang, không chữ bị cắt.
- [ ] Độ tương phản đạt mục 3.4; focus nhìn thấy được khi dùng bàn phím.
- [ ] Vùng bấm ≥ 44 px trên mobile.
- [ ] Logo và icon VIP lấy từ `docs/brand/` (hoặc bản chép trong `web/public/brand/`).
