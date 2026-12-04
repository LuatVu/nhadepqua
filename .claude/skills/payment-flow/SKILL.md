---
name: payment-flow
description: Làm bất kỳ việc gì đụng tới tiền trong nhadepqua-platform: ví, sổ cái, trừ phí đăng tin/đẩy tin/gia hạn/nâng VIP/landing page, mua gói, gói tự gia hạn, nạp tiền PayOS, Apple IAP, Google Play Billing, webhook, hoàn tiền từ store. Dùng trước khi viết hoặc sửa code thay đổi số dư hay lượt gói.
---

# Luồng tiền

Đọc trước: `docs/conventions/payments.md` (bắt buộc), use case UC-WALLET-*, UC-PACKAGE-*, BR-01.

## Luật không được vi phạm
- Chỉ `LedgerService` ghi bút toán và cập nhật số dư. Trừ lượt gói chỉ qua `PackagesService`.
- Transaction + `SELECT ... FOR UPDATE` trên dòng ví/gói trước khi kiểm tra và trừ.
- Mỗi bút toán có `idempotency_key` unique.
- Tiền là `bigint` VND. Không dùng số tiền do client gửi để tính phí.
- Trong app mobile không dẫn sang PayOS.

## Các bước
1. Xác định nguồn trả phí theo BR-01 (lượt gói miễn phí → lượt gói trả phí cùng cấp → ví PROMO → ví MAIN).
2. Xác định khoá idempotency: header `Idempotency-Key` từ client, hoặc mã từ cổng thanh toán (`orderCode`, `transactionId`, `purchaseToken`).
3. Viết logic trong một transaction; thao tác nghiệp vụ (đăng tin, đẩy tin...) và bút toán cùng commit hoặc cùng rollback.
4. Webhook / xác minh store:
   - Xác minh chữ ký hoặc biên lai với nhà cung cấp.
   - Kiểm tra kết quả thành công và số tiền/sản phẩm khớp.
   - Xử lý lặp lại an toàn (đã xử lý thì trả kết quả cũ).
   - Hoàn tiền/huỷ: ghi bút toán đảo, có thể làm số dư âm, chặn mua khi âm.
5. Ghi bút toán với `source` và `reason` rõ ràng để đối soát.
6. Test (bắt buộc): đồng thời, lặp webhook, thứ tự BR-01, hoàn tiền khi số dư đã tiêu.

## Kiểm tra trước khi xong
- [ ] Không có chỗ nào cập nhật bảng ví/gói ngoài service được phép.
- [ ] Không có float/decimal cho tiền.
- [ ] Hai request song song không trừ hai lần.
- [ ] Webhook gửi lại không cộng hai lần.
- [ ] Lỗi không đủ số dư trả `402 INSUFFICIENT_BALANCE`.
