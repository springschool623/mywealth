# ADR-002: Net Worth SSOT & Phân tách 3 Vùng Vốn (Capital Ring-fencing)

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-25

## Bối cảnh
Nếu cả `financial_accounts`, `assets`, `portfolios`, và `trades` đều cho phép nhập tiền mặt hoặc chứng khoán, tổng `Net Worth` rất dễ bị đếm trùng (double-counting). Đồng thời, mục tiêu học Trading cần bảo vệ tuyệt đối Quỹ khẩn cấp.

## Quyết định
1. Áp dụng **Single Source of Truth (SSOT)** cho `Net Worth`:
   - `financial_accounts`: Nguồn duy nhất cho tiền mặt, ngân hàng, ví điện tử, tiền mặt trên tài khoản chứng khoán/sàn.
   - `portfolios` (Chặng 3): Nguồn duy nhất cho chứng khoán, quỹ, crypto nắm giữ dài hạn.
   - `assets`: **Chỉ** lưu tài sản ngoài danh mục / định giá thủ công (bất động sản, vàng vật chất, phương tiện, tài sản khác). Backend reject nếu người dùng cố tạo `asset_type` dạng `CASH` hoặc `BANK`.
   - `trades`: Không tự cộng chồng lên `Net Worth` ngoài số dư vốn đã có trong tài khoản `TRADING`.
2. Bắt buộc gán `capital_bucket` cho mọi `financial_accounts`:
   - `EMERGENCY_SPENDING`
   - `LONG_TERM_INVESTMENT`
   - `TRADING`

## Hệ quả
- Không còn sai lệch đếm trùng trên Dashboard.
- Quỹ khẩn cấp được tách biệt rõ ràng và đo bằng chỉ số `emergency_fund_months`.
- `Risk Center` biết chính xác vốn Trading thực tế (`bucket = TRADING`) để cảnh báo tỷ trọng và rủi ro mỗi lệnh.
