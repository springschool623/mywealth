# AGENTS.md — Canonical Context for MyWealth

File này là **nguồn sự thật đầu tiên** mà mọi AI Coding Agent phải đọc khi bắt đầu làm việc trên repo `mywealth`.

## 1. Sứ mệnh & Trọng tâm sản phẩm

**MyWealth** là ứng dụng web **personal-first, SaaS-ready** phục vụ hai trụ cột ngang nhau:
1. **Quản lý tài chính cá nhân:** Thu/chi, chuyển khoản nội bộ, ngân sách, tài sản, nợ phải trả, `Net Worth` đáng tin cậy, và tách bạch 3 vùng vốn (**Quỹ khẩn cấp & Chi tiêu**, **Đầu tư dài hạn**, **Vốn học Trading**).
2. **Quy trình theo dõi & học Trading an toàn:** Quy trình 4 bước khép kín (`Pre-Trade Checklist & Position Size Calculator` → `Trading Journal` tách biệt `PAPER`/`REAL` → `Post-Trade Review & Mistake Tagging` → `Trading Playbook` bằng Markdown) kết hợp **Risk Center**.

Mục tiêu sản phẩm là **bảo toàn vốn, kỷ luật và học từ dữ liệu thật** — không hứa hẹn lợi nhuận, không giao dịch tự động.

## 2. Tech Stack đã khóa (KHÔNG tự ý thay đổi)

- **Monorepo:** `pnpm` workspace (`frontend/`, `backend/`, `packages/shared/`)
- **Frontend:** React + TypeScript + Vite + Tailwind CSS + shadcn/ui + Recharts + `decimal.js`
- **Backend:** NestJS + TypeScript (Modular Monolith) + PostgreSQL + Prisma ORM (`NUMERIC(24, 8)` / `Prisma.Decimal`) + `decimal.js`
- **Shared Contract:** Zod schemas + TypeScript types + enums + money helpers trong `packages/shared/`
- **Authentication:** JWT lưu trong `HttpOnly; Secure; SameSite=Lax` cookie + biến môi trường `APP_REGISTRATION_ENABLED`
- **Deployment:** Docker Compose (`postgres`, `backend`, `frontend`)

Nếu cần đổi stack hoặc thay đổi kiến trúc lớn, phải tạo ADR mới trong `docs/decisions/` và chờ người dùng phê duyệt.

## 3. Thứ tự đọc bắt buộc khi mở session mới

1. `AGENTS.md` (file này)
2. Tất cả file trong `.agents/rules/`:
   - `01-product-principles.md`
   - `02-financial-precision.md`
   - `03-architecture-conventions.md`
   - `04-testing-and-dod.md`
3. `docs/SESSION-LOG.md` (để biết chính xác đang làm tới đâu)
4. Tài liệu chuyên môn liên quan đến task hiện tại trong `docs/`:
   - `docs/00-PRODUCT-PLAN-v1.1.md`
   - `docs/01-CALCULATION-SPEC.md`
   - `docs/02-DATABASE-ERD.md`
   - `docs/03-API-SPEC.md`
   - `docs/decisions/ADR-*.md`

## 4. Các bất biến KHÔNG ĐƯỢC VI PHẠM (Non-Negotiable Invariants)

1. **Cấm dùng JavaScript `number` cho tiền tệ, khối lượng, tỷ giá, P&L:** Luôn dùng `Prisma.Decimal` ở DB/ORM layer và `decimal.js` cho mọi phép tính ở Backend & Frontend. Mọi giá trị số học tài chính qua JSON API phải được serialize thành **JSON `string`** (ví dụ: `"1500000.00"`).
2. **Net Worth SSOT (Single Source of Truth) — Chống đếm trùng tuyệt đối:**
   - Tiền mặt/ngân hàng lấy **duy nhất** từ `financial_accounts` (không nhập lại trong `assets`).
   - Chứng khoán/quỹ/crypto dài hạn (Chặng 3) lấy **duy nhất** từ `portfolios` + `holdings_snapshots`.
   - `assets` **chỉ** chứa tài sản ngoài danh mục / định giá thủ công (bất động sản, vàng vật chất, tài sản khác).
   - `trades` (Trading Journal) **không** tự cộng chồng lên Net Worth nếu vốn đã nằm trong tài khoản `TRADING` của `financial_accounts`.
3. **Cô lập tuyệt đối `PAPER` và `REAL` trong Trading:**
   - Lệnh `PAPER` có đầy đủ thống kê hiệu suất (Win Rate, Profit Factor, Drawdown, R-multiple, Mistake Tags) nhưng **không bao giờ** ảnh hưởng đến `Net Worth` thật, số dư `financial_accounts`, hoặc dòng tiền thực.
4. **Bảo mật & phân quyền ownership:**
   - Mọi truy vấn đọc/ghi dữ liệu nghiệp vụ phải kiểm tra `user_id` lấy từ phiên đăng nhập (server-side). Tuyệt đối không tin `userId` do frontend truyền lên.
   - Không lưu JWT/refresh token hoặc API secrets trong `localStorage` / `sessionStorage`. Chỉ dùng `HttpOnly` cookie.
5. **Ranh giới sản phẩm & pháp lý:**
   - Không triển khai đặt lệnh tự động qua sàn/broker, không giữ tiền người dùng, không tính năng margin/leverage mặc định, không tuyên bố lợi nhuận chắc chắn, không đưa ra khuyến nghị mua/bán cá nhân hóa.

## 5. Quy tắc làm việc theo Vertical Slice

- Không tự suy diễn công thức tài chính hay hợp đồng API chưa có trong `docs/`. Nếu phát hiện mơ hồ hoặc mâu thuẫn, **dừng lại và hỏi người dùng** trước khi code.
- Làm **từng vertical slice nhỏ**, tuân thủ `.agents/skills/vertical-slice/SKILL.md`.
- Không sửa các module không liên quan đến slice đang làm.
- Chạy kiểm thử và báo cáo kết quả trung thực (không nói "pass" khi chưa chạy).
- Luôn cập nhật `docs/SESSION-LOG.md` trước khi kết thúc session theo `.agents/skills/session-handoff/SKILL.md`.
