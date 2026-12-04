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
- **iOS (IAP) / Android (Play Billing):** app gửi biên lai/purchase token → backend xác minh với Apple/Google → ghi bút toán theo bảng ánh xạ sản phẩm store → số tiền ví. Khoá idempotency: `transactionId` / `purchaseToken`.
- Trong app không có nút hay link dẫn sang thanh toán PayOS.
- Giao dịch `PENDING` quá hạn được job huỷ (UC-SYS-04).

## Gói
- Mua một lần: web trừ ví; app mua qua store (sản phẩm tiêu hao, hạn do server quản lý).
- Tự gia hạn: app dùng subscription của store, cập nhật theo webhook; web trừ ví mỗi kỳ, không đủ số dư thì ngừng gói và thông báo.

## Hoàn tiền
- Chính sách: không hoàn tiền nạp ví (Q18). Điều khoản hiển thị trước khi mua.
- Lỗi hệ thống (đã thanh toán, chưa cộng ví): tự đối soát và cộng bù.
- Hoàn từ store hoặc chargeback: ghi bút toán đảo (`REFUND_REVERSAL`); số dư có thể âm; khi âm thì chặn đăng tin và mua mới đến khi nạp bù; chargeback thì khoá tài khoản chờ quản trị viên.

## Test bắt buộc
- Trừ phí đồng thời (hai request cùng lúc) không làm âm số dư sai và không trừ hai lần.
- Webhook gửi lặp chỉ cộng tiền một lần.
- Thứ tự trả phí BR-01 đúng với từng tổ hợp gói/số dư.
- Hoàn từ store khi số dư đã tiêu hết tạo số dư âm và chặn mua.
