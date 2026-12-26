# Database ERD & PostgreSQL Schema Design

**Database:** PostgreSQL 16+\
**ORM:** Prisma\
**Quy ước kiểu dữ liệu:**
- Primary Key: `UUID` (`gen_random_uuid()`)
- Tiền tệ / Khối lượng / Giá / Phí / Tỷ giá: `NUMERIC(24, 8)`
- Thời điểm: `TIMESTAMPTZ` (UTC)
- Ngày kế toán / định giá: `DATE`
- Mã tiền tệ: `CHAR(3)` (ISO 4217: `VND`, `USD`, ...)
- Soft delete: `deleted_at TIMESTAMPTZ NULL` trên các bảng giao dịch/tài khoản quan trọng.

---

## 1. Sơ đồ ERD tổng thể

```mermaid
erDiagram
    users ||--|| user_settings : has
    users ||--o{ refresh_tokens : owns
    users ||--o{ audit_logs : logs

    users ||--o{ financial_accounts : owns
    users ||--o{ transaction_categories : owns
    users ||--o{ finance_transactions : owns
    users ||--o{ budgets : owns
    users ||--o{ recurring_transactions : owns
    users ||--o{ import_batches : runs
    financial_accounts ||--o{ finance_transactions : contains
    transaction_categories ||--o{ finance_transactions : classifies
    transaction_categories ||--o{ budgets : limits
    import_batches ||--o{ finance_transactions : imports

    users ||--o{ assets : owns
    users ||--o{ liabilities : owns
    assets ||--o{ asset_valuations : tracks
    users ||--o{ net_worth_snapshots : snapshots

    users ||--o{ trading_strategies : defines
    users ||--o{ trades : records
    users ||--o{ mistake_tags : defines
    users ||--o{ playbook_notes : writes
    trading_strategies ||--o{ trades : guides
    trading_strategies ||--o{ playbook_notes : documents
    trades ||--o| trade_reviews : reviewed_by
    trades ||--o{ trade_mistake_tags : tagged_with
    mistake_tags ||--o{ trade_mistake_tags : applied_to
    trades ||--o{ playbook_trade_links : links
    playbook_notes ||--o{ playbook_trade_links : links

    users ||--|| risk_profiles : configures
    users ||--o{ risk_rules : configures
    users ||--o{ risk_alerts : receives
    risk_rules ||--o{ risk_alerts : triggers

    users ||--o{ portfolios : owns
    portfolios ||--o{ investment_transactions : records
    portfolios ||--o{ holdings_snapshots : snapshots
    instruments ||--o{ instrument_prices : priced_by
    instruments ||--o{ investment_transactions : traded_in
    instruments ||--o{ holdings_snapshots : held_in

    users ||--o{ financial_goals : sets
    financial_goals ||--o{ goal_contributions : funds
```

---

## 2. Chi tiết các bảng theo nhóm

### 2.1 Auth, User & Audit (Chặng 1)

| Bảng | Cột chính & Ràng buộc | Ghi chú |
| :--- | :--- | :--- |
| `users` | `id UUID PK`, `email TEXT UNIQUE NOT NULL`, `password_hash TEXT NOT NULL`, `full_name TEXT`, `role TEXT DEFAULT 'USER'`, `created_at`, `updated_at` | `role`: `USER` / `ADMIN` (sẵn sàng SaaS) |
| `user_settings` | `user_id UUID PK FK(users)`, `reporting_currency CHAR(3) DEFAULT 'VND'`, `timezone TEXT DEFAULT 'Asia/Ho_Chi_Minh'`, `locale TEXT DEFAULT 'vi-VN'`, `theme TEXT DEFAULT 'dark'`, `updated_at` | 1-1 với `users` |
| `refresh_tokens` | `id UUID PK`, `user_id UUID FK`, `token_hash TEXT UNIQUE NOT NULL`, `expires_at TIMESTAMPTZ`, `revoked_at TIMESTAMPTZ NULL`, `created_at` | Lưu SHA-256 hash, xoay vòng token |
| `audit_logs` | `id UUID PK`, `user_id UUID FK`, `entity_type TEXT`, `entity_id UUID`, `action TEXT`, `before_state JSONB NULL`, `after_state JSONB NULL`, `ip_address TEXT NULL`, `created_at` | **Immutable** (chỉ INSERT), index `(user_id, entity_type, entity_id)` |

---

### 2.2 Personal Finance (Chặng 1)

| Bảng | Cột chính & Ràng buộc | Ghi chú |
| :--- | :--- | :--- |
| `financial_accounts` | `id UUID PK`, `user_id UUID FK`, `name TEXT`, `account_type TEXT` (`CASH`, `BANK`, `E_WALLET`, `BROKER_CASH`), `capital_bucket TEXT NOT NULL` (`EMERGENCY_SPENDING`, `LONG_TERM_INVESTMENT`, `TRADING`), `currency_code CHAR(3)`, `opening_balance NUMERIC(24,8)`, `opening_balance_date DATE`, `institution_name TEXT NULL`, `is_active BOOLEAN DEFAULT true`, `deleted_at TIMESTAMPTZ NULL`, `created_at`, `updated_at` | **SSOT cho tiền mặt & 3 vùng vốn.** Index `(user_id, capital_bucket)` |
| `transaction_categories` | `id UUID PK`, `user_id UUID FK`, `parent_id UUID NULL FK(self)`, `name TEXT`, `kind TEXT` (`INCOME`, `EXPENSE`), `icon TEXT NULL`, `color TEXT NULL`, `is_system BOOLEAN DEFAULT false`, `created_at` | Hỗ trợ danh mục cha-con |
| `finance_transactions` | `id UUID PK`, `user_id UUID FK`, `account_id UUID FK(financial_accounts)`, `category_id UUID NULL FK(transaction_categories)`, `type TEXT` (`INCOME`, `EXPENSE`, `TRANSFER_IN`, `TRANSFER_OUT`, `ADJUSTMENT`), `amount NUMERIC(24,8) NOT NULL CHECK (amount >= 0)` (hoặc có dấu cho `ADJUSTMENT`), `fee_amount NUMERIC(24,8) DEFAULT 0`, `currency_code CHAR(3)`, `fx_rate_snapshot NUMERIC(24,8) NULL`, `fx_rate_date DATE NULL`, `transaction_date DATE NOT NULL`, `note TEXT NULL`, `transfer_group_id UUID NULL`, `import_batch_id UUID NULL FK`, `source TEXT DEFAULT 'MANUAL'` (`MANUAL`, `CSV_IMPORT`, `RECURRING`), `fingerprint TEXT NULL`, `deleted_at TIMESTAMPTZ NULL`, `created_at`, `updated_at` | Index `(user_id, transaction_date DESC)`, `(user_id, account_id)`, `(transfer_group_id)`, UNIQUE partial `(user_id, fingerprint) WHERE fingerprint IS NOT NULL AND deleted_at IS NULL` |
| `budgets` | `id UUID PK`, `user_id UUID FK`, `category_id UUID FK`, `period_month DATE NOT NULL` (ngày đầu tháng), `limit_amount NUMERIC(24,8)`, `currency_code CHAR(3)`, `created_at`, `updated_at` | UNIQUE `(user_id, category_id, period_month)` |
| `recurring_transactions` | `id UUID PK`, `user_id UUID FK`, `account_id UUID FK`, `category_id UUID FK`, `type TEXT`, `amount NUMERIC(24,8)`, `currency_code CHAR(3)`, `cadence TEXT` (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`), `next_run_date DATE`, `is_active BOOLEAN DEFAULT true`, `note TEXT NULL` | Tạo giao dịch định kỳ có kiểm soát |
| `import_batches` | `id UUID PK`, `user_id UUID FK`, `module TEXT` (`FINANCE`, `INVESTMENT`, `TRADING`), `filename TEXT`, `file_fingerprint TEXT`, `total_rows INT`, `imported_rows INT`, `skipped_rows INT`, `status TEXT` (`PREVIEW`, `COMMITTED`, `ROLLED_BACK`), `created_at` | Chống import trùng & hỗ trợ rollback |

*Lưu ý `ADJUSTMENT`:* Để đảm bảo nhất quán kiểu số, cột `amount` cho `INCOME`/`EXPENSE`/`TRANSFER_IN`/`TRANSFER_OUT` luôn **>= 0** (dấu xác định theo `type`), riêng `ADJUSTMENT` cho phép âm hoặc dương (bỏ check >= 0 hoặc dùng cột `direction` `IN`/`OUT`). **Khuyến nghị schema:** dùng cột `direction` (`IN` | `OUT`) cho `ADJUSTMENT` và giữ `amount > 0` cho mọi dòng để tránh nhầm dấu!

---

### 2.3 Manual Assets, Liabilities, FX & Net Worth (Chặng 1)

| Bảng | Cột chính & Ràng buộc | Ghi chú |
| :--- | :--- | :--- |
| `assets` | `id UUID PK`, `user_id UUID FK`, `name TEXT`, `asset_type TEXT` (`GOLD_COMMODITY`, `REAL_ESTATE`, `VEHICLE`, `OTHER`), `currency_code CHAR(3)`, `acquisition_cost NUMERIC(24,8) NULL`, `acquired_date DATE NULL`, `liquidity_note TEXT NULL`, `deleted_at TIMESTAMPTZ NULL`, `created_at`, `updated_at` | **Cấm lưu `CASH`/`BANK` tại đây** để tránh đếm trùng với `financial_accounts` |
| `asset_valuations` | `id UUID PK`, `user_id UUID FK`, `asset_id UUID FK(assets)`, `valuation_date DATE NOT NULL`, `value NUMERIC(24,8) NOT NULL`, `currency_code CHAR(3)`, `source TEXT DEFAULT 'MANUAL'`, `note TEXT NULL`, `created_at` | Index `(asset_id, valuation_date DESC)` |
| `liabilities` | `id UUID PK`, `user_id UUID FK`, `name TEXT`, `liability_type TEXT` (`CREDIT_CARD`, `PERSONAL_LOAN`, `MORTGAGE`, `OTHER`), `currency_code CHAR(3)`, `current_balance NUMERIC(24,8) NOT NULL`, `interest_rate_pct NUMERIC(10,4) NULL`, `due_date DATE NULL`, `as_of_date DATE NOT NULL`, `deleted_at TIMESTAMPTZ NULL`, `created_at`, `updated_at` | Dư nợ gốc tính vào `Total Liabilities` |
| `fx_rates` | `id UUID PK`, `user_id UUID NULL FK` (NULL = rate hệ thống dùng chung), `base_currency CHAR(3)`, `quote_currency CHAR(3)`, `rate NUMERIC(24,8) NOT NULL`, `effective_date DATE NOT NULL`, `source TEXT DEFAULT 'MANUAL'`, `created_at` | Index `(base_currency, quote_currency, effective_date DESC)` |
| `net_worth_snapshots` | `id UUID PK`, `user_id UUID FK`, `snapshot_date DATE NOT NULL`, `reporting_currency CHAR(3)`, `cash_total NUMERIC(24,8)`, `manual_assets_total NUMERIC(24,8)`, `portfolio_total NUMERIC(24,8) DEFAULT 0`, `liabilities_total NUMERIC(24,8)`, `net_worth NUMERIC(24,8)`, `bucket_breakdown JSONB`, `created_at` | UNIQUE `(user_id, snapshot_date, reporting_currency)` |

---

### 2.4 Trading Workflow, Risk Center & Playbook (Chặng 2)

| Bảng | Cột chính & Ràng buộc | Ghi chú |
| :--- | :--- | :--- |
| `trading_strategies` | `id UUID PK`, `user_id UUID FK`, `name TEXT`, `description TEXT NULL`, `market_focus TEXT NULL`, `checklist_template JSONB`, `is_active BOOLEAN DEFAULT true`, `created_at`, `updated_at` | `checklist_template`: danh sách tiêu chí Pre-Trade mặc định |
| `trades` | `id UUID PK`, `user_id UUID FK`, `account_id UUID NULL FK(financial_accounts)`, `strategy_id UUID NULL FK(trading_strategies)`, `mode TEXT NOT NULL` (`PAPER`, `REAL`), `status TEXT NOT NULL` (`OPEN`, `CLOSED`, `CANCELLED`), `symbol TEXT NOT NULL`, `market TEXT` (`VN_STOCK`, `CRYPTO`, `FOREX`, `COMMODITY`, `OTHER`), `direction TEXT` (`LONG`, `SHORT`), `currency_code CHAR(3)`, `quantity NUMERIC(24,8) NOT NULL`, `entry_price NUMERIC(24,8) NOT NULL`, `exit_price NUMERIC(24,8) NULL`, `stop_loss NUMERIC(24,8) NULL`, `take_profit NUMERIC(24,8) NULL`, `fees NUMERIC(24,8) DEFAULT 0`, `planned_risk_amount NUMERIC(24,8) NULL`, `net_pnl NUMERIC(24,8) NULL`, `r_multiple NUMERIC(12,4) NULL`, `opened_at TIMESTAMPTZ NOT NULL`, `closed_at TIMESTAMPTZ NULL`, `entry_reason TEXT NULL`, `exit_reason TEXT NULL`, `deleted_at TIMESTAMPTZ NULL`, `created_at`, `updated_at` | Index `(user_id, mode, status, closed_at DESC)`. `mode = PAPER` **không** được gắn trừ tiền `financial_accounts` |
| `trade_reviews` | `id UUID PK`, `user_id UUID FK`, `trade_id UUID UNIQUE FK(trades)`, `pre_trade_checklist JSONB`, `emotion_before TEXT NULL`, `emotion_after TEXT NULL`, `followed_plan BOOLEAN NULL`, `discipline_score INT NULL CHECK (1..5)`, `lesson_learned TEXT NULL`, `reviewed_at TIMESTAMPTZ NULL`, `updated_at` | 1-1 với `trades` |
| `mistake_tags` | `id UUID PK`, `user_id UUID FK`, `name TEXT NOT NULL`, `category TEXT` (`PSYCHOLOGY`, `EXECUTION`, `RISK`, `SETUP`), `description TEXT NULL`, `is_system BOOLEAN DEFAULT false`, `created_at` | UNIQUE `(user_id, name)`. Seed sẵn: *FOMO, Vào sớm, Dời Stop Loss, Chốt non, Overtrading, Sai setup* |
| `trade_mistake_tags` | `trade_id UUID FK(trades)`, `mistake_tag_id UUID FK(mistake_tags)`, PK `(trade_id, mistake_tag_id)` | Bảng nối N-N |
| `playbook_notes` | `id UUID PK`, `user_id UUID FK`, `strategy_id UUID NULL FK(trading_strategies)`, `title TEXT NOT NULL`, `note_type TEXT` (`SETUP`, `RISK_CONCEPT`, `MARKET_OBSERVATION`, `REVIEW_SUMMARY`), `content_md TEXT NOT NULL`, `tags TEXT[]`, `is_pinned BOOLEAN DEFAULT false`, `created_at`, `updated_at` | Sổ tay kiến thức & Playbook cá nhân bằng Markdown |
| `playbook_trade_links` | `playbook_note_id UUID FK`, `trade_id UUID FK`, PK `(playbook_note_id, trade_id)` | Liên kết bài học/setup trực tiếp với lệnh giao dịch |
| `risk_profiles` | `user_id UUID PK FK(users)`, `max_trading_allocation_pct NUMERIC(8,4) DEFAULT 10`, `max_risk_per_trade_pct NUMERIC(8,4) DEFAULT 0.5`, `max_portfolio_drawdown_pct NUMERIC(8,4) DEFAULT 10`, `max_daily_loss_pct NUMERIC(8,4) DEFAULT 2`, `max_consecutive_losses INT DEFAULT 3`, `default_paper_capital NUMERIC(24,8) DEFAULT 100000000`, `updated_at` | Giá trị mặc định chỉ là **ví dụ học tập**, UI ghi nhãn rõ |
| `risk_rules` | `id UUID PK`, `user_id UUID FK`, `rule_type TEXT`, `threshold_value NUMERIC(24,8)`, `scope TEXT` (`REAL`, `PAPER`, `ALL`), `is_enabled BOOLEAN DEFAULT true`, `description TEXT NULL`, `updated_at` | Mở rộng quy tắc tùy chỉnh linh hoạt |
| `risk_alerts` | `id UUID PK`, `user_id UUID FK`, `risk_rule_id UUID NULL FK`, `trade_id UUID NULL FK`, `severity TEXT` (`INFO`, `WARNING`, `CRITICAL`), `alert_type TEXT`, `message TEXT`, `context_json JSONB`, `acknowledged_at TIMESTAMPTZ NULL`, `created_at` | Lịch sử cảnh báo & xác nhận của người dùng |

---

### 2.5 Long-Term Investments & Goals (Chặng 3)

| Bảng | Cột chính & Ràng buộc | Ghi chú |
| :--- | :--- | :--- |
| `portfolios` | `id UUID PK`, `user_id UUID FK`, `name TEXT`, `base_currency CHAR(3)`, `cost_basis_method TEXT DEFAULT 'WAC'`, `description TEXT NULL`, `created_at`, `updated_at` | Chốt `WAC` cho MVP |
| `instruments` | `id UUID PK`, `user_id UUID NULL FK`, `symbol TEXT NOT NULL`, `name TEXT`, `asset_class TEXT` (`STOCK`, `ETF`, `MUTUAL_FUND`, `BOND`, `CRYPTO`, `COMMODITY`), `exchange TEXT NULL`, `currency_code CHAR(3)`, `quantity_precision INT DEFAULT 0` | Index `(symbol, exchange)` |
| `instrument_prices` | `id UUID PK`, `instrument_id UUID FK(instruments)`, `price_date DATE NOT NULL`, `price NUMERIC(24,8) NOT NULL`, `currency_code CHAR(3)`, `source TEXT DEFAULT 'MANUAL'`, `created_at` | Phục vụ **Batch Price Update** & lịch sử giá |
| `investment_transactions` | `id UUID PK`, `user_id UUID FK`, `portfolio_id UUID FK`, `instrument_id UUID NULL FK`, `txn_type TEXT` (`BUY`, `SELL`, `DEPOSIT`, `WITHDRAWAL`, `FEE`, `DIVIDEND`), `quantity NUMERIC(24,8) DEFAULT 0`, `unit_price NUMERIC(24,8) DEFAULT 0`, `fee_amount NUMERIC(24,8) DEFAULT 0`, `total_amount NUMERIC(24,8)`, `currency_code CHAR(3)`, `txn_date DATE NOT NULL`, `source TEXT DEFAULT 'MANUAL'`, `import_batch_id UUID NULL FK`, `note TEXT NULL`, `deleted_at TIMESTAMPTZ NULL`, `created_at` | Nguồn tính toán `holdings_snapshots` |
| `holdings_snapshots` | `id UUID PK`, `user_id UUID FK`, `portfolio_id UUID FK`, `instrument_id UUID FK`, `as_of_date DATE NOT NULL`, `quantity NUMERIC(24,8)`, `avg_cost NUMERIC(24,8)`, `total_cost NUMERIC(24,8)`, `latest_price NUMERIC(24,8)`, `market_value NUMERIC(24,8)`, `unrealized_pnl NUMERIC(24,8)`, `realized_pnl_cum NUMERIC(24,8)`, `dividends_cum NUMERIC(24,8)`, `price_source TEXT`, `price_as_of DATE` | Snapshot giúp Dashboard đọc nhanh, tính lại khi có giao dịch quá khứ |
| `financial_goals` | `id UUID PK`, `user_id UUID FK`, `name TEXT`, `goal_type TEXT` (`EMERGENCY_FUND`, `HOME`, `EDUCATION`, `RETIREMENT`, `OTHER`), `target_amount NUMERIC(24,8)`, `current_amount NUMERIC(24,8) DEFAULT 0`, `currency_code CHAR(3)`, `target_date DATE`, `inflation_assumption_pct NUMERIC(8,4) NULL`, `created_at`, `updated_at` | Mọi dự phóng đều gắn nhãn `hypothetical` |
| `goal_contributions` | `id UUID PK`, `user_id UUID FK`, `goal_id UUID FK(financial_goals)`, `amount NUMERIC(24,8)`, `contribution_date DATE`, `note TEXT NULL`, `created_at` | Theo dõi tiến độ đóng góp |
