# Hướng dẫn Push lên GitHub & Deploy Online trên Vercel + Turso SQLite

Dự án đã được tối ưu gọn nhẹ (`public/` chỉ **47.46 MB**, mọi file `.glb` < 9 MB) và đã cấu hình sẵn `vercel.json` + API SQLite (`/api/*`).

## Bước 1: Push code lên GitHub
1. Tạo một repository mới (trống) trên https://github.com/new (ví dụ: `truy-kich-vanguard-online`).
2. Mở PowerShell tại thư mục `d:\Download\game truy kid\game truy kid` và chạy:
```powershell
git remote add origin https://github.com/<TEN-GITHUB-CUA-BAN>/truy-kich-vanguard-online.git
git push -u origin main
```

## Bước 2: Tạo Cloud SQLite miễn phí trên Turso (2 phút)
*(Local dev tự dùng file `data/truykich.db`, còn khi lên Vercel thì dùng Turso để lưu tài khoản & bảng xếp hạng vĩnh viễn)*
1. Đăng nhập miễn phí bằng GitHub tại https://turso.tech/
2. Tạo 1 database mới tên `truykich` → bấm **Connect / Create Token** để lấy 2 giá trị:
   - `TURSO_DATABASE_URL` (dạng `libsql://truykich-...turso.io`)
   - `TURSO_AUTH_TOKEN`

## Bước 3: Deploy tự động trên Vercel (1 click)
1. Vào https://vercel.com/new → chọn **Import** repo `truy-kich-vanguard-online` từ GitHub.
2. Trong mục **Environment Variables**, thêm 3 biến:
   - `TURSO_DATABASE_URL` = *(dán từ Bước 2)*
   - `TURSO_AUTH_TOKEN` = *(dán từ Bước 2)*
   - `AUTH_SECRET` = *(nhập chuỗi bí mật bất kỳ dài >= 32 ký tự)*
3. Bấm **Deploy** — chờ ~1 phút là có link `https://<ten-app>.vercel.app` để gửi bạn bè **Tạo Phòng → Copy ID / Link Mời → Chọn Đội → Bắn Online** ngay!
