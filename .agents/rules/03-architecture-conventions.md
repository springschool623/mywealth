# Rule 03 — Architecture & Security Conventions

## 1. Cấu trúc Monorepo (`pnpm` workspace)

```text
mywealth/
├── pnpm-workspace.yaml
├── docker-compose.yml
├── packages/
│   └── shared/                 # Zod schemas, enums, shared DTO types, decimal/format helpers
├── backend/                    # NestJS Modular Monolith
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   └── src/
│       ├── common/             # Guards, interceptors, decorators, Decimal pipe/helpers, audit helper
│       ├── prisma/             # PrismaService
│       └── modules/
│           ├── auth/
│           ├── users/
│           ├── finance/        # accounts, categories, transactions, transfers, budgets
│           ├── assets/         # manual assets, liabilities, asset_valuations, fx_rates
│           ├── dashboard/      # read-only aggregation: Net Worth SSOT, 3-Bucket, Cash Flow
│           ├── trading/        # strategies, trades, reviews, mistake_tags, position-size, analytics
│           ├── playbook/       # Markdown knowledge notes linked to strategies & trades
│           ├── risk/           # risk_profiles, risk_rules, risk_alerts
│           ├── investments/    # (Chặng 3) portfolios, instruments, prices, transactions, WAC holdings
│           ├── goals/          # (Chặng 3) financial_goals, goal_contributions
│           └── reports/        # (Chặng 3) CSV import/export, monthly/annual summaries
└── frontend/                   # React + TypeScript + Vite
    └── src/
        ├── app/                # Router, providers, layouts, theme
        ├── components/         # Shared UI (shadcn/ui), money display, chart+table wrappers
        ├── lib/                # API client (credentials: 'include'), decimal helpers, i18n
        └── features/           # Feature folders tương ứng với backend modules
```

## 2. Ranh giới Module (Modular Monolith Boundaries)

- Mỗi module trong `backend/src/modules/` đóng gói Controller, Service, Repository/queries và DTO riêng.
- **Quy tắc giao tiếp:** Module A muốn dữ liệu của Module B phải gọi qua **exported Service của Module B**, không truy cập trực tiếp bảng Prisma thuộc sở hữu của Module B (ngoại trừ `dashboard` và `reports` có thể dùng read-model query rõ ràng nếu cần tối ưu, nhưng vẫn ưu tiên gọi service).
- Không tạo circular dependency giữa các module (đặc biệt: `finance` không import `trading`; `trading` gọi `finance`/`risk` theo chiều rõ ràng).

## 3. Hợp đồng API REST (`/api/v1`)

- Toàn bộ endpoint có prefix `/api/v1`.
- Sử dụng danh từ số nhiều, `kebab-case` (ví dụ: `/api/v1/financial-accounts`, `/api/v1/trading/mistake-tags`).
- **Response envelope thành công:**
  ```json
  {
    "data": {},
    "meta": { "timestamp": "2026-12-25T16:56:00.000Z" }
  }
  ```
- **Response envelope lỗi:**
  ```json
  {
    "error": {
      "code": "RISK_LIMIT_EXCEEDED",
      "message": "Thông điệp rõ ràng bằng tiếng Việt hoặc mã chuẩn",
      "details": {}
    },
    "meta": { "timestamp": "2026-12-25T16:56:00.000Z" }
  }
  ```
- Mọi request body/query/param đều được validate bằng Zod schema từ `packages/shared/`.
- Không bao giờ để lộ stack trace hoặc raw SQL/Prisma error ra response production.

## 4. Authentication & Security

- **Token storage:** Access token và Refresh token **bắt buộc** đặt trong cookie `HttpOnly; Secure (prod); SameSite=Lax`. Tuyệt đối không trả token ra JSON body để frontend tự lưu `localStorage`.
- **Refresh token rotation:** Lưu bản băm (`SHA-256`) của refresh token trong bảng `refresh_tokens`; thu hồi token cũ khi xoay vòng hoặc logout.
- **Password hashing:** `argon2` (ưu tiên) hoặc `bcrypt` (cost >= 12).
- **Personal-first guard:** Biến môi trường `APP_REGISTRATION_ENABLED` (`true` lần đầu tạo tài khoản cá nhân, đổi về `false` ngay sau đó; trả `403` cho `/auth/register` khi tắt).
- **Ownership check:** Mọi truy vấn đọc/sửa/xóa bản ghi có `user_id` bắt buộc lọc theo `req.user.id`. Không bao giờ lấy `userId` từ body/query/header.
- **Rate limiting:** Áp dụng `@nestjs/throttler` cho `/auth/*` và các endpoint nhạy cảm.
- **Secrets:** Toàn bộ bí mật nằm trong `.env` (gitignored), cung cấp `.env.example` chỉ chứa placeholder.

## 5. Audit Logging

- Mọi thao tác tạo/sửa/xóa mềm/điều chỉnh số dư trên các thực thể tài chính quan trọng (`finance_transactions`, `financial_accounts`, `assets`, `liabilities`, `trades`, `risk_rules`, `investment_transactions`) phải ghi vào bảng `audit_logs` (immutable — chỉ `INSERT`, không `UPDATE`/`DELETE`).
- Lưu `before_state` và `after_state` dưới dạng `JSONB` (đã loại bỏ thông tin nhạy cảm như password hash, token, số tài khoản đầy đủ).
- Hỗ trợ soft delete (`deleted_at TIMESTAMPTZ`) đối với giao dịch/tài khoản có lịch sử thay vì xóa cứng (`DELETE`).

## 6. Nguyên tắc UX/UI cơ bản

- Desktop-first nhưng responsive tốt trên mobile.
- Dark & Light theme.
- **Không dùng duy nhất màu sắc để biểu thị rủi ro/lãi-lỗ** — luôn kèm nhãn text hoặc biểu tượng (`+` / `-`, `▲` / `▼`, `Vượt giới hạn`).
- Mọi biểu đồ Recharts cần có lựa chọn xem **dạng bảng (Table toggle)** để đảm bảo khả năng đọc chính xác và accessibility.
- Mọi con số tổng trên Dashboard phải drill-down được về danh sách bản ghi gốc.
