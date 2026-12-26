# Hướng dẫn Deploy MyWealth 0₫ (24/7 cho Điện thoại & PC)

Kiến trúc miễn phí hoàn toàn:
- **Database:** **Neon** Free (hoặc **Supabase** Free) — PostgreSQL 0.5 GB
- **Backend:** **Render** Free (Docker `render.yaml`) — tự chạy `prisma migrate deploy` mỗi lần khởi động
- **Frontend:** **Vercel** Free (`vercel.json`) — tự proxy `/api/v1/*` cùng domain nên `HttpOnly; Secure` cookie hoạt động chuẩn trên cả iPhone Safari và Android Chrome
- **Điện thoại:** Cài như app qua **PWA (`manifest.webmanifest` + `icon.svg`)** — *Add to Home Screen*

> **Lưu ý gói Free:** Backend Render tự ngủ sau ~15 phút không dùng → lần đầu mở app trên điện thoại sẽ mất khoảng **30–50 giây** để thức dậy, sau đó thao tác mượt bình thường.

---

## Bước 1 — Đẩy code lên repo GitHub **Private**

Mở PowerShell tại thư mục `c:\Users\Admin\.gemini\antigravity\scratch\mywealth`:

```powershell
git init
git add .
git commit -m "chore: initial MyWealth personal-first deploy"
git branch -M main
# Tạo 1 repo PRIVATE trên GitHub, rồi thay <URL> bằng link repo của bạn:
git remote add origin <URL_REPO_GITHUB_PRIVATE>
git push -u origin main
```

*(File `.gitignore` đã loại sẵn `.env`, `backend/.env`, `node_modules`, `dist`, `backups/` nên bí mật local sẽ không bị đẩy lên.)*

---

## Bước 2 — Tạo PostgreSQL miễn phí trên **Neon** (hoặc **Supabase**)

1. Đăng ký tài khoản miễn phí tại `https://neon.tech` (hoặc `https://supabase.com`).
2. Tạo 1 project mới (chọn region gần Việt Nam nhất, vd: **Singapore `ap-southeast-1`**).
3. Copy chuỗi **`DATABASE_URL`** (dạng `postgresql://user:pass@host/dbname?sslmode=require`).

---

## Bước 3 — Deploy Backend trên **Render** (`render.yaml`)

1. Đăng nhập `https://render.com` bằng tài khoản GitHub.
2. Chọn **New → Blueprint** → chọn repo GitHub `mywealth` (Render tự đọc [render.yaml](../render.yaml)).
3. Điền 2 biến môi trường bắt buộc:
   - `DATABASE_URL`: dán chuỗi PostgreSQL ở Bước 2.
   - `CORS_ORIGIN`: tạm điền `https://mywealth.vercel.app` (Bước 4 có link chính xác thì cập nhật lại).
4. Bấm **Apply** → chờ build Docker xong (~3–5 phút). Container tự chạy `./node_modules/.bin/prisma migrate deploy` để tạo đủ **39 bảng**.
5. Lưu lại URL Backend (ví dụ: `https://mywealth-backend-xxxx.onrender.com`).

---

## Bước 4 — Deploy Frontend trên **Vercel** (`vercel.json`) & cài lên Điện thoại

1. Mở file [vercel.json](../vercel.json), thay `REPLACE_WITH_YOUR_RENDER_BACKEND.onrender.com` bằng URL Backend Render của bạn ở Bước 3, rồi `git commit` & `git push`.
2. Đăng nhập `https://vercel.com` bằng tài khoản GitHub → **Add New Project** → chọn repo `mywealth` (Vercel tự đọc `vercel.json`).
3. Bấm **Deploy** → lấy URL Frontend (ví dụ: `https://mywealth-xxxx.vercel.app`).
4. Quay lại Render → **Environment** → cập nhật `CORS_ORIGIN` đúng bằng URL Frontend Vercel.
5. Mở URL Frontend Vercel trên điện thoại → **Đăng ký tài khoản duy nhất của bạn**.
6. **Khóa đăng ký ngay sau khi tạo xong:** vào Render → **Environment** → đổi `APP_REGISTRATION_ENABLED` từ `true` sang **`false`** → Save & Redeploy.
7. **Cài như App trên điện thoại:**
   - **iPhone (Safari):** bấm nút **Chia sẻ (Share)** → **Thêm vào MH chính (Add to Home Screen)**.
   - **Android (Chrome):** bấm menu **⋮** → **Cài đặt ứng dụng / Thêm vào màn hình chính**.

---

## Cách chuyển dữ liệu cũ từ máy nhà lên Cloud (tùy chọn)

Nếu bạn đã có dữ liệu trên `mywealth-postgres` ở PC (`localhost:5433`):

```powershell
# 1. Backup từ Docker local
.\scripts\db-backup.ps1

# 2. Restore lên Neon/Supabase (thay chuỗi kết nối cloud):
pg_restore --no-owner --no-acl --clean --if-exists -d "<DATABASE_URL_CLOUD>" .\backups\mywealth-YYYYMMDD-HHMMSS.dump
```
