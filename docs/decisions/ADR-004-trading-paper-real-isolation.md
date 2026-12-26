# ADR-004: Cô lập `PAPER` vs `REAL` & Quy trình Trading 4 Bước

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-25

## Bối cảnh
Người dùng muốn sử dụng MyWealth vừa để quản lý tài chính cá nhân, vừa để **theo dõi và học Trading** an toàn. Nếu chỉ có một nhật ký ghi chép đơn thuần hoặc trộn chung lệnh tập luyện với tiền thật, việc học sẽ kém hiệu quả và làm sai lệch số liệu tài sản thực.

## Quyết định
1. Mọi bản ghi trong `trades` bắt buộc có `mode`: `PAPER` hoặc `REAL`.
2. **Cô lập tuyệt đối:**
   - `PAPER` phục vụ học tập và kiểm chứng chiến lược; không liên kết trừ tiền vào `financial_accounts` và không ảnh hưởng `Net Worth`.
   - `GET /trading/trades` và `GET /trading/analytics` bắt buộc nhận tham số `mode` đơn lẻ (mặc định không cộng dồn `PAPER` + `REAL` vào cùng một P&L).
3. Triển khai quy trình Trading 4 bước khép kín:
   - Pre-Trade Checklist & `Position Size Calculator`
   - Trading Journal (`PAPER` / `REAL`)
   - Post-Trade Review & `Mistake Tagging`
   - `Trading Playbook & Knowledge Base` (Markdown liên kết trực tiếp với strategies & trades) — thay cho hệ thống LMS nặng nề ở MVP.

## Hệ quả
- Tối ưu trải nghiệm học Trading từ dữ liệu thật của chính mình mà không rủi ro mất vốn hoặc làm bẩn dữ liệu tài chính cá nhân.
- Rút ngắn 1–2 tuần thời gian xây dựng so với làm LMS đầy đủ ngay ở MVP.
