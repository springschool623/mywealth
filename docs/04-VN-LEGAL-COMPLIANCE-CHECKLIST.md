# Checklist Pháp lý & Tuân thủ Việt Nam (Trước khi mở SaaS công khai)

> **Lưu ý:** Tài liệu này là **danh mục rà soát kỹ thuật & vận hành nội bộ** phục vụ chuẩn bị mở rộng SaaS từ bản personal-first MVP. Đây **không phải tư vấn pháp lý chính thức** — trước khi cung cấp dịch vụ thu phí hoặc mở công khai tại Việt Nam, bắt buộc tham vấn luật sư chuyên ngành.

---

## 1. Bảo vệ dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP)

- [x] Tách bạch quyền truy cập theo `user_id` phía server trên mọi truy vấn.
- [x] Cổng đồng ý rõ ràng (opt-in) và nút thu hồi quyền đối với Trợ lý AI (`ai_assistant_consents`), ghi `audit_logs`.
- [x] Cho phép người dùng tự xuất toàn bộ dữ liệu (JSON/CSV) qua `/exports/*`.
- [ ] Soạn & công bố **Chính sách bảo vệ dữ liệu cá nhân** song ngữ VI/EN trước khi mở đăng ký công khai.
- [ ] Hoàn thiện quy trình xóa tài khoản vĩnh viễn (right to erasure) kèm thời hạn lưu trữ sao lưu.
- [ ] Lập hồ sơ đánh giá tác động xử lý dữ liệu cá nhân (DPIA) nộp cơ quan có thẩm quyền khi vận hành SaaS chính thức.

## 2. An ninh mạng & Lưu trữ dữ liệu (Luật An ninh mạng 2018 & NĐ 53/2022/NĐ-CP)

- [x] Mật khẩu hash bằng `bcryptjs` (cost 12); JWT chỉ lưu `HttpOnly; SameSite=Lax; Secure(prod)` cookie.
- [x] Refresh token lưu dạng băm SHA-256 kèm rotation và phát hiện tái sử dụng.
- [x] Rate limiting (`@Throttle`) và `audit_logs` bất biến cho các thay đổi tài chính/bảo mật quan trọng.
- [ ] Rà soát yêu cầu đặt máy chủ/lưu trữ dữ liệu người dùng tại Việt Nam theo quy mô người dùng.
- [ ] Bật HTTPS/TLS production, WAF, quản lý secret (KMS/Vault), và kiểm tra bảo mật định kỳ (pentest).

## 3. Luật Chứng khoán 2019 & Ranh giới tư vấn đầu tư

- [x] Không đặt lệnh tự động qua công ty chứng khoán/sàn giao dịch.
- [x] Không lưu ký tiền/tài sản người dùng.
- [x] Không đưa ra khuyến nghị mua/bán cá nhân hóa (Trợ lý AI từ chối rõ câu hỏi chọn mã/mua bán).
- [x] Mọi dữ liệu thị trường, Daily Digest và Backtesting đều gắn nhãn tham khảo học tập / **`HYPOTHETICAL`**.
- [ ] Tham vấn pháp lý về điều khoản sử dụng để khẳng định sản phẩm là **công cụ ghi chép cá nhân & học tập**, không phải dịch vụ tư vấn đầu tư chứng khoán có giấy phép.

## 4. Khung pháp lý tài sản số / tiền mã hóa

- [x] Không cung cấp sàn giao dịch, ví lưu ký hay dịch vụ trung gian chuyển đổi tiền mã hóa.
- [x] Dữ liệu Crypto (`BTC-USD`, v.v.) chỉ là theo dõi giá tham khảo Read-Only hoặc ghi chép danh mục thủ công của chính người dùng.
- [ ] Rà soát cập nhật quy định mới nhất của Việt Nam về tài sản số trước khi hiển thị bất kỳ tính năng liên quan đến thuế hay định danh ví.

## 5. Công bố rủi ro, Điều khoản & Thanh toán SaaS

- [x] Các gói SaaS hiện tại (`FREE`, `PRO`, `TEAM`) chạy chế độ **`SANDBOX / DEMO`** — **chưa thu tiền thật**.
- [x] Bảng giá, giới hạn quota và tính năng minh bạch trên UI (`/saas`).
- [ ] Thiết lập pháp nhân doanh nghiệp, hóa đơn điện tử, chính sách hoàn tiền & hợp đồng cổng thanh toán hợp pháp tại Việt Nam trước khi bật thu phí thật.
- [ ] Bổ sung tuyên bố miễn trừ trách nhiệm rõ ràng trong quy trình đăng ký (`Terms of Service` & `Risk Disclosure`).
