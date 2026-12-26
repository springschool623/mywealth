# ADR-001: Lựa chọn Tech Stack — NestJS + React/Vite + PostgreSQL + Prisma

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-25

## Bối cảnh
Tài liệu v1.0 ban đầu đề xuất Java Spring Boot + React/Vite + PostgreSQL. Dự án ở giai đoạn đầu là **personal-first** (1 người phát triển cùng AI coding agent) nhưng vẫn muốn giữ kiến trúc **Modular Monolith, SaaS-ready**, dễ mở rộng và dễ kết nối service Python backtesting sau này.

## Các phương án cân nhắc
1. **Java Spring Boot + React/Vite:** `BigDecimal` mạnh mặc định, kiến trúc enterprise chặt, nhưng boilerplate nhiều hơn ~30–40% và JVM tốn RAM hơn khi tự host cá nhân.
2. **NestJS + React/Vite + PostgreSQL + Prisma (`decimal.js`):** Giữ nguyên mô hình Modular Monolith, DI, Guards, REST `/api/v1` tách biệt rõ; cùng ngôn ngữ TypeScript nên chia sẻ trực tiếp Zod schemas/types trong `packages/shared/`; nhẹ RAM; chỉ cần khóa chặt quy tắc `decimal.js` bằng rule + unit tests.
3. **Next.js Full-stack:** Triển khai nhanh nhất nhưng dễ trộn logic UI với nghiệp vụ tài chính và cần tách lại API nếu sau này làm mobile app hoặc nối service khác.

## Quyết định
Chọn **Phương án 2: `pnpm` monorepo gồm NestJS + React (Vite) + PostgreSQL + Prisma + `decimal.js` + `packages/shared/` (Zod)**.

## Hệ quả & Biện pháp kiểm soát rủi ro
- **Ưu điểm:** Tăng tốc phát triển với AI agent, 1 ngôn ngữ xuyên suốt FE/BE, hợp đồng dữ liệu đồng bộ bằng Zod, nhẹ chi phí tự host, sẵn sàng SaaS.
- **Rủi ro & Kiểm soát:** JS `number` có sai số dấu phẩy động → **bắt buộc** tuân thủ `.agents/rules/02-financial-precision.md` (dùng `Prisma.Decimal` + `decimal.js` + JSON `string` + Golden Financial Test Fixtures).
