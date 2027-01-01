# ADR-006: Ứng dụng Android (Capacitor) & Nâng cấp PWA

- **Trạng thái:** Accepted (người dùng đã phê duyệt)
- **Ngày:** 2027-01-02
- **Liên quan:** `ADR-001-tech-stack.md`, `AGENTS.md`

## 1. Bối cảnh

Người dùng muốn có một ứng dụng cài trực tiếp trên điện thoại Android (`.apk`) để sử dụng MyWealth tiện lợi hằng ngày, đồng thời vẫn dùng bản web trên PC và giữ nguyên các bất biến bảo mật/độ chính xác tài chính của dự án.

## 2. Quyết định

1. **Đóng gói app Android bằng Capacitor** (`appId: vn.mywealth.app`, `appName: MyWealth`) trỏ WebView về bản production HTTPS hiện hữu (`https://mywealth-taupe.vercel.app`) — nơi đã có rewrite proxy cùng origin `/api/v1/:path*` → Render backend.
2. **Hoàn thiện PWA đầy đủ** (bộ icon PNG 192×192, 512×512, maskable 512×512, Apple touch icon 180×180, manifest chuẩn và `sw.js` **không bao giờ** intercept/cache `/api/` hoặc request ghi).
3. **Bổ sung cầu nối UX native tối thiểu** (`@capacitor/app`, `@capacitor/status-bar`): đồng bộ màu thanh trạng thái `#0f172a` và xử lý nút Back vật lý của Android (quay lại lịch sử web trước khi thoát app).
4. **Đóng gói file APK tái lập được qua Docker** (`frontend/Dockerfile.android`), xuất ra `releases/MyWealth-android.apk` (đã thêm vào `.gitignore` để không commit binary vào Git).

## 3. Lý do lựa chọn

- **Giữ nguyên 100% bất biến bảo mật `HttpOnly` cookie:** Vì WebView tải cùng origin `https://mywealth-taupe.vercel.app` và `/api/v1/*` được Vercel proxy cùng origin, cookie `HttpOnly; SameSite=Lax; Secure` hoạt động ổn định mà không cần chuyển sang token trong `localStorage`/`sessionStorage`.
- **Giữ nguyên 100% độ chính xác `decimal.js` & Zod shared contract:** Dùng chung duy nhất codebase `frontend/` và `@mywealth/shared`.
- **Cập nhật giao diện tức thì (OTA qua Vercel):** Mỗi lần `git push origin main`, app Android tự nhận giao diện và tính năng mới mà không cần cài lại `.apk` (chỉ build lại `.apk` khi thay đổi cấu hình/plugin native).
- **Không phụ thuộc cài JDK / Android Studio nặng trên máy cá nhân:** Build APK sạch trong container Docker.

## 4. Hệ quả & Ràng buộc

- App cần kết nối mạng để tải và thao tác dữ liệu (offline chỉ hiển thị trang thông báo tiếng Việt thân thiện, **không** cache dữ liệu tài chính nhạy cảm).
- Chỉ cho phép điều hướng HTTPS (`cleartext: false`, `allowNavigation` giới hạn domain Vercel).
- Bản `app-debug.apk` phù hợp cài cá nhân trực tiếp lên thiết bị Android; nếu sau này phát hành công khai lên Google Play cần ký keystore release riêng (`assembleRelease`).
