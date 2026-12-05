# Quy ước thanh toán, ví, gói

Liên quan: UC-WALLET-*, UC-PACKAGE-*, BR-01, Q2, Q9, Q18.

## Mô hình
- Mỗi người dùng có **một ví chung cho web và app**, gồm số dư `MAIN` và `PROMO`.
- Số dư là kết quả của **sổ cái** (`wallet_entries`): mỗi dòng là một bút toán có `amount` (dương là cộng, âm là trừ), `balance_type`, `source` (`PAYOS`, `APPLE_IAP`, `GOOGLE_PLAY`, `PROMO`, `ADMIN_ADJUST`, `SPEND`, `REFUND_REVERSAL`...), `reason`, `reference_id`, `idempotency_key`.
- Bảng số dư (`wallets`) chỉ là bản tổng hợp để đọc nhanh, luôn được cập nhật trong cùng transaction với bút toán.

## Luật cài đặt
1. Chỉ một service (ví dụ `LedgerService`) được ghi bút toán và cập nhật số dư. Module khác gọi service này, không tự sửa bảng ví.
2. Mỗi lần trừ/cộng: mở transaction → `SELECT ... FOR UPDATE` dòng ví → kiểm tra → ghi bút toán → cập nhật số dư → commit.
3. Mọi bút toán có `idempotency_key` unique. Gọi lại cùng key trả về kết quả cũ, không ghi thêm.
4. Tiền là `bigint` VND ở mọi tầng.
5. Không bao giờ dùng số tiền do client gửi để tính phí. Server tự tính theo biểu phí và gói.

## Thứ tự trả phí khi đăng tin (BR-01)
1. Lượt còn lại của gói miễn phí.
2. Lượt còn lại của gói trả phí còn hiệu lực, cùng cấp VIP (gói hết hạn sớm nhất dùng trước).
3. Số dư ví (trừ `PROMO` trước, `MAIN` sau).
4. Không đủ thì từ chối đăng (`402 INSUFFICIENT_BALANCE`), người dùng chỉ lưu được tin nháp.

Trừ lượt gói cũng phải khoá dòng và có idempotency như trừ tiền.

## Nạp tiền
- **Web (PayOS):** tạo giao dịch `PENDING` → tạo link PayOS → webhook xác minh chữ ký, kiểm tra mã kết quả thành công và **số tiền khớp** → ghi bút toán `PAYOS` → `COMPLETED`. `orderCode` là khoá idempotency.
- **iOS (IAP) / Android (Play Billing) qua RevenueCat (decisions T13):**
  - App cấu hình RevenueCat với `appUserID` = **`users.id` của hệ thống mình** (đăng nhập xong mới gọi `logIn`), không dùng ID ẩn danh, để giao dịch luôn gắn đúng người dùng.
  - RevenueCat xác minh giao dịch với Apple/Google rồi gửi webhook tới `POST /api/v1/webhooks/revenuecat`. Backend kiểm tra header xác thực đã cấu hình trên RevenueCat, lưu `webhook_events` (khoá chống trùng = ID sự kiện RevenueCat), rồi xử lý.
  - Với sự kiện cộng tiền / cấp gói: backend có thể gọi API của RevenueCat để đối chiếu thông tin người mua trước khi ghi sổ (khuyến nghị cho giao dịch giá trị lớn).
  - Ghi `store_purchases` (khoá idempotency: mã giao dịch store mà RevenueCat cung cấp) → ghi bút toán theo bảng ánh xạ `store_products` → cộng ví hoặc tạo đơn gói.
  - Sự kiện hoàn tiền / huỷ / hết hạn subscription từ RevenueCat: xử lý theo mục "Hoàn tiền" và "Gói".
  - App **không tự cộng số dư**; chỉ hiển thị kết quả sau khi backend xử lý webhook (có thể hỏi lại backend vài giây sau khi mua).
- Trong app không có nút hay link dẫn sang thanh toán PayOS.
- Giao dịch `PENDING` quá hạn được job huỷ (UC-SYS-04).

## Gói
- Mua một lần: web trừ ví; app mua qua store (sản phẩm tiêu hao, hạn do server quản lý).
- Tự gia hạn: app dùng subscription của store, cập nhật theo webhook; web trừ ví mỗi kỳ, không đủ số dư thì ngừng gói và thông báo.
- **Lượt cấp theo từng tháng (D5):** mua n tháng tạo n kỳ, mỗi kỳ có đủ lượt của gói; lượt của kỳ nào chỉ dùng trong kỳ đó, **không cộng dồn** sang tháng sau (D7).
- **Làm tròn (D8):** mọi giá tính theo trọng số làm tròn tới 1.000đ gần nhất (từ 500đ làm tròn lên). Chỉ có một hàm tính giá dùng chung ở backend, có test.
- **Giá theo trọng số (D6):** giá gói = giá gốc 1 tháng × số tháng × trọng số %; phí có thể tính theo trọng số của một phí khác (ví dụ gia hạn landing page = x% phí xuất bản). Trọng số do quản trị viên chỉnh. Giá và trọng số được chụp lại vào đơn lúc mua; không tính lại đơn cũ.
- Server luôn tự tính giá từ bảng giá đang hiệu lực, không nhận giá từ client.

## Hoàn tiền
- Chính sách: không hoàn tiền nạp ví (Q18). Điều khoản hiển thị trước khi mua.
- Lỗi hệ thống (đã thanh toán, chưa cộng ví): tự đối soát và cộng bù.
- Hoàn từ store hoặc chargeback: ghi bút toán đảo (`REFUND_REVERSAL`); số dư có thể âm; khi âm thì chặn đăng tin và mua mới đến khi nạp bù; chargeback thì khoá tài khoản chờ quản trị viên.

## Test bắt buộc
- Trừ phí đồng thời (hai request cùng lúc) không làm âm số dư sai và không trừ hai lần.
- Webhook gửi lặp chỉ cộng tiền một lần.
- Thứ tự trả phí BR-01 đúng với từng tổ hợp gói/số dư.
- Hoàn từ store khi số dư đã tiêu hết tạo số dư âm và chặn mua.
