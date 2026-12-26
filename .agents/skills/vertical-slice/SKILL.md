---
name: vertical-slice
description: Quy trình chuẩn triển khai một vertical slice (một tính năng hoàn chỉnh từ DB → API → UI → Test) cho dự án MyWealth, đảm bảo tuân thủ các bất biến tài chính và ranh giới module.
---

# Skill: Implement a Vertical Slice (MyWealth)

Sử dụng skill này mỗi khi được giao triển khai một tính năng hoặc module mới trong `mywealth`.

## Bước 1 — Nạp context bắt buộc
Đọc theo đúng thứ tự:
1. `AGENTS.md`
2. `.agents/rules/01-product-principles.md`
3. `.agents/rules/02-financial-precision.md`
4. `.agents/rules/03-architecture-conventions.md`
5. `.agents/rules/04-testing-and-dod.md`
6. `docs/SESSION-LOG.md`
7. Phần tương ứng của slice trong `docs/01-CALCULATION-SPEC.md`, `docs/02-DATABASE-ERD.md`, và `docs/03-API-SPEC.md`.

## Bước 2 — Chốt kế hoạch nhỏ trước khi sửa code
Trình bày ngắn gọn cho người dùng (không quá 1 màn hình):
- Tên slice và mục tiêu cụ thể.
- Danh sách file sẽ tạo/sửa (`packages/shared/`, `backend/`, `frontend/`).
- Các bất biến liên quan (vd: `decimal.js`, `Net Worth SSOT`, `PAPER` vs `REAL`, `audit_logs`, ownership check).
- Những điểm còn mơ hồ (nếu có) — **dừng lại hỏi người dùng** nếu tài liệu chưa quy định, không tự bịa rule tài chính.

## Bước 3 — Triển khai theo thứ tự phụ thuộc
1. **Shared Contract (`packages/shared/`):** Tạo/cập nhật Zod schemas (mọi số tiền/số lượng là `string`), enums, và TypeScript types.
2. **Database (`backend/prisma/`):** Cập nhật `schema.prisma` (`@db.Decimal(24, 8)`, `TIMESTAMPTZ`, `user_id`, indexes) và tạo migration.
3. **Backend (`backend/src/modules/<module>/`):**
   - Viết service chứa logic tính toán bằng `decimal.js` (tách riêng hàm tính toán thuần để dễ unit test).
   - Bắt buộc kiểm tra `userId` từ phiên đăng nhập trên mọi query.
   - Ghi `audit_logs` cho thay đổi dữ liệu tài chính quan trọng.
   - Gắn controller đúng chuẩn `/api/v1` và response envelope.
4. **Tests (Backend):**
   - Unit test cho toàn bộ phép tính + Golden Financial Test Fixtures (nếu có trong `docs/01-CALCULATION-SPEC.md`).
   - Integration/ownership test tối thiểu cho phân quyền user.
5. **Frontend (`frontend/src/features/<feature>/`):**
   - Tích hợp API client (`credentials: 'include'`), dùng schema/types từ `packages/shared/`.
   - Đủ trạng thái Loading / Empty / Error và confirmation cho hành động xóa.
   - Format tiền tệ chuẩn VN/USD, không dùng duy nhất màu để báo rủi ro, có bảng số liệu kèm biểu đồ.

## Bước 4 — Kiểm tra chất lượng (Validation)
Chạy các lệnh kiểm tra phù hợp với phần đã sửa (pnpm build, lint, typecheck, unit/integration test) và kiểm tra nhanh:
- Không còn phép tính tiền tệ bằng JS `number` (`parseFloat`, `Number(...)`, `+`/`-`/`*`/`/` trên tiền).
- Không có `localStorage` lưu token.
- Không có sửa đổi lan sang module ngoài phạm vi slice.

## Bước 5 — Cập nhật tài liệu & bàn giao
- Nếu có thay đổi hợp đồng API hoặc schema DB, cập nhật lại `docs/02-DATABASE-ERD.md` hoặc `docs/03-API-SPEC.md`.
- Cập nhật `docs/SESSION-LOG.md` theo `.agents/skills/session-handoff/SKILL.md`.
- Báo cáo trung thực những lệnh đã chạy và kết quả thực tế (ghi rõ nếu lệnh nào chưa chạy được).
