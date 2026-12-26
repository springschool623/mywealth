# Rule 01 — Product Principles & Guardrails

## 1. Triết lý cốt lõi

1. **Bảo toàn vốn trước, lợi nhuận sau:** Mọi tính năng Trading và đầu tư đều phải đặt quản trị rủi ro (`Stop Loss`, `Position Size`, `Max Drawdown`, `Risk Limit`) lên trước con số lợi nhuận.
2. **Minh bạch nguồn gốc và giả định:** Mọi con số trên UI phải cho biết:
   - Ngày định giá / cập nhật gần nhất (`valuation_date` / `price_as_of`).
   - Nguồn dữ liệu: `MANUAL` (tự nhập — ước tính) hay `IMPORTED` / `CALCULATED`.
   - Công thức hoặc định nghĩa metric (tooltip/popover ngay cạnh `Profit Factor`, `Expectancy`, `R-multiple`, `Max Drawdown`, `WAC`).
3. **Phân biệt rõ sự thật, ước tính, kịch bản và ghi chú AI:**
   - Không bao giờ trình bày một giá trị định giá thủ công như thể là giá thị trường có thể thanh khoản ngay lập tức.
   - Mọi dự phóng mục tiêu tài chính phải gắn nhãn **giả định (hypothetical)** kèm các tham số đầu vào.
4. **Người dùng toàn quyền sở hữu dữ liệu:** Hỗ trợ xuất dữ liệu (CSV/JSON) sớm và giữ lịch sử thay đổi (`audit_logs`) cho dữ liệu tài chính quan trọng.

## 2. Phân tách 3 Vùng Vốn (Capital Ring-fencing)

Mọi `financial_accounts` phải thuộc đúng **1 trong 3 vùng vốn** (`capital_bucket`):

| `capital_bucket` | Ý nghĩa | Quy tắc bảo vệ |
| :--- | :--- | :--- |
| `EMERGENCY_SPENDING` | Quỹ khẩn cấp & chi tiêu thiết yếu | **Bất khả xâm phạm** đối với Trading. Không bao giờ tự động tính vào vốn khả dụng cho lệnh Trading hoặc đầu tư rủi ro. |
| `LONG_TERM_INVESTMENT` | Vốn tích lũy / đầu tư dài hạn | Theo dõi tách biệt với vốn trading ngắn hạn. |
| `TRADING` | Vốn học & thực hành Trading (`REAL`) | Chỉ được phép rủi ro theo giới hạn `risk_rules` (ví dụ gợi ý học tập: `0.25%–0.5%` / lệnh, luôn gắn nhãn là ví dụ tham khảo, không phải lời khuyên đầu tư). |

## 3. Quy tắc cô lập `PAPER` vs `REAL`

- Mọi lệnh trong `trades` bắt buộc có `mode`: `PAPER` hoặc `REAL`.
- **Chế độ `PAPER`:**
  - Dùng để học, kiểm chứng chiến lược, luyện kỷ luật `Pre-Trade Checklist` & `Post-Trade Review`.
  - Vẫn tính đầy đủ Win Rate, Profit Factor, Expectancy, Drawdown, R-multiple, và thống kê Mistake Tags.
  - **Không bao giờ** cộng/trừ vào `Net Worth`, số dư `financial_accounts`, hoặc tổng dòng tiền thực.
- **Chế độ `REAL`:**
  - Phản ánh giao dịch tiền thật của người dùng.
  - Luôn hiển thị cảnh báo nếu `planned_risk_amount` vượt quá `max_risk_per_trade_pct` đã cấu hình trong `risk_rules`.
- Trên UI, mọi màn hình Trading phải có bộ lọc rõ ràng (`REAL` / `PAPER` / không trộn chung `REAL` + `PAPER` vào một con số P&L mặc định).

## 4. Non-Goals (Không triển khai trong MVP)

- Không kết nối đặt lệnh tự động tới sàn giao dịch/công ty chứng khoán.
- Không lưu ký tiền (custody) của người dùng.
- Không tính năng margin / leverage / phái sinh phức tạp trong giai đoạn học tập.
- Không social trading, copy trading, bảng xếp hạng công khai.
- Không cam kết lợi nhuận hoặc khuyến nghị mua/bán cá nhân hóa.
- Không hệ thống tính thuế/kế toán tuân thủ chuyên sâu.
- Không phụ thuộc dữ liệu thị trường real-time (ưu tiên nhập thủ công nhanh, batch update & CSV import).

## 5. Lưu ý pháp lý Việt Nam (trước khi mở rộng SaaS công khai)

MVP chỉ phục vụ **ghi chép cá nhân, học tập và phân tích dữ liệu do chính người dùng nhập**. Nếu chuyển sang mở rộng công khai (SaaS) tại Việt Nam, phải có rà soát pháp lý chuyên môn về:
- Bảo vệ dữ liệu cá nhân.
- An ninh mạng và nghĩa vụ lưu trữ dữ liệu.
- Hoạt động tư vấn đầu tư và chứng khoán.
- Quy định đối với tài sản số / tiền mã hóa.
- Các tuyên bố tiếp thị và công bố thông tin sản phẩm tài chính.
