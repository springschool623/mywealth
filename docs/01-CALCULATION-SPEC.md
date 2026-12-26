# Calculation Specification & Golden Financial Test Fixtures

Tài liệu này là **nguồn sự thật duy nhất** cho mọi công thức tính toán tài chính trong MyWealth. Mọi hàm tính toán ở Backend (`backend/src/modules/*/`) phải dùng `decimal.js` và pass **100% Golden Fixtures** dưới đây.

---

## Quy ước chung

- Độ chính xác lưu trữ DB: `NUMERIC(24, 8)`.
- Quy tắc làm tròn mặc định khi lưu kết quả: `Decimal.ROUND_HALF_UP`.
- Ngoại lệ an toàn rủi ro: `max_quantity` trong `Position Size Calculator` luôn làm tròn **xuống** (`Decimal.ROUND_DOWN`).
- JSON API serialize mọi số thập phân thành `string`.
- Không làm tròn ở các bước trung gian.

---

## 1. Số dư tài khoản (`Account Balance`)

### Công thức
```text
current_balance = opening_balance
                + SUM(amount WHERE type = 'INCOME')
                - SUM(amount WHERE type = 'EXPENSE')
                + SUM(amount WHERE type = 'TRANSFER_IN')
                - SUM(amount WHERE type = 'TRANSFER_OUT')
                - SUM(fee_amount WHERE type IN ('TRANSFER_OUT', 'EXPENSE'))
                + SUM(amount WHERE type = 'ADJUSTMENT')   -- có thể âm hoặc dương
```
*Lưu ý:* Chỉ tính các bản ghi có `deleted_at IS NULL` và `transaction_date >= opening_balance_date`. Nếu có bản ghi trước `opening_balance_date`, không tính vào số dư (hoặc phải cảnh báo người dùng trên UI).

### Golden Fixture GF-01: Account Balance & Two-leg Transfer
- Tài khoản A (`EMERGENCY_SPENDING`, VND): `opening_balance = "10000000"` (`2026-12-01`)
- Tài khoản B (`TRADING`, VND): `opening_balance = "2000000"` (`2026-12-01`)
- Giao dịch:
  1. `INCOME` vào A: `"15000000"` (lương)
  2. `EXPENSE` từ A: `"4500000"` (sinh hoạt)
  3. Chuyển khoản nội bộ A → B (`transfer_group_id = "g1"`): gửi `"3000000"`, phí chuyển `"11000"` (chịu ở A), B thực nhận `"3000000"`
  4. `ADJUSTMENT` ở A: `"-50000"` (đối soát chênh lệch thực tế)
- **Kết quả kỳ vọng:**
  - `A.current_balance` = `10000000 + 15000000 - 4500000 - 3000000 - 11000 - 50000` = **`"17439000"`**
  - `B.current_balance` = `2000000 + 3000000` = **`"5000000"`**
  - Tổng thu tháng (`monthly_income`) = **`"15000000"`** *(KHÔNG cộng `3000000` chuyển khoản)*
  - Tổng chi tháng (`monthly_expense`) = `4500000 + 11000` = **`"4511000"`** *(phí chuyển khoản tính vào chi phí; KHÔNG cộng `3000000` gốc chuyển)*
  - Tổng tiền mặt (A + B) = **`"22439000"`**

---

## 2. `Net Worth` SSOT & Phân bổ 3 Vùng Vốn

### Công thức
```text
cash_total        = SUM(financial_accounts.current_balance converted to reporting_currency)
manual_assets     = SUM(assets.latest_valuation converted to reporting_currency)
portfolio_value   = SUM(holdings_snapshots.market_value converted to reporting_currency)  -- Chặng 3 (0 ở Chặng 1-2)
total_assets      = cash_total + manual_assets + portfolio_value
total_liabilities = SUM(liabilities.current_balance converted to reporting_currency)

net_worth         = total_assets - total_liabilities
```

### Phân bổ 3 Vùng Vốn (Capital Buckets)
```text
bucket_total(k)   = SUM(financial_accounts.current_balance WHERE capital_bucket = k)
bucket_share_pct(k) = (total_assets > 0) ? (bucket_total(k) / total_assets) * 100 : 0
```
*Ghi chú:* Trong Chặng 3, `portfolio_value` của các danh mục dài hạn được cộng thêm vào nhóm hiển thị `LONG_TERM_INVESTMENT`.

### Số tháng Quỹ khẩn cấp (`Emergency Fund Months`)
```text
emergency_fund_months = (avg_monthly_expense > 0)
                      ? bucket_total('EMERGENCY_SPENDING') / avg_monthly_expense
                      : null   -- Hiển thị "Chưa đủ dữ liệu chi tiêu"
```
`avg_monthly_expense`: trung bình chi tiêu (`EXPENSE`) của 3 tháng hoàn chỉnh gần nhất (hoặc số tháng thực tế có dữ liệu nếu ít hơn 3).

### Golden Fixture GF-02: Net Worth SSOT
- Tài khoản `EMERGENCY_SPENDING`: `"30000000"` VND
- Tài khoản `LONG_TERM_INVESTMENT`: `"50000000"` VND
- Tài khoản `TRADING`: `"10000000"` VND
- Tài sản thủ công (`assets` — vàng vật chất): `"20000000"` VND
- Nợ (`liabilities` — dư nợ thẻ tín dụng): `"5000000"` VND
- Chi tiêu trung bình tháng: `"10000000"` VND
- **Kết quả kỳ vọng:**
  - `cash_total` = `"90000000"`
  - `manual_assets` = `"20000000"`
  - `portfolio_value` = `"0"`
  - `total_assets` = `"110000000"`
  - `total_liabilities` = `"5000000"`
  - `net_worth` = **`"105000000"`**
  - `emergency_fund_months` = `30000000 / 10000000` = **`"3.00"`**
  - Tỷ trọng vốn Trading trên `total_assets` = `10000000 / 110000000 * 100` = **`"9.09"`%**

---

## 3. `Position Size Calculator` (Bước 1 Quy trình Trading)

### Đầu vào
- `trading_capital` (> 0)
- `risk_pct` (ví dụ `"0.5"` nghĩa là `0.5%`, > 0)
- `direction`: `LONG` | `SHORT`
- `entry_price` (> 0)
- `stop_loss` (> 0; bắt buộc `< entry_price` với `LONG`, `> entry_price` với `SHORT`)
- `take_profit` (tùy chọn; nếu có: `> entry_price` với `LONG`, `< entry_price` với `SHORT`)
- `lot_size` (mặc định `"1"`; cổ phiếu VN có thể đặt `"100"`)
- `quantity_precision` (mặc định `0` cho cổ phiếu, `8` cho crypto)

### Công thức
```text
risk_amount       = trading_capital * (risk_pct / 100)
stop_distance     = |entry_price - stop_loss|
raw_max_quantity  = risk_amount / stop_distance
-- Làm tròn XUỐNG theo bội số lot_size và quantity_precision để KHÔNG vượt rủi ro
max_quantity      = floor_to_step(raw_max_quantity, step = lot_size hoặc 10^(-quantity_precision))
actual_risk       = max_quantity * stop_distance
position_value    = max_quantity * entry_price
exceeds_capital   = position_value > trading_capital
risk_reward_ratio = (take_profit != null)
                  ? |take_profit - entry_price| / stop_distance
                  : null
```
*Ghi chú:* Nếu `exceeds_capital = true`, hệ thống vẫn trả về `max_quantity` theo rủi ro và đồng thời trả thêm `max_quantity_by_capital = floor_to_step(trading_capital / entry_price, step)` kèm cờ cảnh báo `EXCEEDS_TRADING_CAPITAL` (nhắc không dùng margin).

### Golden Fixture GF-03A: Cổ phiếu VN (Lô 100, LONG)
- `trading_capital = "100000000"` VND
- `risk_pct = "0.5"` (`0.5%`)
- `direction = "LONG"`
- `entry_price = "25000"`
- `stop_loss = "23500"`
- `take_profit = "29500"`
- `lot_size = "100"`
- **Kết quả kỳ vọng:**
  - `risk_amount` = `100000000 * 0.005` = **`"500000"`**
  - `stop_distance` = `|25000 - 23500|` = **`"1500"`**
  - `raw_max_quantity` = `500000 / 1500` = `333.3333...`
  - `max_quantity` (làm tròn xuống bội số 100) = **`"300"`**
  - `actual_risk` = `300 * 1500` = **`"450000"`** (`0.45%` vốn)
  - `position_value` = `300 * 25000` = **`"7500000"`**
  - `exceeds_capital` = **`false`**
  - `risk_reward_ratio` = `|29500 - 25000| / 1500` = `4500 / 1500` = **`"3.00"`**

### Golden Fixture GF-03B: Crypto (Số lẻ, SHORT)
- `trading_capital = "1000"` USD
- `risk_pct = "1.0"`
- `direction = "SHORT"`
- `entry_price = "2000"`
- `stop_loss = "2050"`
- `take_profit = "1850"`
- `lot_size = "0.001"`
- **Kết quả kỳ vọng:**
  - `risk_amount` = **`"10"`**
  - `stop_distance` = **`"50"`**
  - `max_quantity` = **`"0.2"`** (hoặc `"0.200"`)
  - `actual_risk` = **`"10"`**
  - `position_value` = **`"400"`**
  - `exceeds_capital` = **`false`**
  - `risk_reward_ratio` = **`"3.00"`**

---

## 4. Chỉ số hiệu suất Trading (`Trading Analytics`)

**Quy tắc bắt buộc:** Mọi thống kê phải lọc theo **đúng 1 `mode`** (`PAPER` hoặc `REAL`) tại một thời điểm, chỉ tính trên lệnh có `status = 'CLOSED'`.

### Công thức từng lệnh
```text
gross_pnl = (direction == 'LONG')
          ? (exit_price - entry_price) * quantity
          : (entry_price - exit_price) * quantity

net_pnl   = gross_pnl - fees

planned_risk_amount = |entry_price - stop_loss| * quantity   -- khi stop_loss != null
r_multiple          = (planned_risk_amount > 0)
                    ? net_pnl / planned_risk_amount
                    : null
```

### Công thức tổng hợp
- Phân loại lệnh: Thắng (`net_pnl > 0`), Thua (`net_pnl < 0`), Hòa vốn (`net_pnl == 0`).
- `win_rate_pct = (total_trades > 0) ? (winning_trades / total_trades) * 100 : 0`
- `avg_win = (winning_trades > 0) ? SUM(net_pnl > 0) / winning_trades : 0`
- `avg_loss = (losing_trades > 0) ? ABS(SUM(net_pnl < 0)) / losing_trades : 0`
- `profit_factor = (gross_loss_abs > 0) ? gross_profit / gross_loss_abs : null` *(hiển thị `"∞"` hoặc `"N/A"` nếu chưa có lệnh thua)*
- `expectancy = (total_trades > 0) ? SUM(net_pnl) / total_trades : 0`
- `max_drawdown`: Tính trên đường cong vốn lũy kế (`equity_curve = initial_capital + cumulative_net_pnl`, hoặc `peak_cum_pnl - current_cum_pnl` nếu tính drawdown tuyệt đối):
  - `drawdown_abs(t) = running_peak_equity(t) - equity(t)`
  - `drawdown_pct(t) = (running_peak_equity(t) > 0) ? (drawdown_abs(t) / running_peak_equity(t)) * 100 : 0`
  - `max_drawdown_abs = MAX(drawdown_abs(t))`
  - `max_drawdown_pct = MAX(drawdown_pct(t))`
- **Mistake Tag P&L:** Với mỗi `mistake_tag`, tính `trade_count`, `net_pnl_sum`, `avg_r_multiple`. (Một lệnh có thể có nhiều tag, nên UI phải ghi chú rõ tổng P&L các tag không cộng trực tiếp thành tổng P&L tài khoản.)

### Golden Fixture GF-04: Trading Analytics (5 lệnh đã đóng, `mode = PAPER`, vốn gốc `"10000"`)
| # | Net P&L | Planned Risk | R-multiple |
| :--- | :---: | :---: | :---: |
| 1 | `"+300"` | `"100"` | `"+3.00"` |
| 2 | `"-100"` | `"100"` | `"-1.00"` |
| 3 | `"-100"` | `"100"` | `"-1.00"` |
| 4 | `"+200"` | `"100"` | `"+2.00"` |
| 5 | `"-50"` | `"100"` | `"-0.50"` |

- **Kết quả kỳ vọng:**
  - `total_trades = 5`, `winning_trades = 2`, `losing_trades = 3`
  - `win_rate_pct` = `2 / 5 * 100` = **`"40.00"`%**
  - `total_net_pnl` = `300 - 100 - 100 + 200 - 50` = **`"250"`**
  - `gross_profit` = **`"500"`**, `gross_loss_abs` = **`"250"`**
  - `avg_win` = **`"250.00"`**, `avg_loss` = **`"83.33"`** (`250 / 3`)
  - `profit_factor` = `500 / 250` = **`"2.00"`** *(chứng minh Win Rate 40% vẫn có lãi dương)*
  - `expectancy` = `250 / 5` = **`"50.00"`**
  - Equity curve: `10000 → 10300 (peak) → 10200 → 10100 (trough, DD = 200) → 10300 → 10250`
  - `max_drawdown_abs` = **`"200.00"`**
  - `max_drawdown_pct` = `200 / 10300 * 100` = **`"1.94"`%**

---

## 5. Danh mục đầu tư — Weighted Average Cost (WAC, Chặng 3)

### Quy tắc hạch toán
- **BUY:**
  - `new_total_cost = old_total_cost + (quantity * price) + fee`
  - `new_quantity   = old_quantity + quantity`
  - `new_avg_cost   = new_total_cost / new_quantity`
- **SELL:**
  - `cost_of_sold   = sell_quantity * current_avg_cost`
  - `proceeds       = (sell_quantity * sell_price) - fee`
  - `realized_pnl  += proceeds - cost_of_sold`
  - `new_quantity   = old_quantity - sell_quantity`
  - `new_total_cost = old_total_cost - cost_of_sold` *(với trường hợp bán hết `new_quantity == 0`: đặt `total_cost = 0`, `avg_cost = 0`)*
  - *`avg_cost` không đổi khi bán một phần.*
  - Không cho phép bán vượt `old_quantity` (trả lỗi `INSUFFICIENT_HOLDINGS`).
- **DIVIDEND (cổ tức tiền mặt):**
  - Ghi tăng `total_dividends` (và dòng tiền mặt nếu liên kết tài khoản); **không** làm giảm `avg_cost` trong MVP.
- **Unrealized P&L (tại `latest_price`):**
  - `market_value   = current_quantity * latest_price`
  - `unrealized_pnl = market_value - current_total_cost`

### Golden Fixture GF-05: WAC, Realized & Unrealized P&L
1. **BUY** 100 cp giá `"50"`, phí `"10"` → `qty = "100"`, `total_cost = "5010"`, `avg_cost = "50.10"`
2. **BUY** 100 cp giá `"60"`, phí `"10"` → `qty = "200"`, `total_cost = "11020"`, `avg_cost = "55.10"`
3. **SELL** 50 cp giá `"70"`, phí `"10"`:
   - `cost_of_sold` = `50 * 55.10` = `"2755"`
   - `proceeds` = `(50 * 70) - 10` = `"3490"`
   - `realized_pnl` = `3490 - 2755` = **`"735.00"`**
   - `qty` còn lại = **`"150"`**
   - `total_cost` còn lại = `11020 - 2755` = **`"8265.00"`**
   - `avg_cost` = **`"55.10"`**
4. **DIVIDEND** tiền mặt: `"200"` → `total_dividends = "200.00"` *(giá vốn giữ nguyên `"55.10"`)*
5. Giá hiện tại (`latest_price`) = `"65"`:
   - `market_value` = `150 * 65` = **`"9750.00"`**
   - `unrealized_pnl` = `9750 - 8265` = **`"1485.00"`**
   - Tổng P&L (bao gồm cổ tức) = `735 + 1485 + 200` = **`"2420.00"`**

---

## 6. Quy đổi ngoại tệ (`FX Conversion`)

- Tra `fx_rates` theo `base_currency = original_currency`, `quote_currency = reporting_currency`, lấy bản ghi có `effective_date <= as_of_date` mới nhất.
- Nếu không tìm thấy trực tiếp, thử nghịch đảo `1 / rate(quote -> base)`.
- Nếu vẫn không tìm thấy: trả cờ cảnh báo `MISSING_FX_RATE`, **không** tự giả định tỷ giá bằng `1`.
