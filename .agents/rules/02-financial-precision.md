# Rule 02 — Financial Precision & Accounting Rules

## 1. Kiểu dữ liệu & Số học chính xác (Bắt buộc)

1. **PostgreSQL:**
   - Mọi cột tiền tệ, số lượng, giá, phí, tỷ giá phải dùng `NUMERIC(24, 8)`.
   - Tuyệt đối không dùng `REAL`, `DOUBLE PRECISION`, hay `FLOAT`.
   - Mọi thời điểm lưu dưới dạng `TIMESTAMPTZ` (UTC); chỉ chuyển sang timezone người dùng (`user_settings.timezone`, mặc định `Asia/Ho_Chi_Minh`) khi hiển thị.
   - Mọi giá trị tiền tệ phải đi kèm mã tiền tệ chuẩn ISO 4217 (`currency_code`, ví dụ: `VND`, `USD`).
2. **Backend (NestJS + Prisma) & Frontend (React):**
   - Dùng `Prisma.Decimal` ở tầng DB/ORM và `decimal.js` cho **mọi phép toán tài chính** (cộng, trừ, nhân, chia, phần trăm, P&L, `Position Size`, tỷ giá, `WAC`, `Drawdown`).
   - **Cấm tuyệt đối** dùng toán tử số học JS (`+`, `-`, `*`, `/`) hoặc `Number()`, `parseFloat()` để tính toán tiền tệ/khối lượng. (Chỉ cho phép dùng `number` để đưa vào thư viện vẽ biểu đồ Recharts ở bước render cuối cùng, không dùng để tính tổng hay lưu trữ.)
3. **Serialization qua JSON API:**
   - Mọi trường tiền tệ, giá, khối lượng, phí, tỷ giá, tỷ lệ phần trăm trong request/response JSON phải ở dạng **`string`** (ví dụ: `"15000000.00000000"` hoặc `"15000000"`).
   - Trong `packages/shared/`, định nghĩa Zod schema `DecimalStringSchema` kiểm tra định dạng số thập phân hợp lệ dạng chuỗi.

## 2. Quy tắc làm tròn & Hiển thị

- **Trong khi tính toán nội bộ:** Giữ nguyên độ chính xác cao của `decimal.js` (không làm tròn sớm ở các bước trung gian).
- **Khi lưu DB:** `NUMERIC(24, 8)`, làm tròn theo `Decimal.ROUND_HALF_UP` (hoặc `ROUND_DOWN` riêng cho `max_quantity` trong `Position Size Calculator` để không bao giờ vượt hạn mức rủi ro).
- **Khi hiển thị UI (Display Formatting):**
  - `VND`: 0 chữ số thập phân (ví dụ: `15.000.000 ₫`).
  - `USD` và tiền pháp định khác: 2 chữ số thập phân (ví dụ: `$1,250.50`).
  - Khối lượng cổ phiếu VN: số nguyên (lô chẵn/lẻ tùy cấu hình); Crypto/Units: tối đa 8 chữ số thập phân (cắt số `0` thừa ở cuối).
  - Tỷ lệ `%`: 2 chữ số thập phân (ví dụ: `0.50%`, `12.34%`).
  - Hệ số `R-multiple`, `Profit Factor`: 2 chữ số thập phân (ví dụ: `2.15R`).
- **Tối ưu nhập liệu VN:** Cho phép helper frontend parse nhập tắt (`50k` → `"50000"`, `2.5tr` / `2.5m` → `"2500000"`, `1ty` / `1b` → `"1000000000"`), kết quả trả về luôn là decimal string trước khi gửi API.

## 3. Single Source of Truth (SSOT) cho `Net Worth`

Công thức chuẩn (không được thay đổi nếu chưa có ADR mới):

```text
Total Assets = SUM(financial_accounts.current_balance)
             + SUM(assets.latest_valuation)          -- CHỈ tài sản ngoài danh mục / thủ công
             + SUM(portfolios.market_value)          -- CHẶNG 3: tính từ holdings × latest_price

Total Liabilities = SUM(liabilities.current_balance)

Net Worth = Total Assets - Total Liabilities
```

Quy tắc chống đếm trùng (Double-counting):
- **Tiền mặt & tiền gửi ngân hàng:** CHỈ lưu trong `financial_accounts`. Cấm người dùng/hệ thống nhập lặp thành bản ghi `assets`.
- **Chứng khoán / Quỹ / Crypto dài hạn (Chặng 3):** CHỈ tính từ `portfolios` (`investment_transactions` + `instrument_prices`). Không nhập lặp trong `assets`.
- **`assets`:** CHỈ dành cho bất động sản, vàng vật chất, phương tiện, hoặc tài sản khác định giá thủ công.
- **`trades` (Trading Journal):** Là sổ theo dõi hiệu suất và kỷ luật giao dịch; **không** cộng chồng vào `Net Worth` ngoài số dư vốn đã có trong `financial_accounts` (`capital_bucket = TRADING`).

## 4. Số dư đầu kỳ & Chuyển khoản nội bộ

- **Opening Balance & Reconciliation:** Mỗi `financial_accounts` có `opening_balance` và `opening_balance_date`. Điều chỉnh số dư thực tế phải tạo bản ghi loại `ADJUSTMENT` (không sửa đè `opening_balance` một cách âm thầm nếu đã có lịch sử giao dịch) và ghi `audit_logs`.
- **Chuyển khoản nội bộ (Two-leg Transfer):** Một lần chuyển từ tài khoản A sang tài khoản B phải được lưu trong **một DB transaction** thành **2 dòng** `finance_transactions` có chung `transfer_group_id`:
  - Dòng 1: `type = TRANSFER_OUT`, tài khoản nguồn A, số tiền gửi ra (kèm `fee_amount` nếu có phí chuyển).
  - Dòng 2: `type = TRANSFER_IN`, tài khoản đích B, số tiền thực nhận (hỗ trợ khác tiền tệ kèm `fx_rate_snapshot`).
  - **Không bao giờ** tính `TRANSFER_OUT` / `TRANSFER_IN` vào tổng Thu (`INCOME`) hoặc tổng Chi (`EXPENSE`).

## 5. Phương pháp Giá vốn (Cost Basis)

- Chốt duy nhất **Weighted Average Cost (WAC — Giá vốn bình quân gia quyền)** cho toàn bộ MVP (xem `docs/01-CALCULATION-SPEC.md` và `ADR-003`).
- Không được âm thầm trộn FIFO/LIFO với WAC giữa các báo cáo.
- Luôn tách biệt **Realized P&L** (đã chốt) và **Unrealized P&L** (chưa chốt).

## 6. Đa tiền tệ (FX)

- Mọi giao dịch giữ nguyên `original_amount` và `original_currency`.
- Khi quy đổi sang `reporting_currency`, tra tỷ giá hiệu lực gần nhất từ `fx_rates` (`effective_date <= txn_date`), lưu lại snapshot `fx_rate`, `fx_rate_date`, và `fx_source`.
- Nếu thiếu tỷ giá, API phải cảnh báo rõ (`missing_fx_rate`) thay vì tự gán tỷ giá `1`.
