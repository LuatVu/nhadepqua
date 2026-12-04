# Quy ước Git

## Nhánh
- `main`: luôn deploy được. Không push thẳng, chỉ merge qua PR.
- Nhánh làm việc: `<type>/<scope>-<mô-tả-ngắn>`, ví dụ `feat/backend-wallet-ledger`, `fix/web-listing-canonical`.
- `type`: `feat`, `fix`, `refactor`, `chore`, `docs`, `test`, `perf`.
- `scope`: `backend`, `web`, `mobile`, `infra`, `docs`. Một PR đụng nhiều phần thì dùng phần chính.

## Commit
Theo Conventional Commits, tiếng Anh:
```
<type>(<scope>): <mô tả ngắn, thể mệnh lệnh>

<giải thích lý do nếu cần>

Refs: UC-POST-01
```
- Ví dụ: `feat(backend): add ledger service with row locking`.
- Một commit một ý. Không trộn format code với thay đổi logic.
- Có use case liên quan thì ghi `Refs: UC-...`.

## Pull request
- Tiêu đề giống commit chính.
- Mô tả gồm: use case liên quan, thay đổi chính, cách kiểm tra, ảnh chụp (với thay đổi giao diện), migration (nếu có), thay đổi OpenAPI (nếu có).
- Checklist trước khi xin review:
  - [ ] Lint, type-check, test đều qua.
  - [ ] Không có bí mật, không có file rác.
  - [ ] Đổi API thì đã sinh lại client ở web/mobile (hoặc ghi rõ PR theo sau).
  - [ ] Đổi schema thì có migration và đã chạy thử trên DB sạch.
  - [ ] Đụng tiền/quyền/xác thực thì có test.
  - [ ] Trang công khai mới thì đã kiểm tra theo `seo.md`.
- PR nên nhỏ (dưới khoảng 400 dòng thay đổi, không tính file sinh tự động).
