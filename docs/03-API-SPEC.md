# REST API Specification (`/api/v1`)

**Base URL:** `/api/v1`\
**Content-Type:** `application/json`\
**Authentication:** `HttpOnly` cookies (`mw_access_token`, `mw_refresh_token`), client gửi `credentials: 'include'`.\
**Precision Rule:** Toàn bộ số tiền, giá, khối lượng, phí, tỷ giá, phần trăm trong JSON request/response là **`string`** (`DecimalStringSchema`).

---

## Standard Envelopes

**Success:**
```json
{
  "data": {},
  "meta": {
    "timestamp": "2026-12-25T17:00:00.000Z"
  }
}
```

**Error:**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu đầu vào không hợp lệ",
    "details": {}
  },
  "meta": {
    "timestamp": "2026-12-25T17:00:00.000Z"
  }
}
```

---

## 1. Auth & User (Chặng 1)

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `POST` | `/auth/register` | Đăng ký tài khoản (chỉ hoạt động khi `APP_REGISTRATION_ENABLED=true`, ngược lại `403 REGISTRATION_DISABLED`). |
| `POST` | `/auth/login` | Đăng nhập, set `HttpOnly` access & refresh cookies. |
| `POST` | `/auth/refresh` | Xoay vòng refresh token (revoked token cũ, cấp cặp mới). |
| `POST` | `/auth/logout` | Thu hồi refresh token và xóa cookies. |
| `GET` | `/auth/me` | Lấy thông tin user & `user_settings` hiện tại. |
| `PATCH` | `/users/settings` | Cập nhật `reporting_currency`, `timezone`, `locale`, `theme`. |

---

## 2. Personal Finance (Chặng 1)

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/financial-accounts` | Danh sách tài khoản kèm `current_balance` tính theo `docs/01-CALCULATION-SPEC.md`. |
| `POST` | `/financial-accounts` | Tạo tài khoản (`capital_bucket`, `opening_balance`, `opening_balance_date`). |
| `PATCH` | `/financial-accounts/:id` | Cập nhật thông tin hiển thị (không sửa âm thầm lịch sử số dư). |
| `POST` | `/financial-accounts/:id/reconcile` | Đối soát số dư thực tế → tự sinh giao dịch `ADJUSTMENT` + ghi `audit_logs`. |
| `GET` | `/categories` | Danh sách danh mục thu/chi (cây cha-con). |
| `POST` | `/categories` | Tạo danh mục mới. |
| `GET` | `/transactions` | Lọc theo `accountId`, `categoryId`, `type`, `from`, `to`, `page`, `limit`. |
| `POST` | `/transactions` | Tạo giao dịch `INCOME` / `EXPENSE`. |
| `PATCH` | `/transactions/:id` | Sửa giao dịch (ghi `before_state`/`after_state` vào `audit_logs`). |
| `DELETE` | `/transactions/:id` | Soft delete (`deleted_at`). |
| `POST` | `/transfers` | Tạo chuyển khoản nội bộ 2 bút toán (`TRANSFER_OUT` + `TRANSFER_IN`) chung `transfer_group_id`. |
| `GET` | `/budgets?month=2026-12` | Ngân sách theo tháng kèm số đã chi thực tế & tỷ lệ sử dụng. |
| `PUT` | `/budgets` | Tạo/cập nhật hạn mức ngân sách cho một danh mục/tháng. |

### Ví dụ payload `POST /api/v1/transfers`
```json
{
  "fromAccountId": "acc-emergency-uuid",
  "toAccountId": "acc-trading-uuid",
  "amount": "3000000",
  "feeAmount": "11000",
  "currencyCode": "VND",
  "transactionDate": "2026-12-25",
  "note": "Chuyển vốn học Trading tháng 12"
}
```

---

## 3. Assets, Liabilities, FX & Dashboard (Chặng 1)

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/assets` | Danh sách tài sản thủ công kèm `latest_valuation` và `valuation_date`. |
| `POST` | `/assets` | Tạo tài sản thủ công (reject `CASH`/`BANK` để chống đếm trùng). |
| `POST` | `/assets/:id/valuations` | Thêm mốc định giá mới (`source = MANUAL`). |
| `GET` | `/liabilities` | Danh sách nợ phải trả. |
| `POST` | `/liabilities` | Tạo khoản nợ mới. |
| `PATCH` | `/liabilities/:id` | Cập nhật dư nợ (kèm `as_of_date`, ghi `audit_logs`). |
| `GET` | `/fx-rates` | Danh sách tỷ giá đang dùng. |
| `POST` | `/fx-rates` | Thêm/cập nhật tỷ giá thủ công. |
| `GET` | `/dashboard/summary?currency=VND` | Tổng hợp `Net Worth SSOT`, `3-Bucket Allocation`, Cash Flow tháng hiện tại, `emergency_fund_months`, cảnh báo rủi ro. |
| `GET` | `/dashboard/net-worth-history?range=6m` | Dữ liệu biểu đồ lịch sử `Net Worth` từ `net_worth_snapshots`. |

### Ví dụ response `GET /api/v1/dashboard/summary`
```json
{
  "data": {
    "reportingCurrency": "VND",
    "asOfDate": "2026-12-25",
    "netWorth": "105000000",
    "totalAssets": "110000000",
    "totalLiabilities": "5000000",
    "breakdown": {
      "cashTotal": "90000000",
      "manualAssetsTotal": "20000000",
      "portfolioTotal": "0"
    },
    "capitalBuckets": {
      "EMERGENCY_SPENDING": { "amount": "30000000", "sharePct": "27.27" },
      "LONG_TERM_INVESTMENT": { "amount": "50000000", "sharePct": "45.45" },
      "TRADING": { "amount": "10000000", "sharePct": "9.09" }
    },
    "monthlyCashFlow": {
      "income": "15000000",
      "expense": "4511000",
      "savingsRatePct": "69.93"
    },
    "emergencyFundMonths": "3.00",
    "warnings": []
  },
  "meta": {
    "timestamp": "2026-12-25T17:00:00.000Z"
  }
}
```

---

## 4. Trading Workflow, Playbook & Risk Center (Chặng 2)

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `POST` | `/trading/position-size/calculate` | Tính khối lượng tối đa (`ROUND_DOWN`), rủi ro thực tế, `R:R`, cờ vượt vốn/giới hạn rủi ro (pure calc, không lưu DB). |
| `GET` | `/trading/strategies` | Danh sách chiến lược & `checklist_template`. |
| `POST` | `/trading/strategies` | Tạo chiến lược mới. |
| `GET` | `/trading/trades?mode=PAPER\|REAL&status=` | Danh sách lệnh theo **đúng 1 `mode` bắt buộc**. |
| `POST` | `/trading/trades` | Mở lệnh mới (tính `planned_risk_amount`, tự kiểm tra `risk_rules` và tạo `risk_alerts` nếu vượt giới hạn). |
| `POST` | `/trading/trades/:id/close` | Đóng lệnh (`exit_price`, `fees`, `closed_at`, `exit_reason`) → tự tính `net_pnl`, `r_multiple`. |
| `PUT` | `/trading/trades/:id/review` | Lưu Pre-Trade Checklist, cảm xúc, `followed_plan`, `discipline_score`, `lesson_learned`, và `mistakeTagIds`. |
| `GET` | `/trading/mistake-tags` | Danh sách thẻ lỗi. |
| `POST` | `/trading/mistake-tags` | Tạo thẻ lỗi tùy chỉnh. |
| `GET` | `/trading/analytics?mode=PAPER\|REAL&from=&to=` | Thống kê Win Rate, Profit Factor, Expectancy, Max Drawdown, Equity Curve, P&L theo Mistake Tag, `followed_plan` vs không. |
| `GET` | `/playbook/notes` | Danh sách ghi chú Playbook (lọc theo `note_type`, `strategyId`, `tag`). |
| `POST` | `/playbook/notes` | Tạo ghi chú Markdown mới (hỗ trợ gắn `linkedTradeIds`). |
| `PATCH` | `/playbook/notes/:id` | Cập nhật nội dung Markdown / liên kết lệnh. |
| `GET` | `/risk/profile` | Đọc `risk_profiles` hiện tại. |
| `PUT` | `/risk/profile` | Cập nhật các ngưỡng rủi ro (ghi `audit_logs`). |
| `GET` | `/risk/rules` | Danh sách quy tắc cảnh báo. |
| `PUT` | `/risk/rules/:id` | Bật/tắt hoặc sửa ngưỡng cảnh báo. |
| `GET` | `/risk/alerts?acknowledged=false` | Danh sách cảnh báo đang hoạt động / lịch sử. |
| `POST` | `/risk/alerts/:id/acknowledge` | Xác nhận đã đọc cảnh báo. |

### Ví dụ payload & response `POST /api/v1/trading/position-size/calculate`
Request:
```json
{
  "tradingCapital": "100000000",
  "riskPct": "0.5",
  "direction": "LONG",
  "entryPrice": "25000",
  "stopLoss": "23500",
  "takeProfit": "29500",
  "lotSize": "100",
  "quantityPrecision": 0
}
```
Response:
```json
{
  "data": {
    "riskAmount": "500000",
    "stopDistance": "1500",
    "maxQuantity": "300",
    "actualRisk": "450000",
    "actualRiskPct": "0.45",
    "positionValue": "7500000",
    "exceedsCapital": false,
    "riskRewardRatio": "3.00",
    "warnings": []
  },
  "meta": {
    "timestamp": "2026-12-25T17:00:00.000Z"
  }
}
```

---

## 5. Investments, Goals & Reports (Tóm tắt Chặng 3)

Sẽ được đặc tả chi tiết hơn ngay trước khi bắt đầu Chặng 3:
- `GET/POST /portfolios`, `GET /portfolios/:id/holdings`
- `GET/POST /instruments`, `POST /instruments/prices/batch` (Batch Price Update)
- `GET/POST /investment-transactions` (tính WAC & cập nhật `holdings_snapshots`)
- `GET/POST /goals`, `POST /goals/:id/contributions`, `POST /goals/:id/simulate`
- `POST /imports/preview`, `POST /imports/:batchId/commit`, `POST /imports/:batchId/rollback`
- `GET /exports/full-json`, `GET /exports/csv?module=...`
- Market Trends & Daily Digest (Slice 3.5 — Read-Only, qua `MarketDataProvider`, luôn kèm nguồn dữ liệu & `as_of`, gắn nhãn thông tin tham khảo học tập):
  - `GET /market/trends`
  - `GET /market/instruments/:symbol/candles`
  - `GET /market/daily-digest`
  - `POST /market/sync`
