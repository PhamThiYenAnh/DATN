# Hệ thống Đăng ký & Quản lý Sự kiện Sinh viên (UniEvent)

Ứng dụng Fullstack quản lý toàn diện vòng đời sự kiện sinh viên đại học: **Khám phá & Đăng ký sự kiện -> Chống vượt chỗ (Concurrency) & Hàng chờ (Waitlist) -> Điểm danh QR động 30 giây + Xác thực GPS -> Điểm rèn luyện (Excel) -> Khảo sát & Chứng nhận điện tử PDF có QR xác thực -> Dashboard Thống kê & Hangfire Background Jobs**.

## 1. Công nghệ sử dụng

- **Frontend:** ReactJS 18, Vite, TypeScript, Tailwind CSS, Axios (JWT + auto Refresh Token), React Router v6 (`RoleGuard`), Zustand, `qrcode.react`, `html5-qrcode`, `recharts`.
- **Backend:** ASP.NET Core Web API (.NET 8) theo **Clean Architecture** (`Domain`, `Application`, `Infrastructure`, `API`, `Tests`), FluentValidation, `GlobalExceptionMiddleware`, `ApiResponse<T>`.
- **Database & Background Jobs:** PostgreSQL 16, EF Core (`Npgsql`), **Hangfire (`Hangfire.PostgreSql`, không dùng Redis)**.
- **Xuất tài liệu & Email:** ClosedXML (Excel `.xlsx`), QuestPDF + QRCoder (PDF chứng nhận), MailKit (SMTP + fallback log demo).
- **Hạ tầng:** Docker Compose (PostgreSQL 16, .NET 8 API, React Frontend, Nginx Reverse Proxy).

## 2. Cấu trúc thư mục

```text
student-event-system/
├── frontend/                  # ReactJS + Vite + TypeScript + Tailwind
├── backend/
│   ├── StudentEvent.sln
│   └── src/
│       ├── StudentEvent.Domain/
│       ├── StudentEvent.Application/
│       ├── StudentEvent.Infrastructure/
│       ├── StudentEvent.API/
│       └── StudentEvent.Tests/
├── infra/
│   ├── nginx/default.conf
│   └── postgres/init.sql
├── docker-compose.yml
└── .env.example
```

## 3. Khởi chạy nhanh bằng Docker Compose

```bash
cp .env.example .env
docker compose up --build -d
```

- Ứng dụng Web (qua Nginx): `http://localhost`
- Swagger API Docs (Dev): `http://localhost/swagger` hoặc `http://localhost:5000/swagger`
- Hangfire Dashboard: `http://localhost/hangfire`

## 4. Chạy phát triển cục bộ & EF Core Migrations

```bash
# 1. Khởi chạy PostgreSQL
docker compose up -d postgres

# 2. Áp dụng Migration & chạy Backend API
cd backend
dotnet tool restore
dotnet ef database update --project src/StudentEvent.Infrastructure --startup-project src/StudentEvent.API
dotnet run --project src/StudentEvent.API

# 3. Chạy Frontend (terminal khác)
cd frontend
npm install
npm run dev
```

## 5. Tài khoản Seed mẫu (Development)

| Vai trò | Email / MSSV | Mật khẩu |
| :--- | :--- | :--- |
| **Admin (Phòng CTSV)** | `admin@university.edu.vn` | `Admin@123` |
| **Organizer (CLB IT)** | `organizer.it@university.edu.vn` / `CLB2024001` | `Organizer@123` |
| **Student 1** | `sv01@university.edu.vn` / `SV20240001` | `Student@123` |
| **Student 2** | `sv02@university.edu.vn` / `SV20240002` | `Student@123` |

## 6. Kiểm thử tự động

```bash
# Backend xUnit Tests (Clean Architecture, EF Model/Seed, Concurrency 10-thread, GPS Haversine, Dynamic QR HMAC)
cd backend
dotnet test StudentEvent.sln --verbosity normal

# Frontend TypeScript & Production Build
cd frontend
npm run build
```
