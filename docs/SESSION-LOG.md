# SESSION-LOG.md — Nhật ký tiến độ dự án MyWealth

File này là **điểm bàn giao chính thức** giữa các session làm việc với AI Coding Agent. Luôn cập nhật trước khi kết thúc session (xem `.agents/skills/session-handoff/SKILL.md`).

---

## Trạng thái hiện tại

- **Chặng hiện tại:** **Personal-First (Single-User Mode)** — giữ Tài chính cá nhân, Đầu tư WAC, Trading/Risk/Playbook, Thị trường & Trợ lý AI; khóa `/saas`, `/backtesting` và đăng ký mới bằng Feature Flag (giữ nguyên code & DB)
- **Vertical Slice vừa hoàn thành:** **Chuyển sang chế độ Personal-First** (`FeatureFlagGuard` trả `404 FEATURE_DISABLED`, ẩn menu/route UI, `APP_REGISTRATION_ENABLED=false`, dừng & gỡ `mywealth-backtesting`, thêm `min-w-0` cho `<main>`)
- **Vertical Slice tiếp theo:** Sử dụng cá nhân hàng ngày; khi cần bật lại tính năng phụ chỉ cần đổi cờ env sang `true` và/hoặc `--profile backtesting`
- **Lưu ý môi trường:** `node v23.11.0`, `pnpm 10.34.10`, **Docker Desktop v4.103.0 (Docker 29.10.2) + WSL 3.0.5** đã sẵn sàng và đang chạy. Máy có sẵn một tiến trình PostgreSQL Windows trên cổng `5432`, nên Docker `mywealth-postgres` được ánh xạ ra cổng host **`5433`** (nội bộ Docker vẫn là `5432`).

---

## Lộ trình theo dõi tiến độ

### Phase 0 — Khám phá, Đặc tả & Governance
- [x] `README.md` & `AGENTS.md`
- [x] `.agents/rules/01..04`
- [x] `.agents/skills/vertical-slice/SKILL.md` & `session-handoff/SKILL.md`
- [x] `.agents/prompts/01..03`
- [x] `docs/00-PRODUCT-PLAN-v1.1.md`
- [x] `docs/01-CALCULATION-SPEC.md` (kèm Golden Fixtures GF-01 → GF-05)
- [x] `docs/02-DATABASE-ERD.md`
- [x] `docs/03-API-SPEC.md`
- [x] `docs/decisions/ADR-001` → `ADR-004`

### Chặng 1 — Core Wealth & Cash Flow
- [x] Slice 1.1: Monorepo scaffolding + Docker Compose + Prisma + script `pg_dump` backup/restore
- [x] Slice 1.2: Auth & User Settings (`HttpOnly` cookie, refresh token rotation, `APP_REGISTRATION_ENABLED`)
- [x] Slice 1.3: Financial Accounts (3 `capital_bucket`, `opening_balance`, reconcile) & Categories
- [x] Slice 1.4: Transactions (`INCOME`/`EXPENSE`), Two-leg Transfers (`transfer_group_id`), Quick-Add, Monthly Budgets
- [x] Slice 1.4.5 (Sub-phase): Biểu đồ báo cáo tài chính (`Recharts` + Table toggle, Thu vs Chi, Cơ cấu chi tiêu, 3 vùng vốn thực tế)
- [x] Slice 1.5: Manual Assets, Liabilities, Valuations, `fx_rates`, `audit_logs`
- [x] Slice 1.6: Dashboard v1 (`Net Worth SSOT`, `3-Bucket Allocation`, Cash Flow, Emergency Fund Months, CSV export)

### Chặng 2 — Trading Workflow & Risk Guardrails
- [x] Slice 2.1: Risk Profile & Risk Rules
- [x] Slice 2.2: Trading Strategies & `Position Size Calculator`
- [x] Slice 2.3: Trading Journal (`PAPER` & `REAL`) + Pre-Trade Checklist
- [x] Slice 2.4: Post-Trade Review, `mistake_tags`, & Trading Analytics
- [x] Slice 2.5: Risk Center (Alerts & Acknowledge) + Trading Playbook (Markdown liên kết lệnh)

### Chặng 3 — Long-Term Investing, Goals & Reporting
- [x] Slice 3.1: Portfolios, Instruments, Batch Price Update
- [x] Slice 3.2: Investment Transactions & WAC Holdings integration into `Net Worth SSOT`
- [x] Slice 3.3: Financial Goals & Scenario Calculator
- [x] Slice 3.4: CSV Import (preview + fingerprint dedup + rollback) & Reports
- [x] Slice 3.5: Market Trends API, biểu đồ tăng/giảm & Đánh giá mỗi ngày (Read-Only, provider interface, gắn nhãn tham khảo)

### Post-MVP (Tùy chọn)
- [x] Post-MVP 1: AI Financial Assistant (`LOCAL_RULE_ENGINE` chỉ đọc, interface sẵn cho LLM ngoài, cổng Quyền riêng tư + `audit_logs`, cô lập `PAPER`/`REAL`, từ chối tư vấn mua/bán)
- [x] Post-MVP 2: Tự động đồng bộ giá thị trường & tỷ giá FX định kỳ (Cron + cảnh báo biến động)
- [x] Post-MVP 3: Service Python Backtesting định lượng (`services/backtesting/` FastAPI `decimal.Decimal` + ADR-005 + `TS_FALLBACK` + `/backtesting`)
- [x] Post-MVP 4: Nền tảng Multi-user SaaS (`SANDBOX` plans/quotas + `/saas`) & Checklist Pháp lý Việt Nam (`docs/04-VN-LEGAL-COMPLIANCE-CHECKLIST.md`)
- [x] Tối ưu hiệu năng Frontend: `React.lazy` + `<Suspense>` + `manualChunks` (entry giảm từ `1,113.31 kB` → `367.41 kB`, 0 cảnh báo >500 kB)

---

## Nhật ký các Session

### 2026-12-25 — Session 0: Chốt định hướng, Tech Stack & tạo trọn bộ Phase 0
- **Đã hoàn thành:**
  - Chốt trọng tâm dự án: Tài chính cá nhân + Quy trình theo dõi & học Trading 4 bước khép kín.
  - Chốt lộ trình 3 chặng (Tài chính cá nhân → Trading & Risk → Đầu tư dài hạn & Mục tiêu).
  - Chốt Tech Stack: `pnpm` monorepo với NestJS + React (Vite) + PostgreSQL + Prisma + `decimal.js` + Zod (`packages/shared/`).
  - Khởi tạo toàn bộ 20 file tài liệu Phase 0, ADRs, Rules, Skills và Prompt templates tại `C:\Users\Admin\.gemini\antigravity\scratch\mywealth`.
- **Chưa hoàn thành / Vấn đề mở:**
  - Chưa có mã nguồn ứng dụng (`frontend/`, `backend/`, `packages/shared/`).
- **Trạng thái kiểm thử:**
  - Phase 0 chỉ gồm tài liệu Markdown; đã kiểm tra danh sách file và dung lượng (không có file rỗng).
- **Bước tiếp theo chính xác:**
  1. Đặt `C:\Users\Admin\.gemini\antigravity\scratch\mywealth` làm active workspace.
  2. Mở session mới với prompt `.agents/prompts/01-start-session.md`.
  3. Triển khai **Slice 1.1: Monorepo Scaffolding + Docker Compose + Prisma** bằng `.agents/prompts/02-implement-slice.md`.

### 2026-12-26 — Session 1: Hoàn thành Slice 1.1 (Monorepo Scaffolding + Docker Compose + Prisma)
- **Đã hoàn thành:**
  - Cài đặt `pnpm@10.34.10` global (`npm install -g pnpm@10`).
  - Khởi tạo root monorepo: `pnpm-workspace.yaml`, `package.json`, `tsconfig.base.json`, `.gitignore`, `.env.example`, `docker-compose.yml` (`postgres:16-alpine`, `backend`, `frontend`).
  - Thêm multi-stage `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`.
  - Thêm script backup/restore DB: `scripts/db-backup.ps1`, `scripts/db-restore.ps1` (dùng `docker compose cp` để tránh PowerShell 5.1 làm hỏng file binary `.dump`), `scripts/db-backup.sh`, `scripts/db-restore.sh`.
  - Khởi tạo **`packages/shared/` (`@mywealth/shared`)**: dual ESM/CJS (`tsup`), `DecimalStringSchema`, `NonNegativeDecimalStringSchema`, `PositiveDecimalStringSchema`, `CurrencyCodeSchema`, `IsoDateSchema`, enums theo ERD (loại trừ `CASH`/`BANK` khỏi `AssetTypeSchema`), response envelopes, `formatMoney`/`formatPercent`/`formatRMultiple`/`parseShorthandAmount` (thuần `decimal.js`, xử lý string trực tiếp), kèm unit tests.
  - Khởi tạo **`backend/` (`@mywealth/backend` — NestJS + Prisma v6)**: `prisma/schema.prisma` (4 bảng nền tảng `users`, `user_settings`, `refresh_tokens`, `audit_logs` với `@db.Uuid`, `@db.Timestamptz(6)`, `@db.Char(3)`), `PrismaModule`/`PrismaService`, `ResponseEnvelopeInterceptor`, `AllExceptionsFilter`, `ZodValidationPipe`, `ThrottlerModule`, `cookie-parser`, CORS `credentials: true`, endpoint `GET /api/v1/health`, kèm unit tests.
  - Khởi tạo **`frontend/` (`@mywealth/frontend` — React 19 + Vite + Tailwind v3 + shadcn/ui foundation)**: CSS theme Light/Dark (mặc định `dark`), `apiFetch` (`credentials: 'include'`, không dùng `localStorage`), `ThemeProvider`, primitives `Button`/`Card`/`Badge`, responsive shell layout hiển thị trạng thái kết nối `/api/v1/health` (Loading / Connected / Error) và 3 vùng vốn DEMO được gắn nhãn rõ ràng.
- **Chưa hoàn thành / Vấn đề mở:**
  - `pnpm install` cảnh báo `Ignored build scripts` của pnpm v10 (`@prisma/engines`, `@prisma/client`, `prisma`, `esbuild`, `@nestjs/core`); hiện build, `prisma generate`, và Docker build đều chạy ổn, nhưng có thể cân nhắc cấu hình `pnpm.onlyBuiltDependencies` khi chạy CI.
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass:**
    - `pnpm install` → exit 0 (`+574` packages, `pnpm v10.34.10`).
    - `pnpm --filter @mywealth/shared build` → ESM `dist/index.js` + CJS `dist/index.cjs` + `.d.ts`/`.d.cts` OK.
    - `pnpm --filter @mywealth/shared test` → `1 passed (1)`, `11 passed (11)`.
    - `pnpm --filter @mywealth/shared typecheck` → exit 0.
    - `prisma validate` & `prisma generate` (v6.19.3) → schema valid, client generated.
    - `pnpm --filter @mywealth/backend typecheck` → exit 0.
    - `pnpm --filter @mywealth/backend build` → exit 0.
    - `pnpm --filter @mywealth/backend test` → `2 passed, 2 total`, `3 passed, 3 total`.
    - `pnpm --filter @mywealth/frontend typecheck` → exit 0.
    - `pnpm --filter @mywealth/frontend build` → `tsc -b && vite build` OK (`dist/assets/index-*.js` 398.03 kB).
    - Quét đệ quy `localStorage|sessionStorage|parseFloat|\bNumber\(` trong `packages/shared/src`, `backend/src`, `frontend/src` → 0 kết quả.
    - **End-to-End Docker & DB (2026-12-26):**
      - Đã cài Docker Desktop v4.103.0 + WSL 3.0.5 + tạo `.env` và `backend/.env` + thêm `.dockerignore` + cập nhật `ConfigModule` (`envFilePath: ['.env', '../.env']`) + đổi cổng host PostgreSQL sang `5433` để tránh xung đột với PostgreSQL Windows trên `5432`.
      - `docker compose up -d postgres` → `mywealth-postgres` (`healthy`, `5433->5432`).
      - `pnpm --filter @mywealth/backend exec prisma migrate dev --name init_auth_audit` → applied `20261225180949_init_auth_audit`, đủ 5 bảng (`_prisma_migrations`, `audit_logs`, `refresh_tokens`, `user_settings`, `users`).
      - `scripts/db-backup.ps1` → tạo `backups/mywealth-20261226-011014.dump` (9,199 bytes) thành công.
      - `scripts/db-restore.ps1 -BackupFile ...` → restore thành công, đủ 5 bảng nguyên vẹn.
      - `docker compose up -d --build` → cả 3 container (`mywealth-postgres`, `mywealth-backend`, `mywealth-frontend`) đều chạy ổn định.
      - Probe `http://localhost:3000/api/v1/health` và `http://localhost:5173/api/v1/health` (qua Nginx proxy) → trả về `{ data: { status: "ok", service: "mywealth-backend", version: "0.1.0" }, meta: { timestamp } }`.
      - Probe `http://localhost:5173/` → HTTP `200`.
- **Bước tiếp theo chính xác:**
  1. Mở trình duyệt tới `http://localhost:5173` để kiểm tra UI trực tiếp nếu muốn.
  2. Triển khai **Slice 1.2: Auth & User Settings** (`POST /auth/register` với `APP_REGISTRATION_ENABLED`, `POST /auth/login`, `POST /auth/refresh` xoay vòng `refresh_tokens` lưu SHA-256, `POST /auth/logout`, `GET /auth/me`, `PATCH /users/settings`, password hashing `argon2`/`bcrypt`, guards + unit/integration test).
  3. Mở session mới với prompt `.agents/prompts/01-start-session.md`.

### 2026-12-26 — Session 2: Hoàn thành Slice 1.2 (Auth & User Settings)
- **Đã hoàn thành:**
  - **Dependencies (`@mywealth/backend`):** Thêm `bcryptjs`, `jsonwebtoken`, `@types/bcryptjs`, `@types/jsonwebtoken`, `supertest`, `@types/supertest`. (Dùng `bcryptjs` cost 12 để build Alpine Docker không cần C++ toolchain.)
  - **Shared Contract (`@mywealth/shared`):** Tạo `packages/shared/src/schemas/auth.ts` (`ThemeModeSchema`, `RegisterRequestSchema`, `LoginRequestSchema`, `UpdateUserSettingsRequestSchema`, DTO types) và export từ `src/index.ts`; thêm unit test `src/__tests__/auth.spec.ts`.
  - **Backend (`@mywealth/backend`):**
    - `src/common/audit/`: `AuditModule` (`@Global()`) & `AuditService` ghi `audit_logs` bất biến (không ghi mật khẩu/token).
    - `src/modules/auth/`: `AuthModule`, `AuthController`, `AuthService`, `JwtAuthGuard`, `@CurrentUser()`. Đầy đủ `POST /auth/register` (chặn `403 REGISTRATION_DISABLED` khi `APP_REGISTRATION_ENABLED != true`), `POST /auth/login`, `POST /auth/refresh` (SHA-256 token rotation nguyên tử + reuse detection thu hồi toàn bộ token của user), `POST /auth/logout`, `GET /auth/me`. Rate limit 20 req/min trên `register`/`login`/`refresh`. Cookie flags: `HttpOnly; SameSite=Lax; Secure (prod)`. Tuyệt đối không trả token hay `passwordHash` trong JSON.
    - `src/modules/users/`: `UsersModule`, `UsersController`, `UsersService` (`PATCH /users/settings` lọc chặt theo `req.user.id`, ghi `beforeState`/`afterState` vào `audit_logs`).
    - Tests: `auth.service.spec.ts`, `users.service.spec.ts`, `auth.http.spec.ts` (Supertest kiểm tra `HttpOnly`/`SameSite=Lax`, ẩn token/`passwordHash`, `401` khi thiếu cookie, chống chèn `userId` ngoại lai).
  - **Frontend (`@mywealth/frontend`):**
    - `ThemeProvider` thêm `setTheme` để đồng bộ `user.settings.theme` từ server (không dùng `localStorage`).
    - `src/features/auth/auth-context.tsx` (bootstrap `/auth/me`, tự thử `POST /auth/refresh` 1 lần khi `401`).
    - `src/features/auth/auth-page.tsx` (tab Đăng nhập / Đăng ký, Zod validation, xử lý rõ mã `REGISTRATION_DISABLED`).
    - `src/features/settings/settings-page.tsx` (`reportingCurrency`, `timezone`, `locale`, `theme`).
    - `src/app/App.tsx`: routing `/` & `/settings`, user panel & nút Đăng xuất, đồng thời sửa 2 lỗi wrapping nhỏ của Slice 1.1 (badge sidebar & nút `Thử lại`).
- **Chưa hoàn thành / Vấn đề mở:**
  - Chưa chạy kiểm thử tương tác trực quan Auth/Settings bằng trình duyệt (mới smoke-test đầy đủ qua `curl.exe` cookie jar qua Nginx proxy).
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass:**
    - `pnpm --filter @mywealth/shared build` / `test` / `typecheck` → `2 passed (2)`, `16 passed (16)`.
    - `pnpm --filter @mywealth/backend typecheck` / `build` / `test` → `5 passed, 5 total`, `13 passed, 13 total`.
    - `pnpm --filter @mywealth/frontend typecheck` / `build` → exit 0 (`dist/assets/index-BkMG50-G.js` 416.37 kB).
    - Quét đệ quy `localStorage|sessionStorage|parseFloat|\bNumber\(` → 0 kết quả.
    - `docker compose up -d --build` → cả 3 container (`mywealth-postgres`, `mywealth-backend`, `mywealth-frontend`) đều build & chạy thành công.
    - Live HTTP cookie smoke test qua `http://localhost:5173/api/v1`:
      - `POST /auth/register` → `201 Created`, `Set-Cookie: mw_access_token` (`Path=/; HttpOnly; Secure; SameSite=Lax`) & `mw_refresh_token` (`Path=/api/v1/auth; HttpOnly; Secure; SameSite=Lax`), `X-RateLimit-Limit: 20`.
      - `GET /auth/me` → `200 OK`.
      - `PATCH /users/settings` (`USD`, `light`) → `200 OK`.
      - `POST /auth/refresh` → `200 OK` (rotation OK).
      - `POST /auth/logout` → `200 OK` (`{ loggedOut: true }`).
      - `GET /auth/me` sau logout → `401 UNAUTHORIZED`.
      - Dọn dẹp smoke-test user: `DELETE 1` (DB sạch).
- **Bước tiếp theo chính xác:**
  1. Người dùng có thể mở `http://localhost:5173` để tạo tài khoản cá nhân đầu tiên (sau khi tạo xong có thể đặt `APP_REGISTRATION_ENABLED=false` trong `.env`).
  2. Triển khai **Slice 1.3: Financial Accounts (3 `capital_bucket`, `opening_balance`, reconcile) & Categories**.
  3. Mở session mới với prompt `.agents/prompts/01-start-session.md`.

### 2026-12-26 — Session 3: Hoàn thành Slice 1.3 (Financial Accounts & Categories)
- **Đã hoàn thành:**
  - **Database (`backend/prisma/schema.prisma`):** Thêm 3 model `FinancialAccount` (`financial_accounts`), `TransactionCategory` (`transaction_categories`), `FinanceTransaction` (`finance_transactions` kèm `direction` `IN`/`OUT` cho `ADJUSTMENT`). Tất cả cột tiền tệ dùng `Decimal @db.Decimal(24, 8)`, thời điểm `@db.Timestamptz(6)`, ngày kế toán `@db.Date`, tiền tệ `@db.Char(3)` và đầy đủ index. Đã tạo và áp dụng migration `20261225183232_add_financial_accounts_categories_transactions` (8 bảng trong PostgreSQL).
  - **Shared Contract (`@mywealth/shared`):** Tạo `packages/shared/src/schemas/finance.ts` (`CreateFinancialAccountRequestSchema`, `UpdateFinancialAccountRequestSchema` — cố tình loại bỏ `openingBalance`/`currencyCode`, `ReconcileFinancialAccountRequestSchema`, `CreateCategoryRequestSchema`, DTO types) và `src/__tests__/finance.spec.ts`.
  - **Backend (`@mywealth/backend` — `src/modules/finance/`):**
    - `account-balance.calculator.ts`: hàm thuần `decimal.js` (`calculateAccountBalance`, `calculateMonthlyCashFlow`, `calculateReconcileDifference`, `decimalToApiString`).
    - `financial-accounts.service.ts` & `financial-accounts.controller.ts`: `GET /api/v1/financial-accounts`, `POST /api/v1/financial-accounts`, `PATCH /api/v1/financial-accounts/:id`, `POST /api/v1/financial-accounts/:id/reconcile` (sinh giao dịch `ADJUSTMENT` + ghi `audit_logs` nguyên tử trong `$transaction`).
    - `categories.service.ts` & `categories.controller.ts`: `GET /api/v1/categories` (tự seed 10 danh mục mặc định tiếng Việt nếu user chưa có, trả cây cha-con), `POST /api/v1/categories` (kiểm tra ownership `parentId` & cùng `kind`).
    - Tests: `account-balance.calculator.spec.ts` (**pass 100% Golden Fixture GF-01**) & `finance.http.spec.ts` (Supertest kiểm tra `401`, ownership User A vs User B, reconcile `ADJUSTMENT` + `audit_logs`, cross-user `parentId` & `CATEGORY_KIND_MISMATCH`).
  - **Frontend (`@mywealth/frontend`):**
    - `src/features/finance/accounts-page.tsx`: 3 thẻ tổng hợp vùng vốn **tách riêng theo từng tiền tệ** bằng `decimal.js`, form tạo tài khoản hỗ trợ nhập tắt VN (`parseShorthandAmount`), sửa thông tin hiển thị, và panel đối soát số dư (tính chênh lệch live bằng `decimal.js`).
    - `src/features/finance/categories-page.tsx`: cây danh mục `INCOME`/`EXPENSE` và form tạo danh mục cha/con.
    - `src/app/App.tsx`: thêm điều hướng & route `/accounts`, `/categories`.
- **Chưa hoàn thành / Vấn đề mở:**
  - `prisma generate` bên trong `migrate dev` báo `EPERM` khi rename `query_engine-windows.dll.node` do tiến trình `pnpm dev:backend` đang chạy (khóa file DLL); **khuyến nghị người dùng dừng và chạy lại `pnpm dev:backend` + `pnpm prisma:generate`** để nhận runtime client mới nhất. TypeScript types và toàn bộ tests đều đã pass.
  - Docker `backend` (3000) và `frontend` (5173) đang **giữ dừng** theo yêu cầu manual test trước đó của người dùng; `mywealth-postgres` (5433) vẫn đang chạy.
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass:**
    - `prisma migrate dev --name add_financial_accounts_categories_transactions` → applied `20261225183232_add_financial_accounts_categories_transactions`, `\dt` xác nhận đủ 8 bảng.
    - `pnpm --filter @mywealth/shared build` / `test` / `typecheck` → `3 passed (3)`, `20 passed (20)`.
    - `pnpm --filter @mywealth/backend typecheck` / `build` / `test` → `7 passed, 7 total`, `20 passed, 20 total` (bao gồm **Golden Fixture GF-01**).
    - `pnpm --filter @mywealth/frontend typecheck` / `build` → exit 0 (`dist/assets/index-7gjRpEHS.js` 443.11 kB).
    - Quét đệ quy `localStorage|sessionStorage|parseFloat|\bNumber\(` → 0 kết quả.
  - **Chưa chạy:**
    - Kiểm thử tương tác UI `/accounts` và `/categories` bằng trình duyệt (đang để người dùng manual test local).
- **Bước tiếp theo chính xác:**
  1. Dừng & khởi động lại `pnpm dev:backend` (chạy thêm `pnpm prisma:generate` nếu cần) và `pnpm dev:frontend`, sau đó mở `http://localhost:5173/accounts` và `/categories` để test manual.
  2. Triển khai **Slice 1.4: Transactions (`INCOME`/`EXPENSE`), Two-leg Transfers (`transfer_group_id`), Quick-Add & Monthly Budgets**.
  3. Mở session mới với prompt `.agents/prompts/01-start-session.md`.

### 2026-12-26 — Session 4: Hoàn thành Slice 1.4 (Transactions, Two-leg Transfers, Quick-Add & Monthly Budgets)
- **Đã hoàn thành:**
  - **Database (`backend/prisma/schema.prisma`):** Thêm model `Budget` (`budgets` với `UNIQUE (user_id, category_id, period_month)`, `limit_amount Decimal @db.Decimal(24, 8)`, `period_month DateTime @db.Date`, `currency_code @db.Char(3)`). Đã tạo và áp dụng migration `20261225184111_add_budgets` (tổng 9 bảng trong PostgreSQL).
  - **Shared Contract (`@mywealth/shared`):** Tạo `packages/shared/src/schemas/transactions.ts` (`PeriodMonthSchema`, `CreateTransactionRequestSchema`, `UpdateTransactionRequestSchema`, `ListTransactionsQuerySchema`, `CreateTransferRequestSchema`, `GetBudgetsQuerySchema`, `UpsertBudgetRequestSchema`, DTO types) và `src/__tests__/transactions.spec.ts`.
  - **Backend (`@mywealth/backend` — `src/modules/finance/`):**
    - `budget.calculator.ts`: hàm thuần `decimal.js` (`calculateBudgetProgress`, `getMonthDateBounds`).
    - `transactions.service.ts`, `transactions.controller.ts`, `transfers.controller.ts`: `GET /api/v1/transactions` (lọc `accountId`, `categoryId`, `type`, `from`, `to`, phân trang, kèm summary thu/chi tách theo tiền tệ loại trừ gốc chuyển khoản & tính phí `TRANSFER_OUT`), `POST /api/v1/transactions`, `PATCH /api/v1/transactions/:id` (chặn sửa trực tiếp transfer/adjustment), `DELETE /api/v1/transactions/:id` (soft delete; tự động xóa mềm **cả 2 bút toán** nếu thuộc cặp chuyển khoản), `POST /api/v1/transfers` (2 bút toán `TRANSFER_OUT` + `TRANSFER_IN` chung `transfer_group_id`, hỗ trợ khác tiền tệ kèm `receivedAmount`/`fxRateSnapshot`). Tất cả đều kiểm tra ownership và ghi `audit_logs` nguyên tử trong `$transaction`.
    - `budgets.service.ts` & `budgets.controller.ts`: `GET /api/v1/budgets?month=YYYY-MM` (cộng gộp cả chi tiêu danh mục con và phí vào ngân sách cha theo đúng tiền tệ), `PUT /api/v1/budgets` (chỉ chấp nhận danh mục `EXPENSE`, ghi `audit_logs`).
    - Mở rộng `ZodValidationPipe` sang `ZodType<T, ZodTypeDef, unknown>` để hỗ trợ Zod schema có `.transform(...)`.
    - Tests: `budget.calculator.spec.ts` & `transactions-budgets.http.spec.ts` (Supertest kiểm tra full **GF-01**, cascade soft-delete 2 bút toán, roll-up ngân sách danh mục con, ownership User A vs User B).
  - **Frontend (`@mywealth/frontend`):**
    - `src/features/finance/transactions-page.tsx`: Quick-Add 3 tab (`Chi tiêu`, `Thu nhập`, `Chuyển khoản`) hỗ trợ nhập tắt VN (`50k`, `2.5tr`, `1ty`), bộ lọc, tóm tắt dòng tiền theo tiền tệ, sửa giao dịch, và xác nhận trước khi xóa mềm (cảnh báo rõ khi xóa cặp chuyển khoản).
    - `src/features/finance/budgets-page.tsx`: chọn tháng (`YYYY-MM`), đặt hạn mức (nhập tắt VN), thanh tiến độ + badge trạng thái kèm icon (`Trong hạn mức` / `Sắp đạt hạn mức` / `Vượt ngân sách`).
    - Cập nhật điều hướng `/transactions` và `/budgets` trong `src/app/App.tsx`.
- **Chưa hoàn thành / Vấn đề mở:**
  - `prisma generate` trong `migrate dev` vẫn báo `EPERM` rename `query_engine-windows.dll.node` do `pnpm dev:backend` của người dùng đang giữ file DLL; cần **dừng `pnpm dev:backend`, chạy `pnpm prisma:generate`, rồi chạy lại** để nạp client & routes mới.
  - Docker `backend` (3000) và `frontend` (5173) đang **giữ dừng** theo yêu cầu manual test của người dùng; `mywealth-postgres` (5433) vẫn đang chạy.
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass:**
    - `prisma migrate dev --name add_budgets` → applied `20261225184111_add_budgets`, `\dt` xác nhận đủ 9 bảng.
    - `pnpm --filter @mywealth/shared build` / `test` / `typecheck` → `4 passed (4)`, `25 passed (25)`.
    - `pnpm --filter @mywealth/backend typecheck` / `build` / `test` → `9 passed, 9 total`, `25 passed, 25 total` (bao gồm **GF-01 HTTP flow**).
    - `pnpm --filter @mywealth/frontend typecheck` / `build` → exit 0 (`dist/assets/index-CbZtN_81.js` 471.25 kB).
    - Quét đệ quy `localStorage|sessionStorage|parseFloat|\bNumber\(` → 0 kết quả.
  - **Chưa chạy:**
    - Kiểm thử tương tác UI `/transactions` và `/budgets` bằng trình duyệt (đang để người dùng manual test local).
- **Bước tiếp theo chính xác:**
  1. Dừng `pnpm dev:backend`, chạy `pnpm prisma:generate`, rồi khởi động lại `pnpm dev:backend` và `pnpm dev:frontend` để test manual `/transactions` và `/budgets`.
  2. Triển khai **Slice 1.5: Manual Assets, Liabilities, Valuations, `fx_rates`, `audit_logs`**.

### 2026-12-26 — Session 4.5: Hoàn thành Slice 1.4.5 (Biểu đồ Báo cáo tài chính — Recharts)
- **Đã hoàn thành:**
  - Cài đặt `recharts` cho `@mywealth/frontend`.
  - Tạo **`frontend/src/features/finance/report-aggregations.ts`**: hàm thuần `decimal.js` (`buildMonthlyCashFlowSeries` chuẩn GF-01, `buildCategoryExpenseBreakdown`, `buildBucketAllocationSeries` tách riêng theo từng tiền tệ; chỉ gọi `.toNumber()` ở prop cuối cùng cho Recharts, tooltip luôn đọc decimal string gốc).
  - Tạo unit test **`frontend/src/features/finance/report-aggregations.spec.ts`** (Vitest).
  - Tạo **`frontend/src/features/finance/reports-page.tsx`** (`/reports`):
    - Bộ lọc **Tiền tệ** & **Tháng**, dải KPI tổng hợp (`Tổng tiền mặt`, `Thu nhập (+)`, `Chi tiêu gồm phí (-)`, `Dòng tiền ròng`).
    - 3 biểu đồ tương tác đều có nút chuyển đổi **Biểu đồ / Bảng số liệu**, `Nguồn: CALCULATED`, và nhãn không phụ thuộc duy nhất vào màu sắc:
      1. **Dòng tiền Thu vs Chi theo tháng** (`BarChart` + bảng kèm Tỷ lệ tiết kiệm %).
      2. **Cơ cấu Chi tiêu theo Danh mục** (`PieChart` donut + bảng tỷ trọng %).
      3. **Phân bổ 3 Vùng vốn thực tế** (`BarChart` + bảng kèm quy tắc bảo vệ từng vùng vốn).
  - Gắn route `/reports`, mục **Báo cáo** trên sidebar, và nút nhanh **Xem báo cáo thực tế** ở Overview trong `src/app/App.tsx`.
  - (Trước đó trong cùng phiên: đã tạo tài khoản demo `demo@mywealth.local` / `DemoPass123!` và dữ liệu mẫu đầy đủ chuẩn **GF-01** trực tiếp qua UI.)
- **Chưa hoàn thành / Vấn đề mở:**
  - Bundle frontend lớn hơn 500 kB (`967.93 kB`) do `recharts` — có thể tối ưu code-splitting ở Chặng 3 nếu cần.
  - Chưa mở kiểm tra trực quan `/reports` trên trình duyệt (đã sẵn sàng cho người dùng xem trực tiếp).
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass:**
    - `pnpm --filter @mywealth/frontend test` → `1 passed (1)`, `3 passed (3)` (`report-aggregations.spec.ts`).
    - `pnpm --filter @mywealth/frontend typecheck` → exit 0.
    - `pnpm --filter @mywealth/frontend build` → `tsc -b && vite build` OK (`dist/assets/index-Cz-aZUss.js` 967.93 kB).
    - Quét đệ quy `localStorage|sessionStorage|parseFloat|\bNumber\(` → 0 kết quả.
- **Bước tiếp theo chính xác:**
  1. Mở `http://localhost:5173/reports` để xem 3 biểu đồ với dữ liệu mẫu GF-01 đã tạo (và thử nút chuyển đổi **Biểu đồ / Bảng**).
  2. Triển khai **Slice 1.5: Manual Assets, Liabilities, Valuations, `fx_rates`, `audit_logs`**.

### 2026-12-26 — Session 5: Hoàn thành Slice 1.5 (Manual Assets, Liabilities, Valuations, `fx_rates`, `audit_logs`)
- **Đã hoàn thành:**
  - **Database (`backend/prisma/schema.prisma`):** Thêm 4 model `Asset` (`assets`), `AssetValuation` (`asset_valuations`), `Liability` (`liabilities`), `FxRate` (`fx_rates`). Đã tạo và áp dụng migration `20261226111251_add_assets_liabilities_fx_rates` (tổng 13 bảng trong PostgreSQL).
  - **Shared Contract (`@mywealth/shared`):** Tạo `packages/shared/src/schemas/assets.ts` (`CreateAssetRequestSchema` — cấm tuyệt đối `CASH`/`BANK`, `CreateAssetValuationRequestSchema`, `CreateLiabilityRequestSchema`, `UpdateLiabilityRequestSchema`, `CreateFxRateRequestSchema`, DTO types) và `src/__tests__/assets.spec.ts`.
  - **Backend (`@mywealth/backend`):**
    - `src/modules/assets/fx.converter.ts`: hàm thuần `decimal.js` hỗ trợ identity, direct (`effective_date <= as_of_date`, ưu tiên user rate), inverse (`1 / rate`), và trả `missingFxRate: true` khi thiếu tỷ giá (tuyệt đối không gán `1`).
    - `assets.service.ts`/`controller.ts` (`/assets`: `GET`, `POST`, `POST :id/valuations`, `DELETE :id`), `liabilities.service.ts`/`controller.ts` (`/liabilities`: `GET`, `POST`, `PATCH :id`, `DELETE :id`), `fx-rates.service.ts`/`controller.ts` (`/fx-rates`: `GET`, `POST`). Tất cả thao tác ghi đều kiểm tra ownership và ghi `audit_logs` nguyên tử.
    - `src/modules/users/audit-logs.controller.ts` (`GET /api/v1/audit-logs`, chỉ đọc, lọc chặt theo `req.user.id`, 50 bản ghi mới nhất; đặt trong `UsersModule` để tránh circular dependency).
    - Tests: `fx.converter.spec.ts` & `assets.http.spec.ts` (Supertest kiểm tra `401`, chặn `CASH`/`BANK`, ownership User A vs User B, cập nhật định giá & `audit_logs`).
  - **Frontend (`@mywealth/frontend`):**
    - `src/features/assets/assets-liabilities-page.tsx` (`/assets`): 4 tab (`Tài sản thủ công` có cảnh báo SSOT + nhãn `MANUAL (Ước tính)`, `Nợ phải trả`, `Tỷ giá FX`, `Lịch sử Audit`). Hỗ trợ nhập tắt VN và hộp xác nhận trước khi xóa mềm.
    - Cập nhật điều hướng `/assets` trong `src/app/App.tsx`.
- **Chưa hoàn thành / Vấn đề mở:**
  - `prisma generate` trong `migrate dev` vẫn báo `EPERM` rename `query_engine-windows.dll.node` do `pnpm dev:backend` đang chạy; cần **Ctrl+C dừng `pnpm dev:backend`, chạy `pnpm prisma:generate`, rồi chạy lại** để nạp Prisma Client và routes mới.
  - Docker `backend` (3000) và `frontend` (5173) vẫn đang **giữ dừng**; `mywealth-postgres` (5433) vẫn chạy.
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass:**
    - `prisma migrate dev --name add_assets_liabilities_fx_rates` → applied, `\dt` xác nhận đủ 13 bảng.
    - `pnpm --filter @mywealth/shared build` / `test` / `typecheck` → `5 passed (5)`, `28 passed (28)`.
    - `pnpm --filter @mywealth/backend typecheck` / `build` / `test` → `11 passed, 11 total`, `32 passed, 32 total`.
    - `pnpm --filter @mywealth/frontend test` / `typecheck` / `build` → `1 passed (1)`, `3 passed (3)`, `vite build` OK (`dist/assets/index-CaTFNcVg.js` 991.08 kB).
    - Quét đệ quy `localStorage|sessionStorage|parseFloat|\bNumber\(` → 0 kết quả.
- **Bước tiếp theo chính xác:**
  1. Dừng `pnpm dev:backend`, chạy `pnpm prisma:generate`, khởi động lại `pnpm dev:backend` và mở `http://localhost:5173/assets` để test manual.
  2. Triển khai **Slice 1.6: Dashboard v1 (`Net Worth SSOT`, `3-Bucket Allocation`, Cash Flow, Emergency Fund Months, CSV export)** — hoàn tất **Chặng 1**.

### 2026-12-26 — Session 6: Hoàn thành & QA Verify Milestones A, B, C (Slices 1.6, 2.1–2.5, 3.1–3.4)
- **Đã hoàn thành:**
  - **Milestone A — Slice 1.6 (Dashboard v1 & Export):**
    - Migration `20261226112152_add_net_worth_snapshots` (14 bảng).
    - `packages/shared/src/schemas/dashboard.ts`.
    - `backend/src/modules/dashboard/`: `net-worth.calculator.ts` (**GF-02**), `dashboard.service/controller.ts`, `exports.controller.ts`, `dashboard.http.spec.ts`.
    - `frontend/src/features/dashboard/dashboard-page.tsx` (Net Worth SSOT hero, 3-Bucket Allocation, Cash Flow, Emergency Fund Months, 6m history chart/table toggle, CSV/JSON export).
  - **Milestone B — Chặng 2 (Slices 2.1–2.5: Risk, Trading, Playbook):**
    - Migration `20261226112526_add_trading_risk_playbook` (24 bảng).
    - `packages/shared/src/schemas/trading.ts` + `__tests__/trading.spec.ts`.
    - `backend/src/modules/risk/` (`risk.service/controller/module.ts`), `modules/trading/` (`position-size.calculator.ts` **GF-03A/B**, `trading-analytics.calculator.ts` **GF-04**, `trading.service/controller/module.ts`, `trading-risk-playbook.http.spec.ts`), `modules/playbook/` (`playbook.service/controller/module.ts`).
    - `frontend/src/features/trading/trading-page.tsx` (`/trading`), `features/risk/risk-page.tsx` (`/risk`), `features/playbook/playbook-page.tsx` (`/playbook`).
  - **Milestone C — Chặng 3 (Slices 3.1–3.4: Investments WAC, Goals, CSV Import & Rollback):**
    - Migration `20261226112948_add_investments_goals_imports` (đủ **32 bảng** trong PostgreSQL `localhost:5433`).
    - `packages/shared/src/schemas/investments.ts` (exported từ `src/index.ts`).
    - `backend/src/modules/investments/` (`wac.calculator.ts` + `wac.calculator.spec.ts` **GF-05**, `investments.service/controller/module.ts`, `investments-goals-imports.http.spec.ts`).
    - `backend/src/modules/goals/` (`goals.service/controller/module.ts`).
    - `backend/src/modules/reports/` (`imports.service/controller.ts`, `reports.module.ts`) — đã sửa lỗi `TS2352` tại `imports.service.ts:142` (`as unknown as (ImportPreviewRowDto & { accountId?: string })[]`).
    - `backend/src/modules/dashboard/dashboard.service.ts` tích hợp `holdingsSnapshot.marketValue` vào `portfolioTotal` (`Net Worth SSOT`), cập nhật mock trong `dashboard.http.spec.ts`, gắn `InvestmentsModule`, `GoalsModule`, `ReportsModule` vào `app.module.ts`.
    - `frontend/src/features/investments/investments-page.tsx` (`/investments`), `features/goals/goals-page.tsx` (`/goals`), `features/imports/imports-page.tsx` (`/imports`), gắn routes & nav trong `src/app/App.tsx`.
  - **Docker Image Rebuild:** `docker compose build backend frontend` hoàn tất (`exit 0`, `1m21s`) — cả `mywealth-backend:latest` và `mywealth-frontend:latest` đã có mã nguồn mới nhất. Giữ container `backend` (3000) và `frontend` (5173) **dừng** để không đụng port dev thủ công; `mywealth-postgres` (5433) vẫn chạy.
- **Chưa hoàn thành / Vấn đề mở:**
  - **Slice 3.5** (Market Trends API, biểu đồ tăng/giảm & Đánh giá mỗi ngày — Read-Only) chưa nằm trong đợt này, giữ `[ ]`.
  - **Windows Prisma DLL lock (`EPERM`):** Do tiến trình `pnpm dev:backend` đang chạy trên máy, cần **Ctrl+C dừng `pnpm dev:backend`, chạy `pnpm prisma:generate`, rồi chạy lại `pnpm dev:backend`** để nạp Prisma Client runtime và routes mới nhất.
  - **Vite bundle size warning:** `dist/assets/index-CPE-yjQO.js` `1,074.25 kB` (`gzip: 303.97 kB`) vượt mức 500 kB do `recharts` — cân nhắc `manualChunks` / dynamic import sau.
  - `pnpm` in cảnh báo không chặn: `WARN Issue while reading "C:\Users\Admin\.npmrc". EPERM: operation not permitted`.
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass (QA `verifier` Final Check C + re-verify sau fix `TS2352`):**
    - `@mywealth/shared`: `build` PASS (`exit 0`), `typecheck` PASS (`exit 0`), `test` PASS (`6/6 files, 30/30 tests`).
    - `@mywealth/backend`: `build` PASS (`exit 0`), `typecheck` PASS (`exit 0`), `test` PASS (`18/18 suites, 50/50 tests`, `19.201s`) — xác nhận **GF-01, GF-02, GF-03A, GF-03B, GF-04, GF-05**, `dashboard.http.spec.ts`, `trading-risk-playbook.http.spec.ts`, `investments-goals-imports.http.spec.ts` đều PASS.
    - `@mywealth/frontend`: `build` PASS (`exit 0`), `typecheck` PASS (`exit 0`), `test` PASS (`1/1 file, 3/3 tests`).
    - **Tổng cộng:** **83/83 tests PASS** (`25/25 suites/files`).
    - **Quét bất biến tĩnh** (`packages/shared/src`, `backend/src`, `frontend/src`): `localStorage|sessionStorage|parseFloat\(|\bNumber\(` (phân biệt hoa thường) = **0 matches**; không có bypass `CASH`/`BANK` trong manual `assets`; `.toNumber()` chỉ xuất hiện đúng 6 chỗ render chart Recharts (`dashboard-page.tsx:77`, `report-aggregations.ts:99,100,142,182`, `trading-page.tsx:280`).
    - `docker compose build backend frontend` → PASS (`exit 0`, `1m21s`).
  - **Chưa chạy:**
    - Kiểm thử click tương tác trực tiếp trên trình duyệt cho các trang mới `/trading`, `/risk`, `/playbook`, `/investments`, `/goals`, `/imports` và Dashboard v1 `/` (cần restart `pnpm dev:backend` hoặc chạy `docker compose up -d backend frontend`).
- **Bước tiếp theo chính xác:**
  1. **Cách 1 (Dev thủ công):** Ctrl+C dừng `pnpm dev:backend` → chạy `pnpm prisma:generate` → chạy lại `pnpm dev:backend` (và `pnpm dev:frontend` nếu chưa chạy).
  2. **Cách 2 (Docker đã build sẵn):** chạy `docker compose up -d backend frontend` (đảm bảo đã dừng dev server thủ công trên 3000/5173 trước).
  3. Kiểm tra trực quan `/`, `/trading`, `/risk`, `/playbook`, `/investments`, `/goals`, `/imports`, sau đó nếu cần thì triển khai **Slice 3.5 (Market Trends API Read-Only)**.

### 2026-12-26 — Session 7: Hoàn thành & QA Verify Slice 3.5 (Market Trends API, Biểu đồ tăng/giảm & Đánh giá mỗi ngày)
- **Đã hoàn thành:**
  - **Database (`backend/prisma/schema.prisma`):** Thêm `MarketCandle` (`market_candles`, `UNIQUE(symbol, candle_date)`) và `MarketDailyDigest` (`market_daily_digests`, `UNIQUE(digest_date)`). Áp dụng migration `20261226133338_add_market_trends_daily_digest` lên PostgreSQL `localhost:5433` (tổng **34 bảng**).
  - **Shared Contract (`@mywealth/shared`):** Tạo `packages/shared/src/schemas/market.ts` (`MARKET_EDUCATIONAL_DISCLAIMER`, schemas `GetMarketTrendsQuerySchema`, `GetMarketCandlesQuerySchema`, `SyncMarketRequestSchema`, DTOs string decimal), export từ `src/index.ts`, thêm `src/__tests__/market.spec.ts` (4 tests).
  - **Backend (`@mywealth/backend` — `src/modules/market/`):**
    - `market-analytics.calculator.ts` (thuần `decimal.js`: `calculateSma`, `calculateChangeStats`, `calculateVolatilityPct`, `classifyTrendDirection`, `buildDailyDigestMetrics`) + unit test `market-analytics.calculator.spec.ts`.
    - `market-data.provider.ts` (`MARKET_DATA_PROVIDER`, `YahooWithFallbackMarketDataProvider` timeout 5s, parse bằng `new Decimal(String(raw))`, tự fallback `LOCAL_FALLBACK` 60 ngày xác định khi offline/bị chặn, gắn ghi chú Read-Only/educational).
    - `market.service.ts` (auto-seed cache lần đầu, 4 phương thức đọc/đồng bộ, ghi `audit_logs` `MARKET_SYNC`).
    - `market.controller.ts` (`JwtAuthGuard`, `GET /market/trends`, `GET /market/instruments/:symbol/candles`, `GET /market/daily-digest`, `POST /market/sync` với `@Throttle` 10 req/min).
    - `market.module.ts`, đăng ký vào `app.module.ts`, kèm `market.http.spec.ts` (đã thêm `process.env.JWT_ACCESS_SECRET = SECRET` & `ignoreEnvFile: true` sau QA).
  - **Frontend (`@mywealth/frontend`):**
    - `src/features/market/market-page.tsx` (`/market`): banner disclaimer + `READ-ONLY` + `source` + `asOf` + `FALLBACK` badge + nút `Đồng bộ dữ liệu`; **Đánh giá mỗi ngày (Daily Digest)**; bảng **Xu hướng thị trường** lọc theo nhóm & tìm kiếm; **Biểu đồ tăng/giảm OHLCV** (`14`/`30`/`60` ngày, toggle **Biểu đồ / Bảng số liệu**, Recharts `Close`/`SMA5`/`SMA20`). Đã sửa 3 `Badge variant="outline"` → `"secondary"` và kiểu `name` trong `Tooltip formatter` sau QA.
    - Đăng ký route `/market` & mục sidebar `Thị trường` (`TrendingUp`) trong `src/app/App.tsx`.
  - **Docker Image Rebuild:** `docker compose build backend frontend` → PASS (`exit 0`, `1m10s`); `mywealth-backend:latest` và `mywealth-frontend:latest` đã có mã nguồn mới nhất (container 3000/5173 vẫn giữ dừng; `mywealth-postgres` 5433 đang chạy).
- **Chưa hoàn thành / Vấn đề mở:**
  - **Windows Prisma DLL lock (`EPERM`):** Do `pnpm dev:backend` cũ có thể đang chạy khóa `query_engine-windows.dll.node`; cần **Ctrl+C dừng → `pnpm prisma:generate` → chạy lại `pnpm dev:backend`** để nạp runtime Prisma Client mới nhất.
  - **Vite bundle size warning:** `dist/assets/index-DW2A2DjQ.js` `1,091.23 kB` (`gzip: 307.68 kB`, > 500 kB do `recharts`).
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass (QA `verifier` re-verify sau fix):**
    - `@mywealth/shared`: `build` PASS, `typecheck` PASS, `test` PASS (**7/7 files, 34/34 tests**).
    - `@mywealth/backend`: `build` PASS, `typecheck` PASS, `test` PASS (**20/20 suites, 59/59 tests**) — xác nhận **GF-01, GF-02, GF-03A, GF-03B, GF-04, GF-05**, `market-analytics.calculator.spec.ts` & `market.http.spec.ts` đều PASS.
    - `@mywealth/frontend`: `build` PASS, `typecheck` PASS, `test` PASS (**1/1 file, 3/3 tests**).
    - **Tổng cộng:** **28/28 suites/files, 96/96 tests PASS**.
    - **Quét bất biến tĩnh** (`localStorage|sessionStorage|parseFloat\(|\bNumber\(`): **0 matches**; `.toNumber()` chỉ **9 chỗ** trên Recharts props.
    - `docker compose build backend frontend` → PASS (`exit 0`, `1m10s`).
  - **Chưa chạy:**
    - Kiểm thử click trực tiếp trên trình duyệt cho `/market` (cùng `/trading`, `/risk`, `/playbook`, `/investments`, `/goals`, `/imports`).
- **Bước tiếp theo chính xác:**
  1. Dừng `pnpm dev:backend` → chạy `pnpm prisma:generate` → chạy lại `pnpm dev:backend` (hoặc `docker compose up -d backend frontend`).
  2. Mở `http://localhost:5173/market` và các trang còn lại để kiểm tra UI thực tế & bấm `Đồng bộ dữ liệu`.

### 2026-12-26 — Session 8: Hoàn thành & QA Verify Post-MVP 1 (AI Financial Assistant)
- **Đã hoàn thành:**
  - **Database (`backend/prisma/schema.prisma`):** Thêm model `AiAssistantConsent` (`ai_assistant_consents`, 1-1 với `users`, cờ `is_enabled`, `allow_cash_flow`, `allow_risk`, `allow_trading`, `provider_mode`, `consented_at`, `revoked_at`). Áp dụng migration `20261226134952_add_ai_assistant_consent` lên PostgreSQL `localhost:5433` (tổng **35 bảng**).
  - **Shared Contract (`@mywealth/shared`):** Tạo `packages/shared/src/schemas/ai-assistant.ts` (`AI_ASSISTANT_DISCLAIMER`, Zod schemas cho consent/insights/ask, DTOs), export từ `src/index.ts`, thêm `src/__tests__/ai-assistant.spec.ts` (3 tests).
  - **Backend (`@mywealth/backend` — `src/modules/ai-assistant/`):**
    - `ai-assistant.provider.ts`: `AI_ASSISTANT_PROVIDER` token + `AiAssistantProvider` interface (sẵn sàng gắn Gemini/OpenAI sau) + `LocalRuleAiAssistantProvider` (thuần `decimal.js`, chạy cục bộ không gửi dữ liệu ra ngoài, sinh thẻ tóm tắt theo từng phạm vi đã cấp quyền, tách `PAPER`/`REAL`, từ chối dứt khoát câu hỏi xin khuyến nghị mua/bán).
    - `ai-assistant.service.ts`: chặn `403 AI_CONSENT_REQUIRED` trước khi bật quyền, chỉ truy vấn đúng nhóm dữ liệu user cho phép (`CASH_FLOW`, `RISK`, `TRADING`), ghi `audit_logs` (`AI_CONSENT_UPDATED` / `AI_CONSENT_REVOKED`).
    - `ai-assistant.controller.ts`: `JwtAuthGuard`, `GET/PUT /ai-assistant/consent`, `GET /ai-assistant/insights` (`@Throttle` 30/min), `POST /ai-assistant/ask` (`@Throttle` 20/min).
    - `ai-assistant.module.ts`, đăng ký vào `app.module.ts`, kèm `local-ai.provider.spec.ts` (3 tests) và `ai-assistant.http.spec.ts` (3 tests).
  - **Frontend (`@mywealth/frontend`):**
    - `src/features/ai-assistant/ai-assistant-page.tsx` (`/assistant`): banner `READ-ONLY` + `LOCAL_RULE_ENGINE` + disclaimer, bảng bật/tắt Quyền riêng tư 3 phạm vi kèm nút thu hồi, thẻ **Tóm tắt thông minh** tách `PAPER`/`REAL`, và khung **Hỏi đáp dữ liệu** (4 câu hỏi nhanh, lịch sử chỉ giữ trong RAM phiên làm việc).
    - Gắn route `/assistant` & mục sidebar `Trợ lý AI` (`Sparkles`) trong `src/app/App.tsx`.
  - **Docker Image Rebuild:** `docker compose build backend frontend` → PASS (`exit 0`, `1m7s`); container 3000/5173 giữ dừng, `mywealth-postgres` (5433) đang chạy.
- **Chưa hoàn thành / Vấn đề mở:**
  - **Windows Prisma DLL lock (`EPERM`):** Do `pnpm dev:backend` có thể đang chạy khóa DLL, cần **Ctrl+C dừng → `pnpm prisma:generate` → chạy lại `pnpm dev:backend`** để nạp Prisma Client runtime mới nhất.
  - **Vite bundle size warning:** `dist/assets/index-CpMJTgbT.js` `1,103.87 kB` (`gzip: 310.51 kB`, > 500 kB do `recharts`).
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass (QA `verifier` full regression):**
    - `@mywealth/shared`: `build` PASS, `typecheck` PASS, `test` PASS (**8/8 files, 37/37 tests**).
    - `@mywealth/backend`: `build` PASS, `typecheck` PASS, `test` PASS (**22/22 suites, 65/65 tests**) — xác nhận **GF-01 → GF-05**, Slice 3.5 (`market`), và Post-MVP 1 (`local-ai.provider.spec.ts`, `ai-assistant.http.spec.ts`) đều PASS.
    - `@mywealth/frontend`: `build` PASS, `typecheck` PASS, `test` PASS (**1/1 file, 3/3 tests**).
    - **Tổng cộng:** **31/31 suites/files, 105/105 tests PASS**.
    - **Quét bất biến tĩnh** (150 file `*.ts,*.tsx` phân biệt hoa thường): `localStorage|sessionStorage|parseFloat|\bNumber\(` = **0 matches**; `.toNumber()` chỉ **9 chỗ** trên Recharts props.
    - `docker compose build backend frontend` → PASS (`exit 0`, `1m7s`).
  - **Chưa chạy:**
    - Kiểm thử click trực tiếp trên trình duyệt cho `/assistant` (và các trang mới trước đó).
- **Bước tiếp theo chính xác:**
  1. Dừng `pnpm dev:backend` → chạy `pnpm prisma:generate` → chạy lại `pnpm dev:backend` (hoặc `docker compose up -d backend frontend`).
  2. Mở `http://localhost:5173/assistant` để kiểm tra luồng bật Quyền riêng tư → xem Tóm tắt thông minh → hỏi thử câu hỏi mua/bán & Net Worth, hoặc tiếp tục **Post-MVP 2 (Cron đồng bộ giá & tỷ giá FX định kỳ)**.

### 2026-12-26 — Session 9: Hoàn thành & QA Verify Post-MVP 2 (Cron đồng bộ Giá & Tỷ giá FX + Cảnh báo biến động)
- **Đã hoàn thành:**
  - **Database (`backend/prisma/schema.prisma`):** Thêm `MarketSyncConfig` (`market_sync_configs`) và `MarketSyncRun` (`market_sync_runs`). Áp dụng migration `20261226141635_add_market_sync_cron` lên PostgreSQL `localhost:5433` (tổng **37 bảng**).
  - **Shared Contract (`@mywealth/shared`):** Tạo `packages/shared/src/schemas/market-sync.ts` (Zod schemas & DTOs cho config, trigger, volatility alerts, run history), export từ `src/index.ts`, thêm `src/__tests__/market-sync.spec.ts` (2 tests).
  - **Backend (`@mywealth/backend` — `src/modules/market/`):**
    - `fx-rate.provider.ts`: `FX_RATE_PROVIDER` + `OpenErWithFallbackFxRateProvider` (fetch `open.er-api.com` timeout 5s, parse qua `new Decimal(String(raw))`, tính chéo `USD/VND`, `EUR/VND`, `SGD/VND`, `JPY/VND`, `GBP/VND`, `EUR/USD`, fallback `LOCAL_FALLBACK` xác định; chỉ ghi `fx_rates` hệ thống với `userId = null` nên không bao giờ đè tỷ giá `MANUAL` của user).
    - `volatility-alert.calculator.ts`: `detectVolatilityAlerts` thuần `decimal.js` + `volatility-alert.calculator.spec.ts`.
    - `market-sync.service.ts`: ticker `setInterval` 60s (`OnModuleInit`/`OnModuleDestroy`, tắt khi `NODE_ENV === 'test'` hoặc `MARKET_SYNC_CRON_ENABLED === 'false'`), đồng bộ giá & FX, phát hiện cảnh báo biến động thống kê, lưu `market_sync_runs` & ghi `audit_logs` với **UUID thật** (`saved.id`, `run.id`).
    - `market-sync.controller.ts`: `JwtAuthGuard`, `GET /market-sync/status`, `PUT /market-sync/config`, `POST /market-sync/run` (`@Throttle` 10 req/min).
    - Đồng thời cập nhật `MarketService.syncMarket` dùng UUID (`userId`) cho `audit_logs.entityId` và tách `syncWatchlistForScheduler`.
    - Đăng ký vào `market.module.ts`, kèm `market-sync.http.spec.ts`.
  - **Frontend (`@mywealth/frontend`):** Tạo `src/features/market/market-sync-panel.tsx` và tích hợp vào `market-page.tsx` (`/market`): bật/tắt Cron, chọn chu kỳ `15p..24h`, tick Giá/FX, ngưỡng cảnh báo `%`, nút **Lưu lịch đồng bộ** & **Chạy đồng bộ Giá + FX ngay**, khối **Cảnh báo biến động mới nhất** và bảng **Lịch sử chạy đồng bộ**.
  - **Docker Image Rebuild:** `docker compose build backend frontend` → PASS (`exit 0`, `1m11s`); container 3000/5173 giữ dừng, `mywealth-postgres` (5433) đang chạy.
- **Chưa hoàn thành / Vấn đề mở:**
  - **Windows Prisma DLL lock (`EPERM`):** Cần **Ctrl+C dừng `pnpm dev:backend` → `pnpm prisma:generate` → chạy lại `pnpm dev:backend`** để nạp runtime Prisma Client mới nhất.
  - **Vite bundle size warning:** `dist/assets/index-uLgh0QHO.js` `1,113.31 kB` (`gzip: 312.49 kB`, > 500 kB do `recharts`).
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass (QA `verifier` full regression):**
    - `@mywealth/shared`: `build` PASS, `typecheck` PASS, `test` PASS (**9/9 files, 39/39 tests**).
    - `@mywealth/backend`: `build` PASS, `typecheck` PASS, `test` PASS (**24/24 suites, 68/68 tests, 0 open-handle warnings**) — xác nhận **GF-01 → GF-05**, Slice 3.5 (`market`), Post-MVP 1 (`ai-assistant`), và Post-MVP 2 (`volatility-alert.calculator.spec.ts`, `market-sync.http.spec.ts`).
    - `@mywealth/frontend`: `build` PASS, `typecheck` PASS, `test` PASS (**1/1 file, 3/3 tests**).
    - **Tổng cộng:** **34/34 suites/files, 110/110 tests PASS**.
    - **Quét bất biến tĩnh** (`localStorage|sessionStorage|parseFloat|\bNumber\(`): **0 matches**; `.toNumber()` chỉ **9 chỗ** trên Recharts props.
    - `docker compose build backend frontend` → PASS (`exit 0`, `1m11s`).
  - **Chưa chạy:**
    - Kiểm thử click trực tiếp trên trình duyệt cho panel Cron trên `/market` (và các trang mới trước đó).
- **Bước tiếp theo chính xác:**
  1. Dừng `pnpm dev:backend` → chạy `pnpm prisma:generate` → chạy lại `pnpm dev:backend` (hoặc `docker compose up -d backend frontend`).
  2. Mở `http://localhost:5173/market` để test panel **Đồng bộ định kỳ (Cron) & Cảnh báo biến động**, hoặc tiếp tục **Post-MVP 3 (Service Python Backtesting định lượng)**.

### 2026-12-26 — Session 10: Hoàn thành & QA Verify Post-MVP 3, Post-MVP 4 & Frontend Code-Splitting
- **Đã hoàn thành:**
  - **Tài liệu:**
    - `docs/decisions/ADR-005-python-backtesting-service.md` (stateless Python FastAPI sidecar dùng `decimal.Decimal`, `TS_FALLBACK`, nhãn `HYPOTHETICAL`).
    - `docs/04-VN-LEGAL-COMPLIANCE-CHECKLIST.md` (5 trụ cột tuân thủ VN: NĐ 13/2023, NĐ 53/2022, Luật Chứng khoán 2019, tài sản số, điều khoản/thanh toán SaaS).
  - **Database (`backend/prisma/schema.prisma`):** Thêm `BacktestRun` (`backtest_runs`) và `UserSubscription` (`user_subscriptions`). Áp dụng migration `20261226142328_add_backtesting_and_saas_plans` lên PostgreSQL `localhost:5433` (tổng **39 bảng**).
  - **Post-MVP 3 — Python FastAPI Backtesting (`services/backtesting/`):**
    - `requirements.txt`, `app/engine.py` (`decimal.Decimal`, `ROUND_DOWN`, `SMA_CROSSOVER` & `MEAN_REVERSION`, phí & trượt giá), `app/main.py` (`GET /health`, `POST /backtest/run`), `tests/test_engine.py`, `Dockerfile` (`python:3.12-slim`, `PYTHONPATH=/app`).
    - Cập nhật `docker-compose.yml` thêm service `backtesting` (`8001:8001`) & biến `BACKTESTING_SERVICE_URL: http://backtesting:8001` cho `backend`.
    - Shared: `packages/shared/src/schemas/backtesting.ts` + `backtesting.spec.ts` (2 tests).
    - Backend: `src/modules/backtesting/` (`backtesting.fallback.ts` + spec, `backtesting.service.ts` tự fallback `TS_FALLBACK` & ghi `audit_logs`, `backtesting.controller.ts`, `backtesting.module.ts`, `backtesting.http.spec.ts`).
    - Frontend: `src/features/backtesting/backtesting-page.tsx` (`/backtesting`, banner `HYPOTHETICAL`, form mô phỏng, KPIs, Equity Curve Chart/Table toggle, danh sách lệnh & lịch sử).
  - **Post-MVP 4 — SaaS Plan/Quota (`SANDBOX`) & VN Compliance:**
    - Shared: `packages/shared/src/schemas/saas.ts` + `saas.spec.ts` (1 test).
    - Backend: `src/modules/saas/` (`saas.service.ts`, `saas.controller.ts`, `saas.module.ts`, `saas.http.spec.ts`) — gói `FREE`/`PRO`/`TEAM` chế độ `SANDBOX` (chưa thu tiền thật), đếm usage thực tế (`financialAccount`, `portfolio`, `backtestRun`), ghi `audit_logs` `SAAS_PLAN_CHANGED`, kèm checklist pháp lý VN.
    - Frontend: `src/features/saas/saas-page.tsx` (`/saas`).
  - **Frontend Code-Splitting:** Cập nhật `frontend/vite.config.ts` (`manualChunks`: `recharts`, `react-vendor`, `lucide`) và `frontend/src/app/App.tsx` (`React.lazy` + `<Suspense>` cho toàn bộ 18 route pages). Entry bundle giảm từ `1,113.31 kB` → **`367.41 kB`** (`gzip: 113.21 kB`), **không còn cảnh báo >500 kB** (`recharts` chunk `497.63 kB`).
  - **Docker Image Rebuilds:** `docker compose build backend frontend backtesting` → PASS (`exit 0`, `1m28s`). Giữ containers trên `3000`/`5173`/`8001` dừng để tránh đụng port dev thủ công; `mywealth-postgres` (`5433`) đang chạy.
- **Chưa hoàn thành / Vấn đề mở:**
  - **Windows Prisma DLL lock (`EPERM`):** Cần **Ctrl+C dừng `pnpm dev:backend` → `pnpm prisma:generate` → chạy lại `pnpm dev:backend`** để nạp Prisma Client runtime mới nhất (hoặc chạy full Docker stack).
  - Các mục pháp lý gắn nhãn `REQUIRED_BEFORE_PUBLIC` trong `docs/04-VN-LEGAL-COMPLIANCE-CHECKLIST.md` phải được luật sư rà soát trước khi mở SaaS thu phí công khai tại Việt Nam.
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass:**
    - `@mywealth/shared`: `build` PASS, `typecheck` PASS, `test` PASS (**11/11 files, 42/42 tests**).
    - `@mywealth/backend`: `build` PASS, `typecheck` PASS, `test` PASS (**27/27 suites, 74/74 tests, 0 open-handle warnings**) — xác nhận **GF-01 → GF-05**, Slice 3.5, Post-MVP 1–4 đều PASS.
    - `@mywealth/frontend`: `build` PASS (**0 cảnh báo >500 kB**), `typecheck` PASS, `test` PASS (**1/1 file, 3/3 tests**).
    - `services/backtesting` (`docker run --rm mywealth-backtesting python -m pytest -v`): **3/3 tests PASS** (`2.81s`).
    - **Tổng cộng:** **40/40 suites/files, 122/122 tests PASS**.
    - **Quét bất biến tĩnh** (`localStorage|sessionStorage|parseFloat|\bNumber\(`): **0 matches**; `.toNumber()` chỉ **10 chỗ** trên `*Chart` Recharts props.
    - `docker compose build backend frontend backtesting` → PASS (`exit 0`, `1m28s`).
  - **Chưa chạy:**
    - Kiểm thử click trực tiếp trên trình duyệt cho `/backtesting`, `/saas` và các trang mới trước đó.
- **Bước tiếp theo chính xác:**
  1. **Full Docker stack (khuyến nghị vì có cả Python sidecar):** Dừng server dev thủ công trên `3000`/`5173` (nếu có) → chạy `docker compose up -d` (gồm `postgres:5433`, `backtesting:8001`, `backend:3000`, `frontend:5173`).
  2. **Hoặc Dev thủ công:** Ctrl+C dừng `pnpm dev:backend` → `pnpm prisma:generate` → chạy lại `pnpm dev:backend` (tự dùng `TS_FALLBACK` nếu không bật Python `8001`).

### 2026-12-26 — Session 11: Visual QA 11/11 trang & chuyển sang chế độ Personal-First (Feature Flags)
- **Đã hoàn thành:**
  - **Visual QA trên `http://localhost:5173` (tài khoản `starxuantruong@gmail.com`):** toàn bộ 11/11 trang tải sạch, **0 lỗi HTTP ≥ 400**, **0 lỗi Console** (`/market` sync live `OPEN_ER_API` 8 mã giá + 6 cặp FX, `/backtesting` gọi trực tiếp `PYTHON_FASTAPI`, `/assistant` bật consent + 4 insights + hỏi đáp `15.000.000 ₫`, `/saas` hiển thị usage thật).
  - **Khóa tính năng chưa cần thiết bằng Feature Flag (giữ nguyên code & DB):**
    - Backend: thêm `backend/src/common/guards/feature-flag.guard.ts` (`createFeatureFlagGuard`), gắn vào `SaasController` (`FEATURE_SAAS_ENABLED`) và `BacktestingController` (`FEATURE_BACKTESTING_ENABLED`) → trả `404 FEATURE_DISABLED` khi tắt.
    - Bổ sung test `404 FEATURE_DISABLED` vào `saas.http.spec.ts` và `backtesting.http.spec.ts`.
    - Env & Docker: cập nhật `.env.example`, `.env`, `backend/.env` (`APP_REGISTRATION_ENABLED=false`, `FEATURE_SAAS_ENABLED=false`, `FEATURE_BACKTESTING_ENABLED=false`, `VITE_FEATURE_SAAS_ENABLED=false`, `VITE_FEATURE_BACKTESTING_ENABLED=false`); cập nhật `docker-compose.yml` (thêm `profiles: ["backtesting"]` cho service `backtesting`).
    - Đã `docker stop` & `docker rm` container `mywealth-backtesting`.
    - Frontend: cập nhật `frontend/src/app/App.tsx` ẩn `/saas` và `/backtesting` khỏi sidebar/routes khi cờ tắt, đồng thời thêm `min-w-0` vào `<main>` để chống tràn ngang flex child.
  - **Docker Image Rebuild:** `docker compose build backend frontend` → PASS (`exit 0`, `1m28s`).
- **Trạng thái kiểm thử:**
  - **Đã chạy & Pass (QA `verifier`):**
    - `@mywealth/shared`: `build`/`typecheck` PASS, **11/11 files, 42/42 tests PASS**.
    - `@mywealth/backend`: `build`/`typecheck` PASS, **27/27 suites, 76/76 tests PASS** (gồm 2 test mới `404 FEATURE_DISABLED`, **0 open-handle warnings**).
    - `@mywealth/frontend`: `build`/`typecheck` PASS, **1/1 file, 3/3 tests PASS**.
    - Quét bất biến tĩnh (176 file): `localStorage|sessionStorage|parseFloat|\bNumber\(` = **0 matches**.
    - `docker compose build backend frontend` → PASS (`exit 0`, `1m28s`).
- **Cách bật lại khi cần:**
  - Đặt `FEATURE_SAAS_ENABLED=true` / `VITE_FEATURE_SAAS_ENABLED=true`, `FEATURE_BACKTESTING_ENABLED=true` / `VITE_FEATURE_BACKTESTING_ENABLED=true`, hoặc `APP_REGISTRATION_ENABLED=true` trong `.env` và `backend/.env`, rebuild `backend`/`frontend` (và chạy `docker compose --profile backtesting up -d` nếu muốn bật Python sidecar).
