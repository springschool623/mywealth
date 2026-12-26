# Hướng dẫn sử dụng MyWealth (Personal-First Mode)

Chào mừng bạn đến với **MyWealth** — ứng dụng web **dùng cá nhân (1 người dùng)** giúp quản lý tài chính cá nhân, theo dõi tài sản ròng (`Net Worth`) trung thực và rèn luyện kỷ luật giao dịch Trading an toàn.

> **Lưu ý quan trọng:** MyWealth là công cụ **ghi chép, học tập và phân tích dữ liệu do chính bạn nhập**. Ứng dụng không đặt lệnh tự động, không giữ tiền, không đưa ra khuyến nghị mua/bán cá nhân hóa và không đảm bảo lợi nhuận.

---

## 1. Bốn nguyên tắc cốt lõi cần nhớ

1. **Tách bạch 3 vùng vốn (`capital_bucket`):** Mọi tài khoản tiền/ngân hàng bắt buộc thuộc đúng 1 trong 3 vùng:
   - **`EMERGENCY_SPENDING` (Quỹ khẩn cấp & Chi tiêu thiết yếu):** Không bao giờ dùng cho Trading hay đầu tư rủi ro.
   - **`LONG_TERM_INVESTMENT` (Đầu tư dài hạn):** Vốn tích lũy dài hạn, tách biệt với ngắn hạn.
   - **`TRADING` (Vốn học Trading):** Chỉ chấp nhận rủi ro trong giới hạn bạn tự đặt ở `Risk Center`.
2. **Net Worth SSOT (chống đếm trùng tuyệt đối):**
   - **Tiền mặt / Ngân hàng** chỉ nhập ở **`/accounts`** (không nhập lại vào `/assets`).
   - **Chứng khoán / ETF / Quỹ / Crypto dài hạn** chỉ theo dõi ở **`/investments`** (hệ thống tự cộng vào `Net Worth`).
   - **Tài sản thủ công (`/assets`)** chỉ dùng cho tài sản ngoài danh mục (bất động sản, vàng vật chất, tài sản khác).
   - **Lệnh Trading (`/trading`)** không tự cộng chồng vào `Net Worth` nếu vốn đã nằm trong tài khoản vùng `TRADING`.
3. **Cô lập tuyệt đối `PAPER` và `REAL`:**
   - Lệnh `PAPER` (tiền ảo học tập) có đầy đủ thống kê Win Rate, Profit Factor, Expectancy, Drawdown, Mistake Tags nhưng **không bao giờ** ảnh hưởng `Net Worth` thật, số dư tài khoản hay dòng tiền thực.
4. **Độ chính xác tài chính:** Mọi phép tính tiền tệ, tỷ giá, giá vốn và P&L đều dùng số thập phân chính xác (`decimal.js` / `NUMERIC(24, 8)`). Nếu thiếu tỷ giá quy đổi FX, hệ thống sẽ cảnh báo **`MISSING_FX_RATE`** thay vì tự gán tỷ giá `= 1`.

---

## 2. Cách khởi chạy & Đăng nhập

### Các cổng mặc định

| Dịch vụ | Địa chỉ | Ghi chú |
| --- | --- | --- |
| PostgreSQL (Docker) | `localhost:5433` | Tách biệt khỏi PostgreSQL Windows cổng `5432` |
| Backend API (NestJS) | `http://localhost:3000/api/v1` | Xác thực bằng `HttpOnly` cookie |
| Frontend (React/Nginx) | `http://localhost:5173` | Điểm truy cập chính trên trình duyệt |

### Cách 1 — Chạy bằng Docker (khuyến nghị hàng ngày)

Đảm bảo Docker Desktop đang bật và không có tiến trình thủ công chiếm cổng `3000`/`5173`, sau đó chạy tại thư mục gốc repo:

```powershell
docker compose up -d
```

Sau khi lên đủ `mywealth-postgres`, `mywealth-backend`, `mywealth-frontend`, mở **`http://localhost:5173`**.

### Cách 2 — Chạy dev thủ công

```powershell
docker compose up -d postgres
pnpm prisma:generate
pnpm dev:backend
```

Mở thêm một terminal khác:

```powershell
pnpm dev:frontend
```

### Lưu ý đăng nhập & khóa đăng ký

- Ở chế độ **Personal-First**, biến môi trường `APP_REGISTRATION_ENABLED=false` đang **khóa đăng ký tài khoản mới** để chỉ mình bạn sử dụng.
- Nếu cần tạo thêm tài khoản (ví dụ reset lại từ đầu), tạm đổi `APP_REGISTRATION_ENABLED=true` trong `.env` (và `backend/.env`), đăng ký xong đổi lại `false`.
- Phiên đăng nhập được lưu bằng `HttpOnly` cookie (tự xoay vòng refresh token), **không** lưu token trên `localStorage`/`sessionStorage`.

---

## 3. Bắt đầu nhanh trong 10 phút (5 bước)

### Bước 1 — Kiểm tra Cài đặt (`/settings`)
- Chọn **Tiền tệ báo cáo** mặc định (`VND`), **Múi giờ** (`Asia/Ho_Chi_Minh`), **Ngôn ngữ** và **Giao diện sáng/tối**.
- Mọi thay đổi được ghi vào lịch sử `audit_logs`.

### Bước 2 — Tạo Tài khoản theo 3 vùng vốn (`/accounts`)
- Tạo ít nhất 3 tài khoản (ví dụ: *Vietcombank Chi tiêu* → `EMERGENCY_SPENDING`, *Tài khoản Tích lũy* → `LONG_TERM_INVESTMENT`, *Tài khoản Trading* → `TRADING`).
- Hỗ trợ nhập số tiền tắt kiểu Việt Nam: `50k` = 50.000, `2.5tr` = 2.500.000, `1ty` = 1.000.000.000.
- Khi số dư thực tế lệch với app, dùng nút **Đối soát (Reconcile)** — hệ thống tự sinh giao dịch `ADJUSTMENT` và lưu `audit_logs` (không sửa tay `opening_balance`).

### Bước 3 — Ghi Giao dịch, Chuyển khoản & Ngân sách (`/transactions`, `/budgets`, `/categories`)
- **`/categories`:** Hệ thống tự tạo sẵn 10 danh mục mặc định tiếng Việt; bạn có thể tạo thêm danh mục cha/con.
- **`/transactions`:** Ghi nhanh bằng 3 tab:
  - **Chi tiêu (`EXPENSE`)** & **Thu nhập (`INCOME`)**.
  - **Chuyển khoản nội bộ (`TRANSFER`):** Tự động tạo cặp 2 bút toán (`TRANSFER_OUT` + `TRANSFER_IN`). Gốc chuyển khoản **không** làm méo tổng Thu/Chi; khi xóa sẽ tự xóa mềm **cả 2 bút toán**.
- **`/budgets`:** Chọn tháng (`YYYY-MM`) để đặt hạn mức chi tiêu theo danh mục; chi tiêu danh mục con tự động cộng dồn lên danh mục cha.

### Bước 4 — Nhập Tài sản thủ công, Nợ & Tỷ giá FX (`/assets`)
Gồm 4 tab:
1. **Tài sản thủ công (`MANUAL`):** Nhập vàng vật chất, bất động sản, tài sản khác (cố tình chặn `CASH`/`BANK` để chống đếm trùng). Có thể cập nhật lịch sử định giá mới bất kỳ lúc nào.
2. **Nợ phải trả:** Dư nợ thẻ tín dụng, khoản vay...
3. **Tỷ giá FX:** Nhập tỷ giá cá nhân (`MANUAL`) — luôn được ưu tiên hơn tỷ giá hệ thống.
4. **Lịch sử Audit:** Xem lại 50 thay đổi quan trọng gần nhất (`audit_logs`).

### Bước 5 — Theo dõi Tổng quan & Báo cáo (`/`, `/reports`)
- **`/` (Dashboard Net Worth SSOT):** Xem công thức tổng hợp `Net Worth = Tiền mặt + Đầu tư WAC + Tài sản thủ công − Nợ`, tỷ trọng 3 vùng vốn, dòng tiền tháng, **`Emergency Fund Months`** (số tháng chi tiêu dự phòng), biểu đồ lịch sử 6 tháng (có nút chuyển **Biểu đồ / Bảng**) và nút xuất **CSV / JSON**.
- **`/reports`:** 3 biểu đồ tương tác (*Thu vs Chi*, *Cơ cấu chi tiêu theo danh mục*, *Phân bổ 3 vùng vốn thực tế*) kèm nút chuyển **Biểu đồ / Bảng số liệu**.

---

## 4. Quy trình Trading kỷ luật 4 bước

1. **Bước 1 — Thiết lập giới hạn tại Risk Center (`/risk`):**
   - Các ngưỡng mặc định (`0.5%` rủi ro/lệnh, `10%` vốn Trading, tối đa `3` lệnh thua liên tiếp) chỉ là **ví dụ học tập** — hãy tự chỉnh theo mức chịu đựng rủi ro của bạn.
   - Khi có cảnh báo mở, đọc kỹ lý do rồi bấm xác nhận (Acknowledge).
2. **Bước 2 — Tính khối lượng an toàn (`Position Size Calculator` trong `/trading`):**
   - Nhập vốn, `% rủi ro tối đa/lệnh`, `Entry`, `Stop Loss`, `Take Profit`.
   - Khối lượng tối đa luôn làm tròn **xuống (`ROUND_DOWN`)** để không bao giờ vượt rủi ro cho phép.
3. **Bước 3 — Ghi Nhật ký & Đánh giá sau lệnh (`/trading`):**
   - **Luôn chọn rõ bộ lọc `PAPER` (tiền ảo) hoặc `REAL` (tiền thật)** trước khi xem số liệu hoặc nhập lệnh.
   - Hoàn tất `Pre-Trade Checklist` khi mở lệnh, ghi đầy đủ **phí giao dịch** khi đóng lệnh (`Net P&L` luôn đã trừ phí).
   - Mở phần **Post-Trade Review** để đánh giá `followed_plan`, cảm xúc, bài học và gắn **Mistake Tags** (*FOMO, Vào sớm, Dời Stop Loss, Chốt non, Overtrading, Sai setup*).
   - Xem tab **Analytics** để biết *lỗi nào đang gây lỗ ròng nhiều nhất* và so sánh hiệu suất giữa *tuân thủ kế hoạch* vs *phá luật*.
4. **Bước 4 — Sổ tay chiến lược Playbook (`/playbook`):**
   - Viết ghi chú kiến thức và setup chuẩn bằng Markdown, gắn tags và liên kết trực tiếp với các lệnh giao dịch để ôn tập lại từ dữ liệu thật của chính bạn.

---

## 5. Các công cụ mở rộng đang bật

- **Đầu tư dài hạn WAC (`/investments`):** Tạo danh mục, thêm mã (`STOCK`, `ETF`, `MUTUAL_FUND`, `CRYPTO`), ghi lệnh `BUY` / `SELL` / `DIVIDEND`, và cập nhật giá hàng loạt qua **Batch Price Update**. Giá vốn được tính theo **Weighted Average Cost (WAC)** và tự động tích hợp vào `Net Worth SSOT`.
- **Xu hướng thị trường & Cron đồng bộ Giá/FX (`/market`):**
  - Xem **Đánh giá mỗi ngày (Daily Digest)**, lọc mã (`VN`, `US`, `CRYPTO`, `COMMODITY`), xem biểu đồ nến/giá đóng cửa kèm `SMA5` / `SMA20` (`14`/`30`/`60` ngày, có chuyển **Biểu đồ / Bảng**).
  - Trong phần **Đồng bộ định kỳ (Cron) & Cảnh báo biến động**, bạn có thể bật lịch tự cập nhật (`15 phút` → `24 giờ`), chỉnh ngưỡng cảnh báo biến động `%`, hoặc bấm **Chạy đồng bộ Giá + FX ngay**. Tỷ giá FX hệ thống được lưu với `userId = null` nên **không ghi đè tỷ giá `MANUAL`** của bạn.
  - Mọi dữ liệu hiển thị nguồn (`YAHOO_FINANCE`, `OPEN_ER_API`, hoặc `LOCAL_FALLBACK` nếu mất mạng) và nhãn **`READ-ONLY` tham khảo học tập**.
- **Mục tiêu tài chính (`/goals`):** Tạo mục tiêu (*Quỹ khẩn cấp, Mua nhà, Học tập, Hưu trí...*) và bấm **Mô phỏng** để chạy kịch bản đóng góp, lợi suất giả định và lạm phát (luôn gắn nhãn **`GIẢ ĐỊNH / Hypothetical`**).
- **Import CSV & Rollback (`/imports`):** Dán CSV giao dịch → **Xem trước (Preview)** để phát hiện dòng trùng theo SHA-256 fingerprint → **Xác nhận (Commit)**. Nếu nhập nhầm, bấm **Hoàn tác (Rollback)** cả batch.
- **Trợ lý AI chỉ đọc (`/assistant`):**
  - Chạy **hoàn toàn cục bộ (`LOCAL_RULE_ENGINE`)**, không gửi dữ liệu ra bên ngoài.
  - Mặc định đang **TẮT** — bạn cần tự bật **Quyền riêng tư** và tick đúng nhóm dữ liệu cho phép (*Dòng tiền & Net Worth*, *Trung tâm Rủi ro*, *Nhật ký Trading*), có thể thu hồi bất kỳ lúc nào (ghi `audit_logs`).
  - Lịch sử hỏi đáp chỉ giữ trong RAM phiên làm việc hiện tại; trợ lý sẽ từ chối các câu hỏi xin khuyến nghị mua/bán.

---

## 6. Sao lưu, Xuất dữ liệu & Bật lại tính năng nâng cao

### Sao lưu & Khôi phục PostgreSQL (PowerShell)

```powershell
# Tạo file backup trong thư mục backups/
.\scripts\db-backup.ps1

# Khôi phục từ file backup cụ thể
.\scripts\db-restore.ps1 -BackupFile .\backups\mywealth-YYYYMMDD-HHMMSS.dump
```

Ngoài ra, bạn luôn có thể xuất **CSV** (tài khoản, giao dịch, tài sản, nợ) và **full JSON** trực tiếp tại trang **`/` (Dashboard)**.

### Bật lại các tính năng đang tạm đóng (Feature Flags)

Trong chế độ Personal-First, hai module nâng cao đã được **ẩn trên UI và khóa API (`404 FEATURE_DISABLED`)** nhưng vẫn giữ nguyên code & bảng DB. Khi cần bật lại, cập nhật `.env` và `backend/.env`:

| Biến môi trường | Mặc định | Tác dụng khi đặt `true` |
| --- | --- | --- |
| `APP_REGISTRATION_ENABLED` | `false` | Cho phép đăng ký tài khoản mới |
| `FEATURE_BACKTESTING_ENABLED` | `false` | Mở API `/api/v1/backtesting/*` |
| `VITE_FEATURE_BACKTESTING_ENABLED` | `false` | Hiện menu & trang `/backtesting` |
| `FEATURE_SAAS_ENABLED` | `false` | Mở API `/api/v1/saas/*` |
| `VITE_FEATURE_SAAS_ENABLED` | `false` | Hiện menu & trang `/saas` |

Sau khi đổi cờ, chạy lại:

```powershell
docker compose up -d --build backend frontend
# Thêm --profile backtesting nếu muốn bật container Python FastAPI (cổng 8001):
docker compose --profile backtesting up -d
```

---

## 7. Xử lý sự cố thường gặp (Windows)

1. **Docker `backend` báo cổng `3000` đang bị chiếm:**
   - Do terminal `pnpm dev:backend` cũ vẫn đang chạy. Nhấn `Ctrl+C` để dừng terminal đó trước khi chạy `docker compose up -d backend frontend`.
2. **Xung đột PostgreSQL trên cổng `5432`:**
   - MyWealth cố tình map PostgreSQL Docker ra cổng host **`5433`** để không đụng PostgreSQL cài sẵn trên Windows. Luôn dùng `localhost:5433` trong `DATABASE_URL`.
3. **Lỗi `EPERM` khi chạy `prisma generate`:**
   - Xảy ra khi `pnpm dev:backend` đang khóa file `query_engine-windows.dll.node`. Hãy `Ctrl+C` dừng `pnpm dev:backend` → chạy `pnpm prisma:generate` → chạy lại `pnpm dev:backend`.
4. **Cảnh báo `MISSING_FX_RATE` trên Dashboard:**
   - Bạn có tài khoản/tài sản bằng ngoại tệ (vd: `USD`) nhưng chưa có tỷ giá quy đổi. Vào **`/assets` → tab `Tỷ giá FX`** để nhập tay, hoặc vào **`/market`** bấm **Chạy đồng bộ Giá + FX ngay**.
5. **Trang `/market` hiện badge `FALLBACK`:**
   - Nhà cung cấp dữ liệu ngoài (`Yahoo Finance` / `open.er-api.com`) đang không truy cập được hoặc timeout; hệ thống tự động dùng bộ dữ liệu dự phòng cục bộ (`LOCAL_FALLBACK`) để ứng dụng vẫn chạy ổn định.

---

*Tài liệu kỹ thuật tham khảo thêm: `docs/00-PRODUCT-PLAN-v1.1.md`, `docs/01-CALCULATION-SPEC.md`, `docs/03-API-SPEC.md`, `docs/SESSION-LOG.md`.*
