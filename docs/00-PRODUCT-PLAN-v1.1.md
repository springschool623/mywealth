# MyWealth — Product & Implementation Plan (v1.1)

**Phiên bản:** 1.1 (Cập nhật từ v1.0 theo định hướng Tài chính cá nhân + Quy trình học & theo dõi Trading)\
**Ngày cập nhật:** 2026-12-25\
**Định hướng:** Personal-first, SaaS-ready\
**Mục tiêu chính:** Giúp cá nhân nắm rõ bức tranh tài chính thực tế, tách bạch 3 vùng vốn để bảo toàn tiền khẩn cấp, và rèn luyện kỷ luật Trading thông qua quy trình 4 bước khép kín.

---

## 1. Tầm nhìn & Nguyên tắc sản phẩm

MyWealth kết hợp hai trụ cột ngang nhau trong một ứng dụng web duy nhất:
1. **Tài chính cá nhân & Tài sản ròng (`Net Worth`):** Thu/chi, chuyển khoản nội bộ, ngân sách, tài sản, nợ phải trả, và tách bạch 3 vùng vốn.
2. **Quy trình theo dõi & học Trading an toàn:** `Pre-Trade Checklist & Position Size Calculator` → `Trading Journal` (`PAPER`/`REAL`) → `Post-Trade Review & Mistake Tagging` → `Trading Playbook & Knowledge Base` (Markdown) + `Risk Center`.

### 1.1 Nguyên tắc cốt lõi
1. Bảo toàn vốn quan trọng hơn tối đa hóa lợi nhuận.
2. Minh bạch nguồn dữ liệu, ngày định giá và công thức của mọi con số.
3. Tách biệt dữ liệu thực (`REAL` / `ACTUAL`), ước tính (`MANUAL`), giả định (`HYPOTHETICAL`) và giao dịch thử nghiệm (`PAPER`).
4. Không đặt lệnh tự động qua sàn/broker trong MVP.
5. Không trình bày nội dung học tập như lời khuyên đầu tư cá nhân hóa.
6. Người dùng kiểm soát và xuất được toàn bộ dữ liệu của mình.
7. Thiết kế cho 1 người dùng trước (personal-first) nhưng cấu trúc DB/API sẵn sàng mở rộng multi-user SaaS.

---

## 2. Phân tách 3 Vùng Vốn (Capital Ring-fencing)

Mọi tài khoản tài chính (`financial_accounts`) bắt buộc thuộc đúng 1 trong 3 vùng vốn:

| Vùng vốn (`capital_bucket`) | Mục đích | Quy tắc |
| :--- | :--- | :--- |
| `EMERGENCY_SPENDING` | Quỹ khẩn cấp & chi tiêu hàng tháng | Tách rời tuyệt đối khỏi vốn Trading và đầu tư rủi ro. Hiển thị số tháng chi tiêu dự phòng (`Emergency Fund Months`). |
| `LONG_TERM_INVESTMENT` | Tích lũy & đầu tư dài hạn | Phục vụ danh mục nắm giữ dài hạn (Chặng 3). |
| `TRADING` | Vốn học & thực hành Trading (`REAL`) | Bị kiểm soát bởi giới hạn `Risk Center` (ví dụ gợi ý học tập: tối đa 5%–10% Net Worth cho vốn trading, 0.25%–0.5% rủi ro/lệnh). |

---

## 3. Các Non-Goals (Không làm trong MVP)

- Không kết nối đặt lệnh thật (broker/exchange order execution).
- Không lưu ký tài sản/tiền của người dùng.
- Không margin / leverage trong giai đoạn học tập.
- Không cam kết lợi nhuận hoặc AI tự động giao dịch.
- Không phụ thuộc API giá thị trường real-time.
- Không social trading / copy trading / leaderboard.
- Không công cụ kê khai thuế chuyên sâu.
- Không xây hệ thống LMS (khóa học video/quiz phức tạp) trong MVP — thay bằng **Trading Playbook & Knowledge Base** dạng Markdown liên kết trực tiếp với lệnh giao dịch.

---

## 4. Quy trình Trading 4 Bước Khép kín (Điểm nhấn v1.1)

1. **Bước 1 — Pre-Trade Checklist & `Position Size Calculator`:**
   - Nhập vốn Trading, `% rủi ro tối đa/lệnh`, hướng lệnh (`LONG`/`SHORT`), `Entry`, `Stop Loss`, `Take Profit`.
   - Hệ thống tự tính: `risk_amount`, `stop_distance`, `max_quantity` (làm tròn xuống `ROUND_DOWN`), giá trị vị thế, và tỷ lệ `Risk:Reward (R:R)`.
   - Cảnh báo nếu vượt `% rủi ro/lệnh` hoặc vượt vốn khả dụng trong bucket `TRADING`.
   - Checklist kỷ luật nhanh trước khi vào lệnh (vd: *Đúng setup Playbook? Đã có Stop Loss? Không FOMO?*).
2. **Bước 2 — Ghi nhận lệnh (`Trading Journal` — Tách biệt `PAPER` / `REAL`):**
   - Gắn nhãn `mode = PAPER` (tiền ảo học tập) hoặc `mode = REAL` (tiền thật).
   - `PAPER` vẫn tính đầy đủ metric hiệu suất nhưng **không bao giờ** ảnh hưởng đến `Net Worth` thật.
   - Ghi phí (`fees`), `entry_price`, `exit_price`, lý do vào/ra lệnh, và liên kết đến `strategy` / `playbook_note`.
3. **Bước 3 — Post-Trade Review & `Mistake Tagging`:**
   - Sau khi đóng lệnh, đánh giá `followed_plan` (`true`/`false`), trạng thái cảm xúc, bài học rút ra.
   - Gắn các thẻ lỗi (`mistake_tags`): vd *FOMO, Vào sớm, Dời Stop Loss, Chốt non, Overtrading, Không đúng setup*.
   - Bảng phân tích thống kê **lỗi nào đang gây lỗ ròng nhiều nhất** và **tỷ lệ thắng khi tuân thủ kế hoạch vs phá luật**.
4. **Bước 4 — `Trading Playbook & Knowledge Base`:**
   - Ghi chú kiến thức, khái niệm quản trị rủi ro và setup chiến lược bằng Markdown có cấu trúc.
   - Liên kết trực tiếp bài học/setup với các lệnh giao dịch thực tế để ôn tập bằng dữ liệu của chính mình.

---

## 5. Lộ trình Triển khai 3 Chặng

### Chặng 1 — Core Wealth & Cash Flow (Nền tảng & Dòng tiền)
Mục tiêu: Sử dụng thực tế ngay để kiểm soát thu chi, tài sản, nợ và 3 vùng vốn.
- **Slice 1.1:** Khởi tạo `pnpm` monorepo (`frontend/`, `backend/`, `packages/shared/`), Docker Compose (PostgreSQL + Backend + Frontend), Prisma setup, script backup `pg_dump`.
- **Slice 1.2:** Auth & User Settings (JWT `HttpOnly` cookie, refresh token rotation, `APP_REGISTRATION_ENABLED`, tiền tệ mặc định `VND`, timezone `Asia/Ho_Chi_Minh`).
- **Slice 1.3:** Financial Accounts (`capital_bucket`, `opening_balance`, reconciliation `ADJUSTMENT`) & Transaction Categories.
- **Slice 1.4:** Transactions (`INCOME`, `EXPENSE`), Two-leg Transfers (`transfer_group_id`), Quick-Add Transaction (`50k`/`2.5tr`), và Monthly Budgets.
- **Slice 1.5:** Manual Assets (chỉ tài sản ngoài danh mục), Liabilities, Asset Valuations, `fx_rates`, và `audit_logs`.
- **Slice 1.6:** Dashboard v1: `Net Worth SSOT`, `3-Bucket Allocation`, Cash Flow theo tháng, Emergency Fund Months, lịch sử `Net Worth`, xuất CSV cơ bản.

**Tiêu chí nghiệm thu Chặng 1:**
- Nhập được tài khoản 3 vùng vốn, thu/chi, chuyển khoản nội bộ, tài sản thủ công và nợ.
- Chuyển khoản nội bộ không làm méo tổng Thu/Chi.
- `Net Worth` đối soát khớp 100% với bản ghi gốc (không đếm trùng).
- Ownership test pass (user A không đọc/ghi được dữ liệu user B).
- Chạy thành công backup & restore PostgreSQL thử nghiệm.

### Chặng 2 — Trading Workflow & Risk Guardrails (Trọng tâm học Trading)
Mục tiêu: Vận hành đầy đủ quy trình học và thực hành Trading kỷ luật.
- **Slice 2.1:** Risk Profile & Risk Rules (`max_trading_allocation_pct`, `max_risk_per_trade_pct`, `max_drawdown_alert_pct`, giới hạn số lệnh thua liên tiếp / ngày).
- **Slice 2.2:** Trading Strategies & `Position Size Calculator` (standalone tool + liên kết vào form tạo lệnh).
- **Slice 2.3:** Trading Journal (`PAPER` & `REAL`), Pre-Trade Checklist, ghi phí, tính `planned_risk_amount`, `net_pnl`, `r_multiple`.
- **Slice 2.4:** Post-Trade Review, `mistake_tags`, và `Trading Analytics` (Win Rate, Avg Win/Loss, Profit Factor, Expectancy, Max Drawdown, P&L theo Mistake Tag, tách biệt `PAPER` / `REAL`).
- **Slice 2.5:** `Risk Center` (cảnh báo khi vượt rủi ro/lệnh, drawdown, tỷ trọng vốn trading, ghi nhận acknowledge cảnh báo) + `Trading Playbook` (Markdown notes liên kết strategy & trades).

**Tiêu chí nghiệm thu Chặng 2:**
- `Position Size Calculator` khớp 100% Golden Fixtures trong `docs/01-CALCULATION-SPEC.md` (không bao giờ làm tròn lên vượt rủi ro).
- Lệnh `PAPER` hoàn toàn không thay đổi `Net Worth` hoặc số dư `financial_accounts`.
- Phí giao dịch luôn được trừ vào `Net P&L`.
- Mọi chỉ số Trading có giải thích định nghĩa ngay trên UI.
- Không có bất kỳ logic đặt lệnh ra bên ngoài nào.

### Chặng 3 — Long-Term Investing, Goals & Reporting
Mục tiêu: Mở rộng theo dõi đầu tư dài hạn, mục tiêu tài chính và tự động hóa nhập liệu.
- **Slice 3.1:** Portfolios, Instruments, `instrument_prices` (kèm màn hình **Batch Price Update** cập nhật giá hàng loạt).
- **Slice 3.2:** Investment Transactions (`BUY`, `SELL`, `DEPOSIT`, `WITHDRAWAL`, `FEE`, `DIVIDEND`), tính `holdings` theo **Weighted Average Cost (WAC)**, tách bạch Realized & Unrealized P&L, tích hợp vào `Net Worth SSOT`.
- **Slice 3.3:** Financial Goals (quỹ khẩn cấp, nhà, hưu trí...) & Scenario Calculator (Conservative / Base / Optimistic, có giả định lạm phát, gắn nhãn hypothetical).
- **Slice 3.4:** CSV Import (file mẫu, preview, phát hiện trùng theo fingerprint & `import_batches` hỗ trợ rollback) & Báo cáo tháng/năm.
- **Slice 3.5:** Market Trends API, Biểu đồ tăng/giảm & Đánh giá mỗi ngày (Read-Only, Educational):
  - Kéo dữ liệu xu hướng chứng khoán & lịch sử giá (OHLCV) qua `MarketDataProvider` interface (có cache trong DB, fallback an toàn khi provider gián đoạn).
  - Biểu đồ tăng/giảm (kèm Table toggle) cho chỉ số & mã theo dõi.
  - Bản tin **Đánh giá mỗi ngày (Daily Digest)** tổng hợp thống kê khách quan (% thay đổi, khối lượng, xu hướng MA/biến động), luôn hiển thị nguồn dữ liệu, thời điểm `as_of`, và gắn nhãn **thông tin tham khảo học tập — không phải khuyến nghị mua/bán cá nhân hóa**.

### Post-MVP (Tùy chọn sau khi Chặng 1–3 ổn định)
- AI Financial Assistant (chỉ đọc tóm tắt/giải thích dữ liệu với sự đồng ý rõ ràng về quyền riêng tư).
- Tích hợp lấy giá tự động (qua provider interface).
- Service Python cho backtesting định lượng.
- Mở rộng multi-user SaaS, thanh toán gói thuê bao, rà soát pháp lý VN.

---

## 6. Sitemap Điều hướng

```text
MyWealth
├── Dashboard (Net Worth SSOT, 3-Bucket Allocation, Cash Flow, Alerts)
├── Personal Finance
│   ├── Accounts (theo 3 vùng vốn + Reconcile)
│   ├── Transactions (Quick-Add + Transfers)
│   ├── Categories
│   └── Budgets
├── My Assets (Tài sản thủ công & Nợ)
│   ├── Assets & Valuation History
│   └── Liabilities
├── Trading (Bộ lọc global: REAL / PAPER)
│   ├── Position Size Calculator & Pre-Trade Checklist
│   ├── Trading Journal
│   ├── Strategies & Mistake Tags
│   ├── Post-Trade Reviews & Analytics
│   └── Playbook (Markdown Knowledge Base)
├── Risk Center
│   ├── Risk Profile & Limits
│   ├── Capital Allocation & Exposure
│   ├── Drawdown Monitor
│   └── Alerts History
├── Investments (Chặng 3)
│   ├── Portfolios & Holdings (WAC)
│   ├── Transactions
│   └── Batch Price Update
├── Financial Goals (Chặng 3)
├── Reports & Import/Export
└── Settings (Profile, Currency, Timezone, FX Rates, Security)
```

---

## 7. Tech Stack & Kiến trúc

Xem chi tiết tại `AGENTS.md`, `.agents/rules/03-architecture-conventions.md`, và `docs/decisions/ADR-001-tech-stack.md`:
- **Monorepo:** `pnpm` workspace (`frontend/`, `backend/`, `packages/shared/`)
- **Frontend:** React + TypeScript + Vite + Tailwind CSS + shadcn/ui + Recharts + `decimal.js`
- **Backend:** NestJS (Modular Monolith) + PostgreSQL + Prisma (`NUMERIC(24, 8)`) + `decimal.js`
- **UX đặc thù Việt Nam:** Format VND không thập phân (`15.000.000 ₫`), nhập tắt (`50k`, `2.5tr`), Quick-Add button (`+` / phím tắt `N`), Batch Price Update, chuẩn bị sẵn key i18n (VI/EN).
