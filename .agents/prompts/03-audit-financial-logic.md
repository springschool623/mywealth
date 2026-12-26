# Prompt 03 — Kiểm toán Logic & Độ chính xác Tài chính

Sao chép đoạn prompt bên dưới sau khi hoàn thành một module tính toán (tài khoản, chuyển khoản, Net Worth, Trading Journal, Position Size, Risk Center, hoặc Portfolio WAC):

---

```text
Hãy đóng vai trò kiểm toán viên kỹ thuật & tài chính (read-only audit, KHÔNG tự sửa file trừ khi tôi yêu cầu) cho module: <TÊN_MODULE>.

Đối chiếu code hiện tại với `.agents/rules/02-financial-precision.md` và `docs/01-CALCULATION-SPEC.md`, kiểm tra cụ thể:
1. Có chỗ nào dùng JS `number`, `Number()`, `parseFloat()`, hoặc toán tử `+ - * /` để tính tiền tệ/khối lượng/tỷ giá/phần trăm hay không?
2. JSON API request/response có serialize toàn bộ số tiền/số lượng/tỷ giá thành `string` hay không?
3. Có nguy cơ đếm trùng (double-counting) vào `Net Worth` giữa `financial_accounts`, `assets`, `portfolios`, và `trades` hay không?
4. Chuyển khoản nội bộ (`TRANSFER_IN`/`TRANSFER_OUT`) có bị lọt vào báo cáo Thu/Chi không?
5. Dữ liệu Trading `PAPER` có bị rò rỉ sang `REAL` hoặc `Net Worth` không?
6. Các unit test có khớp 100% với Golden Financial Test Fixtures trong `docs/01-CALCULATION-SPEC.md` không?
7. Mọi endpoint đọc/ghi có kiểm tra ownership bằng `user_id` lấy từ server session không?

Trả về báo cáo dạng bảng gồm: Mức độ (Critical / High / Medium / Low), File & dòng, Vấn đề, và Cách khắc phục đề xuất.
```
