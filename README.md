# MyWealth

**Ứng dụng web quản lý tài chính cá nhân kết hợp quy trình theo dõi & học Trading an toàn.**

- **Phiên bản tài liệu:** v1.1 (Phase 0 — Ready for Implementation)
- **Ngày cập nhật:** 2026-12-25
- **Định hướng:** Personal-first, SaaS-ready
- **Nguyên tắc cốt lõi:** Bảo toàn vốn, minh bạch giả định tính toán, tách bạch dòng tiền (3 vùng vốn), học Trading bằng kỷ luật và dữ liệu thực tế.

---

## Lộ trình 3 Chặng

| Chặng | Trọng tâm | Nội dung chính |
| :--- | :--- | :--- |
| **Chặng 1** | **Core Wealth & Cash Flow** | Khởi tạo monorepo + Docker Compose, Auth (HttpOnly cookie), Tài khoản theo 3 vùng vốn, Danh mục, Thu/Chi/Chuyển khoản nội bộ, Ngân sách, Tài sản thủ công & Nợ, Dashboard `Net Worth` & `3-Bucket Allocation` |
| **Chặng 2** | **Trading Workflow & Risk Guardrails** | Quy trình Trading 4 bước: (1) Pre-Trade Checklist & `Position Size Calculator`, (2) Trading Journal tách biệt `PAPER` / `REAL`, (3) Post-Trade Review & Mistake Tagging, (4) Trading Playbook (Markdown liên kết lệnh) + Risk Center |
| **Chặng 3** | **Long-Term Investing & Reporting** | Danh mục đầu tư dài hạn (`portfolios`, `instruments`, `holdings`), giá vốn bình quân gia quyền (`Weighted Average Cost`), Realized/Unrealized P&L, Mục tiêu tài chính, Import CSV (preview + chống trùng), Báo cáo tháng/năm |

---

## Tech Stack đã chốt

| Tầng | Công nghệ | Vai trò |
| :--- | :--- | :--- |
| **Monorepo** | `pnpm` workspace | Quản lý `frontend/`, `backend/`, `packages/shared/` |
| **Frontend** | React + TypeScript + Vite + Tailwind CSS + shadcn/ui + Recharts | Web UI (responsive desktop/mobile, dark/light theme) |
| **Backend** | NestJS + TypeScript + Modular Monolith | REST API `/api/v1`, business logic, auth & authorization |
| **Database** | PostgreSQL + Prisma ORM (`NUMERIC(24, 8)` / `Prisma.Decimal`) | Lưu trữ dữ liệu tài chính chính xác cao |
| **Precision** | `decimal.js` | Bắt buộc cho mọi phép tính tiền tệ, khối lượng, tỷ giá, P&L |
| **Validation** | Zod (chia sẻ trong `packages/shared/`) | Hợp đồng dữ liệu dùng chung FE/BE |
| **Auth** | JWT trong `HttpOnly; Secure; SameSite=Lax` cookie + cờ `APP_REGISTRATION_ENABLED` | Bảo mật personal-first, sẵn sàng SaaS |
| **Triển khai** | Docker Compose | PostgreSQL + Backend + Frontend đồng nhất |

---

## Cấu trúc thư mục

```text
mywealth/
├── README.md                              # Tổng quan dự án (file này)
├── AGENTS.md                              # Context gốc — AI Agent đọc đầu tiên mỗi session
├── .agents/
│   ├── rules/
│   │   ├── 01-product-principles.md       # Nguyên tắc sản phẩm, 3 vùng vốn, non-goals, pháp lý VN
│   │   ├── 02-financial-precision.md      # Quy tắc Decimal, JSON string, Net Worth SSOT, WAC
│   │   ├── 03-architecture-conventions.md # Cấu trúc monorepo, module boundaries, API & security
│   │   └── 04-testing-and-dod.md          # Definition of Done cho mỗi vertical slice
│   ├── skills/
│   │   ├── vertical-slice/SKILL.md        # Quy trình triển khai 1 tính năng end-to-end
│   │   └── session-handoff/SKILL.md       # Quy trình bàn giao trạng thái cuối session
│   └── prompts/
│       ├── 01-start-session.md            # Prompt mẫu mở đầu session mới
│       ├── 02-implement-slice.md          # Prompt mẫu giao việc triển khai vertical slice
│       └── 03-audit-financial-logic.md    # Prompt mẫu kiểm toán công thức tài chính
└── docs/
    ├── 00-PRODUCT-PLAN-v1.1.md            # Kế hoạch sản phẩm & lộ trình 3 chặng
    ├── 01-CALCULATION-SPEC.md             # Công thức chuẩn & Golden Financial Test Fixtures
    ├── 02-DATABASE-ERD.md                 # Sơ đồ ERD (Mermaid) & schema PostgreSQL
    ├── 03-API-SPEC.md                     # Đặc tả REST API /api/v1
    ├── decisions/
    │   ├── ADR-001-tech-stack.md
    │   ├── ADR-002-net-worth-ssot.md
    │   ├── ADR-003-financial-precision-and-cost-basis.md
    │   └── ADR-004-trading-paper-real-isolation.md
    └── SESSION-LOG.md                     # Nhật ký tiến độ thực tế giữa các session
```

---

## Bắt đầu nhanh khi làm việc với AI Coding Agent

1. Mở thư mục `mywealth/` làm **active workspace** trong IDE/agent.
2. Khi mở **session mới**, sao chép nội dung [.agents/prompts/01-start-session.md](.agents/prompts/01-start-session.md) để AI nạp đúng context, rules và tiến độ từ `docs/SESSION-LOG.md`.
3. Khi giao code **một tính năng**, dùng [.agents/prompts/02-implement-slice.md](.agents/prompts/02-implement-slice.md).
4. Khi cần kiểm tra lại độ chính xác công thức tài chính hoặc quy tắc `decimal.js`, dùng [.agents/prompts/03-audit-financial-logic.md](.agents/prompts/03-audit-financial-logic.md).
5. Trước khi kết thúc session, yêu cầu AI chạy quy trình trong `.agents/skills/session-handoff/SKILL.md` để cập nhật `docs/SESSION-LOG.md`.

---

## Trạng thái hiện tại

- **Phase 0 (Tài liệu & Governance):** Hoàn thành.
- **Tiếp theo:** Chặng 1 — Vertical Slice 1: Khởi tạo `pnpm` monorepo + Docker Compose + Auth (`HttpOnly` cookie, `APP_REGISTRATION_ENABLED`). Xem chi tiết tại `docs/SESSION-LOG.md`.
