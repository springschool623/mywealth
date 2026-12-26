# ADR-005 — Service Python FastAPI cho Backtesting định lượng

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-26
- **Phạm vi:** Post-MVP 3 (`services/backtesting/`, `backend/src/modules/backtesting/`, `frontend/src/features/backtesting/`)

## Bối cảnh

MyWealth sử dụng NestJS + PostgreSQL + `decimal.js` cho nghiệp vụ tài chính và giao dịch. Khi mở rộng sang kiểm thử chiến lược định lượng (`SMA_CROSSOVER`, `MEAN_REVERSION`), việc tách một service Python độc lập (`FastAPI`) giúp:
- Cô lập tính toán mô phỏng định lượng khỏi event loop của backend nghiệp vụ chính.
- Tận dụng hệ sinh thái Python khi cần bổ sung phân tích định lượng sâu hơn trong tương lai.
- Vẫn tuân thủ tuyệt đối bất biến số học (`decimal.Decimal` — không dùng `float` cho tiền tệ, khối lượng, phí, trượt giá, P&L).

## Quyết định

1. Khởi tạo sidecar **stateless** bằng **Python 3.12 + FastAPI** tại `services/backtesting/` (cổng nội bộ `8001`).
   - Không kết nối trực tiếp PostgreSQL; NestJS `BacktestingModule` chịu trách nhiệm xác thực JWT, kiểm tra quyền sở hữu (`user_id`), đọc nến OHLCV từ `MarketService`, gọi sang Python, lưu kết quả vào `backtest_runs`, và ghi `audit_logs`.
   - Toàn bộ phép tính trong `app/engine.py` sử dụng `decimal.Decimal` với làm tròn `ROUND_DOWN` cho khối lượng vị thế (không bao giờ vượt vốn khả dụng).
   - Mọi giá trị số học qua JSON API đều serialize dưới dạng **JSON `string`**.
2. **Cơ chế dự phòng an toàn (`TS_FALLBACK`):**
   - Nếu `services/backtesting` không khả dụng hoặc timeout (> 5s), NestJS tự động chạy bản gương thuần `decimal.js` (`backtesting.fallback.ts`) và gắn nhãn rõ `engineSource: 'TS_FALLBACK'` thay vì làm gián đoạn trải nghiệm người dùng.
3. **Ranh giới sản phẩm:**
   - Mọi kết quả backtesting luôn gắn nhãn **`HYPOTHETICAL` (GIẢ ĐỊNH LỊCH SỬ)** và disclaimer: hiệu suất quá khứ không đảm bảo kết quả tương lai, không phải khuyến nghị mua/bán cá nhân hóa.

## Hệ quả

- **Ưu điểm:** Dễ kiểm thử độc lập bằng `pytest`, dễ đóng gói Docker (`docker compose build backtesting`), không ảnh hưởng độ ổn định của `Net Worth SSOT` hay `PAPER`/`REAL`.
- **Chi phí:** Thêm 1 container Docker nhẹ (`python:3.12-slim`) khi chạy full stack; có fallback `TS_FALLBACK` khi dev local không bật container Python.
