---
name: session-handoff
description: Quy trình bàn giao cuối phiên làm việc để giữ context liền mạch cho session mới, tránh trôi yêu cầu hoặc làm trùng/sai lệch logic trong dự án MyWealth.
---

# Skill: Session Handoff (MyWealth)

Sử dụng skill này trước khi kết thúc một session hoặc khi ngữ cảnh hội thoại sắp dài.

## Các bước thực hiện

1. **Rà soát thay đổi thực tế:**
   - Liệt kê ngắn gọn các file/module đã tạo hoặc sửa trong session (hoặc dùng `git status` / `git diff --stat` nếu đã khởi tạo git).
2. **Ghi nhận kết quả kiểm thử trung thực:**
   - Phân tách rõ:
     - **Đã chạy & Pass:** lệnh + kết quả tóm tắt.
     - **Đang lỗi:** nguyên nhân ngắn gọn + vị trí file/dòng.
     - **Chưa chạy:** lý do (vd: chưa bật Docker PostgreSQL).
3. **Ghi lại quyết định mới (nếu có):**
   - Mọi quyết định về kiến trúc, schema, công thức tính toán hoặc UX mới chốt với người dùng phải được ghi vào `docs/decisions/ADR-*.md` (hoặc tóm tắt trong `SESSION-LOG.md` và nhắc tạo ADR).
4. **Cập nhật `docs/SESSION-LOG.md`:**
   - Cập nhật mục **Trạng thái hiện tại** ở đầu file (đang ở Chặng mấy, Vertical Slice nào).
   - Thêm một mục nhật ký mới theo định dạng:
     - Ngày & tiêu đề session
     - Đã hoàn thành
     - Chưa hoàn thành / Vấn đề mở
     - Trạng thái kiểm thử
     - **Bước tiếp theo chính xác** (đủ cụ thể để session sau bắt tay làm ngay không cần đoán).
5. **Báo cáo ngắn cho người dùng:**
   - Xác nhận đã cập nhật `docs/SESSION-LOG.md` và nhắc dùng `.agents/prompts/01-start-session.md` khi mở session mới.
