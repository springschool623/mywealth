# Rule 04 — Testing & Definition of Done (DoD)

Một **vertical slice** chỉ được coi là hoàn thành (**Done**) khi đáp ứng đầy đủ các tiêu chí sau:

## 1. Database & Migration
- [ ] Đã cập nhật `backend/prisma/schema.prisma` đúng với `docs/02-DATABASE-ERD.md`.
- [ ] Mọi cột tiền tệ/khối lượng/tỷ giá dùng `Decimal @db.Decimal(24, 8)`.
- [ ] Có index hợp lý cho `user_id` và các cột lọc/ngày chính.
- [ ] Đã tạo và áp dụng Prisma migration thành công.

## 2. Shared Contract (`packages/shared/`)
- [ ] Đã định nghĩa Zod schemas & TypeScript types dùng chung cho FE/BE.
- [ ] Toàn bộ giá trị tiền tệ/số thập phân trong schema là `string` (`DecimalStringSchema`).

## 3. Backend (NestJS)
- [ ] Nằm đúng module boundary, tuân thủ `03-architecture-conventions.md`.
- [ ] Có kiểm tra ownership (`where: { id, userId: currentUser.id }`) cho mọi đọc/ghi/xóa.
- [ ] Mọi phép tính tài chính dùng `decimal.js`, không có JS `number` math.
- [ ] Ghi `audit_logs` cho thay đổi dữ liệu tài chính quan trọng (kèm `before_state`/`after_state`).
- [ ] **Unit tests** kiểm tra đầy đủ edge cases (chia cho 0, số âm, phí giao dịch, chuyển khoản nội bộ, `PAPER` vs `REAL`).
- [ ] Nếu tính năng liên quan công thức trong `docs/01-CALCULATION-SPEC.md`, unit test **phải pass 100% Golden Financial Test Fixtures** tương ứng.
- [ ] **Integration/E2E test** tối thiểu xác nhận user A không truy cập được bản ghi của user B (`403`/`404`).

## 4. Frontend (React + Vite)
- [ ] Tuân thủ kiểu tiền tệ string & format chuẩn (`VND` không phần thập phân, `USD` 2 số thập phân).
- [ ] Có đủ 3 trạng thái giao diện: **Loading**, **Empty state** (có hướng dẫn hành động đầu tiên), **Error state**.
- [ ] Có xác nhận (confirmation dialog) trước các thao tác xóa/lưu trữ.
- [ ] Hiển thị rõ ngày cập nhật và nguồn (`MANUAL` / `IMPORTED` / `CALCULATED`).
- [ ] Nếu có biểu đồ, có kèm bảng số liệu thay thế hoặc tooltip rõ nghĩa và không chỉ dùng màu để cảnh báo.
- [ ] Không có lỗi TypeScript (`tsc --noEmit`), build thành công.

## 5. Tài liệu & Bàn giao
- [ ] Nếu có thay đổi công thức, schema DB hoặc API contract: đã cập nhật tài liệu tương ứng trong `docs/`.
- [ ] Nếu có quyết định kiến trúc mới: đã tạo ADR trong `docs/decisions/`.
- [ ] Đã cập nhật `docs/SESSION-LOG.md` với trạng thái slice, kết quả test đã chạy thực tế (nguyên văn tóm tắt), và bước tiếp theo.

## 6. Trung thực khi kiểm thử

- Không được báo cáo "tests pass" hoặc "build OK" nếu chưa chạy lệnh thật sự.
- Nếu môi trường thiếu PostgreSQL/Docker hoặc test chưa chạy được, phải ghi rõ mục nào **CHƯA ĐƯỢC CHẠY** trong `docs/SESSION-LOG.md` và trong câu trả lời cho người dùng.
