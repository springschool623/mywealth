# ADR-003: Độ chính xác số học tài chính & Phương pháp giá vốn (WAC)

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-25

## Bối cảnh
Sai số dấu phẩy động (IEEE-754) khi truyền hoặc tính toán tiền tệ trong JavaScript/TypeScript sẽ làm lệch đối soát số dư và P&L. Ngoài ra, tài liệu v1.0 chưa chốt một phương pháp giá vốn duy nhất cho danh mục đầu tư.

## Quyết định
1. **DB:** Mọi cột tiền tệ, số lượng, giá, phí, tỷ giá dùng `NUMERIC(24, 8)` (Prisma: `Decimal @db.Decimal(24, 8)`).
2. **Backend & Frontend:** Mọi phép tính dùng `decimal.js`. Cấm dùng JS `number` math (`+`, `-`, `*`, `/`, `parseFloat`, `Number`) cho tiền tệ.
3. **JSON API:** Serialize toàn bộ giá trị số học tài chính thành **`string`** (`DecimalStringSchema` trong `packages/shared/`).
4. **Làm tròn:** Giữ độ chính xác cao trong bước trung gian; `ROUND_HALF_UP` khi lưu DB; riêng `max_quantity` của `Position Size Calculator` dùng **`ROUND_DOWN`** để đảm bảo không vượt hạn mức rủi ro.
5. **Cost Basis (Chặng 3):** Chọn duy nhất **Weighted Average Cost (WAC — Giá vốn bình quân gia quyền)** cho MVP vì đơn giản, minh bạch, khớp cách hiển thị phổ biến của công ty chứng khoán tại Việt Nam. Cổ tức tiền mặt ghi nhận riêng, không tự giảm `avg_cost`.

## Hệ quả
- Đảm bảo đối soát chính xác tuyệt đối, pass được bộ Golden Financial Test Fixtures trong `docs/01-CALCULATION-SPEC.md`.
- Tránh phức tạp sớm của việc theo dõi từng lô FIFO/LIFO trong MVP.
