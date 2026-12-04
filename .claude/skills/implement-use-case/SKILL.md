---
name: implement-use-case
description: Triển khai trọn vẹn một use case (mã UC-...) của nhadepqua-platform qua backend, web và mobile. Dùng khi được yêu cầu "làm UC-XXX-NN" hoặc làm một tính năng có use case tương ứng.
---

# Triển khai một use case

## Các bước
1. **Đọc use case** trong `docs/product/`: actor, nền tảng (W / A / iOS / And / Admin), quy tắc BR liên quan, câu hỏi mở.
   - Use case còn trạng thái `Dàn ý` hoặc phụ thuộc câu hỏi `Mở`: liệt kê điểm chưa rõ và hỏi trước khi code.
   - Kiểm tra `docs/decisions.md` cho quyết định kỹ thuật liên quan.
2. **Lập kế hoạch ngắn**: thay đổi schema, endpoint, màn hình web, màn hình app, job, test. Chỉ làm nền tảng có trong cột Nền tảng.
3. **Thứ tự triển khai**:
   1. CSDL (skill `db-migration`)
   2. Backend (skill `new-api-endpoint`; đụng tiền thì skill `payment-flow`)
   3. Xuất OpenAPI, sinh lại client
   4. Web (trang công khai: skill `seo-page`)
   5. Mobile (skill `mobile-screen`)
4. **Tiêu chí nghiệm thu**: lấy từ use case; nếu use case chưa có, đề xuất và ghi lại.
5. **Cập nhật tài liệu**: trạng thái use case, quyết định mới vào `decisions.md` hoặc nhật ký quyết định của use case.

## Kiểm tra trước khi xong
- [ ] Đủ các nền tảng use case yêu cầu, không làm thừa nền tảng không yêu cầu.
- [ ] Luật bắt buộc trong `CLAUDE.md` gốc đều được tuân thủ.
- [ ] Test theo `docs/conventions/testing.md`.
- [ ] PR ghi `Refs: UC-...`.
