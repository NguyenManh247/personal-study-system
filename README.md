# Personal Study System — Website Ôn Thi Cá Nhân

Hệ thống ôn thi cá nhân kết hợp **Active Recall**, **Spaced Repetition (FSRS v5 - `ts-fsrs`)**, **Luyện trắc nghiệm & Đề thi thử 50 câu**, và **AI nhận xét tự luận (Google Gemini)**.

## Hướng dẫn cài đặt nhanh

### 1. Tạo bảng dữ liệu trên Supabase
1. Mở project Supabase của bạn → vào mục **SQL Editor** (menu bên trái).
2. Bấm **New query**.
3. Copy toàn bộ nội dung tệp `supabase/schema.sql`, dán vào và bấm **Run**.

### 2. Cấu hình biến môi trường (`.env.local`)
Tạo tệp `.env.local` ở thư mục gốc dự án (dựa theo `.env.example`):

```env
SUPABASE_URL=https://vazlcjaaijsgipljxtws.supabase.co
SUPABASE_SERVICE_ROLE_KEY=dán_secret_key_supabase_vào_đây
APP_PASSWORD=mật_khẩu_cá_nhân_của_bạn
SESSION_SECRET=chuỗi_ngẫu_nhiên_bất_kỳ_dài_trên_32_ký_tự
GEMINI_API_KEY=dán_gemini_api_key_miễn_phí_vào_đây
```

### 3. Chạy trên máy cá nhân
```bash
npm install
npm run dev
```
Mở trình duyệt tại `http://localhost:3000`.

### 4. Đưa lên mạng miễn phí (Vercel)
1. Đẩy thư mục dự án lên kho **GitHub** (chế độ Private).
2. Vào **vercel.com** → Import kho GitHub vừa tạo.
3. Trong mục **Environment Variables**, thêm các biến ở bước 2 (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_PASSWORD`, `SESSION_SECRET`, `GEMINI_API_KEY`).
4. Bấm **Deploy** để nhận đường link online dùng trên cả máy tính và điện thoại.
