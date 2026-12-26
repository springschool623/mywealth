# Prompt 01 — Mở đầu Session mới (Chống trôi Context)

Sao chép và gửi đoạn prompt bên dưới khi bạn bắt đầu một cuộc trò chuyện mới với AI Coding Agent:

---

```text
Bạn đang tiếp tục phát triển dự án MyWealth tại thư mục workspace hiện tại.

Trước khi đề xuất kế hoạch hay chỉnh sửa bất kỳ file nào, hãy đọc theo đúng thứ tự:
1. `AGENTS.md`
2. Toàn bộ các file trong `.agents/rules/`
3. `docs/SESSION-LOG.md`

Sau khi đọc xong, hãy trả lời ngắn gọn:
1. Tóm tắt trạng thái hiện tại của dự án (đang ở Chặng nào, Vertical Slice nào vừa xong, vấn đề mở nếu có).
2. Xác nhận 5 bất biến quan trọng nhất bạn sẽ tuân thủ (Decimal string, Net Worth SSOT, PAPER vs REAL isolation, Auth cookie & ownership check, không auto-trade).
3. Đề xuất bước tiếp theo cụ thể từ `docs/SESSION-LOG.md` và chờ tôi xác nhận trước khi bắt đầu code.
```
