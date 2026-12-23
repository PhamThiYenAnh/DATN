# DNU UniEvent — Hệ thống Đăng ký & Quản lý Sự kiện Sinh viên Trường Đại học Đại Nam

> **Live Production:** [https://smatspacednu.click](https://smatspacednu.click) · Xem tổng quan toàn bộ repository (bao gồm bộ tài liệu luận văn, QA Automation & Ops) tại [`../README.md`](../README.md).

Ứng dụng Fullstack quản lý toàn diện vòng đời sự kiện và Điểm rèn luyện (ĐRL) sinh viên theo **Mô hình 4 Vai trò Cấp Trường + Phân quyền Cô lập theo Sự kiện + Vé Đại biểu VIP**:

**Phê duyệt & Phân công Chủ nhiệm Sự kiện → Ma trận Phân quyền Sự kiện & Phát hành Thiệp mời Đại biểu VIP → Đăng ký Chống Vượt chỗ 3 Lớp (`FOR UPDATE` + `xmin`) & Hàng chờ Thông minh (FIFO Waitlist) → Trạm Soát Vé QR tại Cổng (`TicketScanner`, nhận diện & đón tiếp VIP) & Màn chiếu QR Động 30 giây Kiosk Mode + GPS Haversine + Chống Điểm danh Hộ (`DeviceFingerprint`) → Học kỳ Điểm rèn luyện (Excel 2 Sheets) → Sổ cái Điểm uy tín 2 Chiều & Giải trình Vắng Có phép → Khảo sát & Chứng nhận Điện tử PDF có QR Xác thực công khai → Realtime SignalR & Hangfire Background Jobs**.

## 1. Mô hình 4 Vai trò Nghiệp vụ & Phân quyền Sự kiện

1. **`Admin` (Quản trị viên Nhà trường / Phòng CTSV):** Quản lý toàn bộ sự kiện cấp Trường, phân công **1 Chủ nhiệm sự kiện** cho từng sự kiện, quản lý Học kỳ / Khoa / Tiêu chí ĐRL / Người dùng (Import Excel sinh viên), duyệt đề xuất sự kiện, xét duyệt giải trình vắng & xuất báo cáo ĐRL toàn trường.
2. **`EventManager` (Chủ nhiệm Sự kiện):** Đề xuất & điều hành các sự kiện được phân công, gán `Người soát vé` và phân quyền nhân sự hỗ trợ trên từng sự kiện, phát hành Thiệp mời Đại biểu VIP, chiếu Live QR động 30 giây tại hội trường, duyệt đơn giải trình vắng mặt và xuất báo cáo ĐRL sự kiện.
3. **`TicketScanner` (Người Soát Vé):** Trực cổng hội trường trên các sự kiện được phân công; quét mã QR vé sinh viên (`DNU-...`) hoặc Thiệp mời Đại biểu VIP (`DNU-VIP-...`) hay tra cứu MSSV để kiểm tra thông tin tại chỗ và xác nhận Check-in / Check-out.
4. **`Student` (Sinh viên DNU):** Khám phá sự kiện Trường/Khoa, nhận gợi ý sự kiện bù khuyết ĐRL học kỳ, đăng ký nhận vé QR (hoặc xếp hàng chờ), điểm danh QR kèm GPS, gửi đánh giá mở khóa Chứng nhận PDF và theo dõi Điểm rèn luyện & Điểm uy tín.
5. **Phân quyền Cô lập theo Sự kiện (`/scoped-events`):** Cho phép ủy quyền chi tiết 6 quyền (`EditEvent`, `ManageRegistrationsAndAppeals`, `ManageVip`, `ProjectLiveQr`, `OperateScanner`, `ManagePermissions`) trên duy nhất 1 sự kiện cụ thể, có cơ chế chống leo thang đặc quyền.

## 2. Công nghệ sử dụng

- **Frontend:** ReactJS `18.3`, TypeScript `5.7`, Vite `6.0`, **Ant Design `5.29`** (`@ant-design/icons`, `@ant-design/cssinjs`, locale `vi_VN`, Dark-Slate Architectural Sidebar 4 vùng + Light & Dark Mode thương hiệu Cam Đại Nam `#F36F21`, font `Be Vietnam Pro`), Tailwind CSS `3.4`, Axios (JWT + auto Refresh Token Rotation), SignalR Client, React Router v6 (`RoleGuard`), Zustand, Leaflet OpenStreetMap, `html5-qrcode`, Recharts, `dayjs`.
- **Backend:** ASP.NET Core Web API (`.NET 8`) theo **Clean Architecture** (`Domain`, `Application`, `Infrastructure`, `API`, `Tests`), SignalR Hub, FluentValidation, `GlobalExceptionMiddleware`, `ApiResponse<T>`.
- **Database & Background Jobs:** PostgreSQL 16, EF Core (`Npgsql`), **Hangfire (`Hangfire.PostgreSql`)**.
- **Xuất tài liệu & Email:** ClosedXML (Excel `.xlsx` 2 Sheets kèm danh sách VIP & Import SV), QuestPDF + QRCoder (PDF chứng nhận có QR xác thực), MailKit.
- **Hạ tầng:** Docker Compose (PostgreSQL 16, .NET 8 API, React Frontend, Nginx Reverse Proxy hỗ trợ WebSocket).

## 3. Khởi chạy nhanh bằng Docker Compose

```bash
cp .env.example .env
docker compose up --build -d
```

- Ứng dụng Web (qua Nginx): `http://localhost`
- Swagger API Docs (Dev): `http://localhost:5000/swagger`
- Hangfire Dashboard: `http://localhost:5000/hangfire`

## 4. Chạy phát triển cục bộ (Hot-Reload)

```bash
# 1. Khởi chạy PostgreSQL & Backend API qua Docker (hoặc chỉ postgres + dotnet run)
docker compose up -d --build postgres backend

# 2. Chạy Frontend Vite HMR (cổng 5173)
cd frontend
npm install
npm run dev
```

## 5. Tài khoản Seed mẫu 4 Vai trò (Development)

| Vai trò | Email / Mã đăng nhập | Mật khẩu | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Admin Nhà trường** | `admin@dainam.edu.vn` / `admin` | `admin123` | Phòng Công tác Sinh viên |
| **Chủ nhiệm Sự kiện 1** | `chunhiem@dainam.edu.vn` / `chunhiem` | `chunhiem123` | ThS. Nguyễn Minh Quân (Khoa CNTT) |
| **Chủ nhiệm Sự kiện 2** | `chunhiem2@dainam.edu.vn` / `chunhiem2` | `chunhiem123` | ThS. Lê Thu Hà (Phòng CTSV) |
| **Người Soát Vé 1** | `soatve@dainam.edu.vn` / `soatve` | `soatve123` | Phạm Quốc Bảo (Tổ Kiểm soát Vé) |
| **Người Soát Vé 2** | `soatve2@dainam.edu.vn` / `soatve2` | `soatve123` | Đỗ Khánh Linh (Tổ Kiểm soát Vé) |
| **Sinh viên 1** | `sinhvien@dainam.edu.vn` / `sinhvien` | `sinhvien123` | Trần Hoàng Anh (Khoa CNTT) |
| **Sinh viên 2** | `sv02@dainam.edu.vn` / `1671020002` | `sinhvien123` | Nguyễn Mai Phương (Khoa QTKD) |

## 6. Kiểm thử tự động

```bash
# Backend xUnit Tests (47/47 tests: Clean Architecture, 4-Role RBAC/IDOR, Concurrency, VIP, Per-Event Permissions, QR+GPS+DeviceLock, DRL Semester, Appeals)
cd backend
dotnet test StudentEvent.sln --verbosity normal

# Frontend TypeScript & Production Build
cd frontend
npm run typecheck
npm run build

# Playwright E2E Suite (10/10 tests trên Mobile iPhone 13 & Desktop Chrome)
cd ../qa-automation/e2e-playwright
npx playwright test
```
