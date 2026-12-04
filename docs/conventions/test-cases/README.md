# Bộ ca kiểm thử dùng chung

Web và mobile không chia sẻ code (Q1), nhưng các tiện ích sau phải cho kết quả giống nhau. Mỗi file JSON ở đây là danh sách `{ input, expected }`; test của web và mobile đều đọc cùng file.

| File (tạo khi cài đặt) | Nội dung |
|---|---|
| `price-format.json` | Định dạng giá VND (tỷ, triệu, nghìn) |
| `phone-vn.json` | Kiểm tra và chuẩn hoá SĐT Việt Nam |
| `slug.json` | Tạo slug từ tiêu đề tiếng Việt (cũng dùng cho backend) |
