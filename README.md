<div align="center">

# DNU UniEvent — Hệ thống Quản lý Sự kiện & Điểm rèn luyện Sinh viên

**Trường Đại học Đại Nam (DNU) — *"Học để thay đổi"***

[![Live Production](https://img.shields.io/badge/Live%20Demo-smatspacednu.click-F36F21?style=for-the-badge&logo=cloudflare&logoColor=white)](https://smatspacednu.click)
[![.NET 8](https://img.shields.io/badge/.NET-8.0%20Clean%20Architecture-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)](./student-event-system/backend)
[![React 18](https://img.shields.io/badge/React-18.3%20%2B%20TypeScript-61DAFB?style=for-the-badge&logo=react&logoColor=111827)](./student-event-system/frontend)
[![Ant Design 5](https://img.shields.io/badge/Ant%20Design-5.29%20Enterprise-1677FF?style=for-the-badge&logo=antdesign&logoColor=white)](./student-event-system/frontend)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](./student-event-system/docker-compose.yml)

[![Backend xUnit](https://img.shields.io/badge/xUnit%20Tests-47%2F47%20Passed-16A34A?style=flat-square&logo=checkmarx&logoColor=white)](#7-kiểm-thử-tự-động--đảm-bảo-chất-lượng)
[![Playwright E2E](https://img.shields.io/badge/Playwright%20E2E-10%2F10%20Passed%20(Mobile%20%2B%20Desktop)-16A34A?style=flat-square&logo=playwright&logoColor=white)](#7-kiểm-thử-tự-động--đảm-bảo-chất-lượng)
[![Docker Ready](https://img.shields.io/badge/Docker-Compose%20%2B%20Nginx%20%2B%20Cloudflared-2496ED?style=flat-square&logo=docker&logoColor=white)](./student-event-system/docker-compose.yml)

</div>

---

## Mục lục

1. [Tổng quan Dự án & Địa chỉ Triển khai](#1-tổng-quan-dự-án--địa-chỉ-triển-khai)
2. [Mô hình 4 Vai trò Chính quy DNU & Phân quyền theo Sự kiện](#2-mô-hình-4-vai-trò-chính-quy-dnu--phân-quyền-theo-sự-kiện)
3. [Tính năng Nghiệp vụ & Kỹ thuật Nổi bật](#3-tính-năng-nghiệp-vụ--kỹ-thuật-nổi-bật)
4. [Kiến trúc Hệ thống & Công nghệ Sử dụng](#4-kiến-trúc-hệ-thống--công-nghệ-sử-dụng)
5. [Cấu trúc Thư mục Repository](#5-cấu-trúc-thư-mục-repository)
6. [Hướng dẫn Cài đặt & Khởi chạy](#6-hướng-dẫn-cài-đặt--khởi-chạy)
7. [Kiểm thử Tự động & Đảm bảo Chất lượng](#7-kiểm-thử-tự-động--đảm-bảo-chất-lượng)
8. [Tài khoản Demo 4 Vai trò (Development)](#8-tài-khoản-demo-4-vai-trò-development)
9. [Bộ Tài liệu Luận văn & Vận hành Production](#9-bộ-tài-liệu-luận-văn--vận-hành-production)

---

## 1. Tổng quan Dự án & Địa chỉ Triển khai

**DNU UniEvent** là nền tảng web Fullstack quản lý khép kín toàn bộ vòng đời sự kiện sinh viên và công tác tổng hợp Điểm rèn luyện (ĐRL) của **Trường Đại học Đại Nam**:

> **Đề xuất & Phê duyệt Sự kiện** → **Phân công Chủ nhiệm, Tổ Soát vé & Ma trận Quyền cô lập** → **Đăng ký Chống Vượt chỗ 3 lớp & Hàng chờ tự động (FIFO Waitlist)** → **Phát hành Thiệp mời Đại biểu VIP công khai** → **Soát vé QR tại Cổng & Điểm danh QR Động 30s + GPS + Chống điểm danh hộ** → **Sổ cái Điểm uy tín 2 chiều & Giải trình vắng có phép** → **Khảo sát & Chứng nhận Điện tử PDF có QR Xác thực** → **Chốt sổ Học kỳ & Xuất báo cáo Excel ĐRL**.

- **Tên miền Production chính thức:** [https://smatspacednu.click](https://smatspacednu.click)
- **Kiểm tra trạng thái hệ thống (Healthcheck):** [https://smatspacednu.click/health](https://smatspacednu.click/health)
- **Định hướng nhận diện thương hiệu:** Cam Đại Nam (`#F36F21`) + Trắng thuần (`#FFFFFF`) kết hợp **Dark-Slate Architectural Sidebar (`#111827` / `#0B0E14`)**, font `Be Vietnam Pro`, hỗ trợ đầy đủ **Light Mode & Dark Mode**, tối ưu cả Desktop (`1520px` enterprise workspace) và điện thoại di động (quét QR & định vị GPS trực tiếp trên trình duyệt).

---

## 2. Mô hình 4 Vai trò Chính quy DNU & Phân quyền theo Sự kiện

### 4 Vai trò Cấp Trường

| Vai trò | Định danh DNU | Cổng mặc định | Trách nhiệm chính |
| :--- | :--- | :--- | :--- |
| **`Admin`** | Quản trị viên Nhà trường / Phòng CTSV | `/admin` | Quản trị toàn bộ sự kiện cấp Trường, phê duyệt tờ trình đề xuất, phân công **1 Chủ nhiệm sự kiện (`ManagerUserId`)** mỗi sự kiện, cấu hình Học kỳ / Khoa / Tiêu chí ĐRL, quản lý tài khoản (Import Excel sinh viên), xét duyệt giải trình vắng & xuất báo cáo ĐRL toàn trường. |
| **`EventManager`** | Chủ nhiệm Sự kiện | `/manager` | Đề xuất & điều hành các sự kiện được phân công, bố trí nhân sự Soát vé & phân quyền hỗ trợ theo sự kiện, phát hành Thiệp mời Đại biểu VIP, trình chiếu màn hình QR động 30 giây, xét duyệt giải trình vắng mặt và xuất báo cáo ĐRL sự kiện. |
| **`TicketScanner`** | Người Soát Vé QR | `/scanner` | Trực tại cổng hội trường trên các sự kiện được giao; quét QR vé sinh viên (`DNU-...`) hoặc Thiệp mời Đại biểu VIP (`DNU-VIP-...`) để đối chiếu thẻ sinh viên / vị trí ghế VIP tại chỗ và xác nhận Check-in / Check-out. |
| **`Student`** | Sinh viên DNU | `/events` | Khám phá sự kiện Trường / Khoa (xem Lưới, Bảng, Lịch tháng), nhận đề xuất sự kiện theo tiêu chí ĐRL còn thiếu, đăng ký vé điện tử QR hoặc xếp hàng chờ FIFO, tự quét QR màn chiếu kèm GPS, gửi khảo sát mở khóa Chứng nhận PDF & theo dõi ĐRL / Điểm uy tín. |

### Ma trận Phân quyền Cô lập theo Sự kiện (Per-Event Scoped IAM)

Ngoài 4 vai trò gốc, hệ thống cho phép **Admin** hoặc **Chủ nhiệm sự kiện** ủy quyền chi tiết cho bất kỳ tài khoản nào (kể cả Sinh viên hỗ trợ / Lễ tân) trên **duy nhất 1 sự kiện cụ thể** (cô lập tuyệt đối 403 trên mọi sự kiện khác) với cơ chế **chống leo thang đặc quyền** (không thể cấp quyền mà bản thân không có):

- `EditEvent`: Chỉnh sửa thông tin sự kiện
- `ManageRegistrationsAndAppeals`: Quản lý danh sách đăng ký, xuất ĐRL, khảo sát & duyệt giải trình
- `ManageVip`: Quản lý quỹ ghế VIP, phát hành Thiệp mời Đại biểu & nâng/hạ hạng vé VIP cho sinh viên
- `ProjectLiveQr`: Trình chiếu màn hình QR động 30 giây tại hội trường
- `OperateScanner`: Vận hành Trạm Soát Vé QR tại cổng sự kiện
- `ManagePermissions`: Phân quyền nhân sự hỗ trợ trong phạm vi sự kiện

Khi một tài khoản `Student` hoặc `TicketScanner` được giao nhiệm vụ riêng, mục **`Sự kiện được phân quyền` (`/scoped-events`)** tự động xuất hiện trên thanh điều hướng.

---

## 3. Tính năng Nghiệp vụ & Kỹ thuật Nổi bật

- **Đăng ký Chống Vượt chỗ 3 Lớp & FIFO Waitlist:** Bọc toàn bộ luồng đăng ký và hủy vé trong transaction PostgreSQL sử dụng khóa mức dòng (`FOR UPDATE`) kết hợp kiểm soát đồng thời lạc quan (`xmin`), bảo đảm `RegisteredCount` không bao giờ vượt `MaxCapacity` ngay cả dưới 100 luồng truy cập đồng thời; khi có sinh viên hủy vé, hệ thống tự động đôn người đầu hàng chờ lên `Confirmed` và phát sinh mã vé QR mới.
- **Hệ thống Khách mời & Đại biểu VIP (`DNU-VIP-...`):**
  - Tách biệt quỹ ghế VIP (`VipCapacity`) khỏi sức chứa sinh viên phổ thông (`MaxCapacity`).
  - Phát hành **Thiệp mời Đại biểu Điện tử công khai (`/vip-ticket/:code`)** không cần đăng nhập (có Watermark DNU, mã QR, số ghế ưu tiên `SeatLabel`, ghi chú đón tiếp lễ tân `ReceptionNote`, bản đồ chỉ đường và nút lưu lịch `.ics` / Google Calendar, in PDF).
  - Hỗ trợ nâng/hạ hạng vé VIP trực tiếp cho sinh viên trong Trung tâm Điều hành.
  - Tại **Trạm Soát Vé (`/scanner`)**, quét mã VIP tự động bật thẻ chào đón vàng kim nổi bật khu vực ghế + hướng dẫn lễ tân + âm chuông đôi Web Audio API.
- **Điểm danh Kép Chống Gian lận:**
  - **Phương thức 1 — Trạm Soát Vé (`/scanner`):** Nhân sự soát vé quét mã QR vé cá nhân hoặc tra cứu MSSV, hỗ trợ chế độ Cổng Vào (`Check-in`) / Cổng Ra (`Check-out`, tự động khóa nếu sự kiện chỉ yêu cầu 1 lượt), chế độ tự động duyệt Camera và đồng bộ nhật ký cổng trực tiếp qua SignalR.
  - **Phương thức 2 — Màn chiếu QR Động 30 giây (`/live-qr`):** Mã QR HMAC tự xoay vòng mỗi 30 giây có chế độ **Fullscreen Kiosk Mode (`440px`)** cho máy chiếu giảng đường; sinh viên quét kèm xác thực **GPS Haversine** (hiển thị trực quan trên bản đồ **Leaflet**) và **Device Fingerprint** chống quét hộ cùng thiết bị, đồng thời ghi nhật ký cảnh báo gian lận.
- **Học kỳ Điểm rèn luyện (ĐRL) & Báo cáo Excel:** Quản lý học kỳ hiện hành, chốt/mở khóa sổ ĐRL theo học kỳ, tính điểm tự động theo trần từng nhóm tiêu chí (`TC1–TC4`), xuất báo cáo **Excel `.xlsx` 2 Sheets** (`ClosedXML`, gồm danh sách sinh viên ĐRL & danh sách Đại biểu VIP) và **Import hàng loạt sinh viên từ Excel**.
- **Sổ cái Điểm Uy tín 2 Chiều & Giải trình Vắng Có phép:** Tự động cộng điểm khi tham dự hoàn chỉnh, trừ điểm khi vắng không phép (`No-Show`) và khóa quyền đăng ký khi uy tín dưới ngưỡng; sinh viên được gửi đơn giải trình kèm minh chứng ảnh/PDF trong vòng 72 giờ để Chủ nhiệm / Phòng CTSV xem trực tiếp (zoom/xoay ảnh) và duyệt hoàn điểm uy tín.
- **Khảo sát & Chứng nhận Điện tử PDF Xác thực Công khai:** Sinh viên hoàn tất khảo sát sau sự kiện sẽ mở khóa tệp **Chứng nhận PDF** (`QuestPDF` + mã QR `QRCoder`) có mã định danh `DNU-CERT-...`; nhà tuyển dụng hoặc đơn vị bên ngoài có thể tra cứu tính hợp lệ ngay tại `/verify/:code` không cần đăng nhập.
- **Giao diện Enterprise Ant Design 5:** Tái thiết kế 100% bằng Ant Design 5 (`ConfigProvider` locale `vi_VN`, `@ant-design/cssinjs` layer chống xung đột Tailwind Preflight), Dark-Slate Sidebar 4 vùng có Live Count Badges, `DnuPageHeader` chuẩn hóa, thao tác 1 chạm trực tiếp trên bảng và đầy đủ Light/Dark Mode.

---

## 4. Kiến trúc Hệ thống & Công nghệ Sử dụng

```mermaid
flowchart LR
    U[Trình duyệt Desktop / Mobile] --> CF[Cloudflare Tunnel / HTTPS]
    CF --> NGX[Nginx Reverse Proxy :80/:443]
    NGX -->|Static SPA| FE[React 18 + TypeScript + Ant Design 5]
    NGX -->|/api, /uploads, /hangfire| API[ASP.NET Core 8 Web API]
    NGX -->|/hubs WebSocket| HUB[SignalR Realtime Hub]
    API --> APP[Application Layer + FluentValidation]
    APP --> DOM[Domain Layer]
    API --> INFRA[Infrastructure Layer]
    INFRA --> PG[(PostgreSQL 16)]
    INFRA --> HF[Hangfire Background Jobs]
    INFRA --> DOCS[QuestPDF + QRCoder + ClosedXML + MailKit]
```

### Tech Stack Chi tiết

| Tầng | Công nghệ & Thư viện chính |
| :--- | :--- |
| **Frontend** | React `18.3.1`, TypeScript `5.7.2`, Vite `6.0.5`, **Ant Design `5.29.3`**, `@ant-design/icons 5.6.1`, `@ant-design/cssinjs 1.23.0`, Tailwind CSS `3.4.17`, React Router `6.28`, Zustand `5.0`, Axios `1.7` (JWT + Refresh Token Rotation), `@microsoft/signalr 11.0`, `dayjs`, Leaflet + `react-leaflet`, `html5-qrcode`, Recharts `3.11` |
| **Backend** | ASP.NET Core **`.NET 8`** theo **Clean Architecture** (`Domain` → `Application` → `Infrastructure` → `API` → `Tests`), `FluentValidation 11.11`, JWT Bearer Auth, `BCrypt.Net-Next`, SignalR, `GlobalExceptionMiddleware`, chuẩn phản hồi `ApiResponse<T>`, Swagger / OpenAPI |
| **CSDL & Tác vụ nền** | **PostgreSQL 16**, EF Core `8.0.11` (`Npgsql`), **Hangfire `1.8.17`** (`Hangfire.PostgreSql`) cho xử lý tự động đóng sự kiện, đánh dấu No-Show, nhắc lịch và tổng hợp ĐRL |
| **Tài liệu & Email** | **ClosedXML `0.104`** (xuất/nhập Excel `.xlsx`), **QuestPDF `2024.12`** + **QRCoder `1.6`** (sinh PDF Chứng nhận có QR), **MailKit `4.18`** |
| **Hạ tầng & CI/CD** | Docker & Docker Compose, Nginx `1.27-alpine` (WebSocket + SPA routing), Cloudflare Tunnel (`cloudflared`), GitHub Actions CI (`.github/workflows/ci.yml`) |
| **Kiểm thử & QA** | **xUnit** (47 tests), **Playwright E2E** (10 kịch bản Mobile + Desktop), **k6** Load Testing, **Python** Concurrency & Security Audit scripts, **Postman** Collection |

### 15 API Controllers chính (`StudentEvent.API`)

`AuthController` · `EventsController` · `RegistrationsController` · `CheckInsController` · `VipGuestsController` · `EventPermissionsController` · `DrlController` · `CertificatesController` · `AppealsController` · `DashboardController` · `AdminMasterDataController` · `AdminUsersController` · `CatalogController` · `NotificationsController` · `HealthController`

---

## 5. Cấu trúc Thư mục Repository

```text
DATN/
├── README.md                                        # Tài liệu tổng quan dự án GitHub
├── AGENTS.md                                        # Quy tắc kiến trúc & nhận diện thương hiệu DNU
├── .github/workflows/ci.yml                         # Pipeline CI/CD (Build + xUnit + Frontend check)
├── student-event-system/                            # Mã nguồn chính của hệ thống
│   ├── docker-compose.yml                           # Stack PostgreSQL 16 + .NET 8 API + Frontend + Nginx
│   ├── .env.example                                 # Biến môi trường mẫu
│   ├── README.md                                    # Hướng dẫn chạy nhanh ứng dụng
│   ├── backend/                                     # Solution .NET 8 Clean Architecture
│   │   ├── StudentEvent.sln
│   │   └── src/
│   │       ├── StudentEvent.Domain/                 # Entities, Enums, Domain Exceptions
│   │       ├── StudentEvent.Application/            # Services, DTOs, Interfaces, FluentValidation
│   │       ├── StudentEvent.Infrastructure/         # EF Core, Npgsql, Hangfire, QuestPDF, ClosedXML, MailKit
│   │       ├── StudentEvent.API/                    # 15 Thin Controllers, SignalR Hub, Middleware
│   │       └── StudentEvent.Tests/                  # 47 xUnit Unit & Integration Tests
│   ├── frontend/                                    # SPA React 18 + TypeScript + Ant Design 5
│   │   ├── src/theme/DnuAntdProvider.tsx            # Theme tokens Ant Design 5 (Light & Dark Mode)
│   │   ├── src/components/layouts/                  # DnuPortalShell (Dark-Slate Sidebar), PublicLayout
│   │   ├── src/components/ui/                       # DnuPageHeader, EventCover, EventCalendar, EventLocationMap...
│   │   └── src/features/                            # Feature-sliced modules (auth, events, registrations, checkin, vip-guests, event-permissions, drl, certificates, appeals, admin-dashboard, admin-management, notifications, faculties)
│   └── infra/                                       # Cấu hình Nginx & init SQL PostgreSQL
├── qa-automation/                                   # Tự động hóa kiểm thử toàn diện
│   ├── e2e-playwright/                              # 4 spec E2E x 2 thiết bị (iPhone 13 + Desktop Chrome)
│   ├── k6/                                          # Kịch bản tải đột biến đăng ký & điểm danh hội trường
│   ├── python-verifier/                             # Benchmark 100 luồng, Security Audit & Binary PDF/XLSX Audit
│   └── postman/                                     # Postman Collection & Environment
├── ops/                                             # Vận hành & Demo thực tế
│   ├── lan-https-demo/                              # Demo HTTPS qua LAN cho điện thoại thật (Camera QR + GPS)
│   └── production/                                  # Hướng dẫn Production & script Backup/Restore DB
└── docs/                                            # Bộ hồ sơ tài liệu đồ án tốt nghiệp
    ├── Tai-Lieu-Chuc-Nang-4-Vai-Tro-DNU-UniEvent.docx
    ├── thesis/                                      # 6 tài liệu đặc tả, Use Cases, CSDL, Sequence, Demo & 35 câu hỏi phản biện
    └── ui-references/                               # Ảnh tham chiếu giao diện DNU
```

---

## 6. Hướng dẫn Cài đặt & Khởi chạy

### Yêu cầu môi trường

- **Chạy bằng Docker (khuyến nghị):** Docker Engine / Docker Desktop + Docker Compose v2
- **Phát triển cục bộ:** .NET 8 SDK, Node.js `>= 20`, PostgreSQL 16

### Cách 1: Khởi chạy trọn bộ bằng Docker Compose

```bash
cd student-event-system
cp .env.example .env
docker compose up --build -d
```

Sau khi khởi chạy thành công:
- **Ứng dụng Web (qua Nginx):** `http://localhost`
- **Swagger API Docs (Development):** `http://localhost:5000/swagger`
- **Hangfire Dashboard:** `http://localhost:5000/hangfire`
- **Healthcheck:** `http://localhost/health`

### Cách 2: Chạy phát triển cục bộ (Hot-Reload)

```bash
# 1. Khởi chạy PostgreSQL 16 qua Docker
cd student-event-system
docker compose up -d postgres

# 2. Chạy Backend API (.NET 8) trên cổng 5000
cd backend/src/StudentEvent.API
dotnet run --urls http://localhost:5000

# 3. Chạy Frontend Vite HMR trên cổng 5173 (mở terminal mới)
cd student-event-system/frontend
npm install
npm run dev
```

### Cách 3: Demo HTTPS qua mạng LAN cho điện thoại thật (Camera QR + GPS)

Xem hướng dẫn chi tiết tại [`ops/lan-https-demo/HUONG-DAN-DEMO-DIEN-THOAI-THAT.md`](./ops/lan-https-demo/HUONG-DAN-DEMO-DIEN-THOAI-THAT.md).

---

## 7. Kiểm thử Tự động & Đảm bảo Chất lượng

### 1. Backend xUnit Tests (`47/47 Passed`)

Kiểm thử kiến trúc Clean Architecture, phân quyền 4 vai trò + chống IDOR, đồng thời đăng ký chống vượt sức chứa, QR động 30s + GPS + Device Lock, phân quyền theo sự kiện, quản lý khách VIP, tổng hợp ĐRL học kỳ và giải trình vắng mặt:

```bash
cd student-event-system/backend
dotnet test StudentEvent.sln --verbosity normal
```

### 2. Frontend TypeScript Check & Production Build (`0 Errors`)

```bash
cd student-event-system/frontend
npm run typecheck
npm run build
```

### 3. Playwright End-to-End Tests (`10/10 Passed` — Mobile iPhone 13 & Desktop Chrome)

Gồm 4 bộ kịch bản xuyên suốt 4 vai trò (`auth-and-redirect`, `event-approval-and-lifecycle`, `registration-checkin-certificate`, `vip-and-event-permissions`):

```bash
cd qa-automation/e2e-playwright
npm install
npx playwright test
```

### 4. Load Testing & Security Audit

Xem chi tiết cách chạy k6, Python Concurrency Benchmark (100 luồng), Security Audit và Postman Collection tại [`qa-automation/README.md`](./qa-automation/README.md).

---

## 8. Tài khoản Demo 4 Vai trò (Development)

Hệ thống tự động seed sẵn dữ liệu Trường Đại học Đại Nam (các Khoa/Viện, Học kỳ, bộ Tiêu chí ĐRL `TC1–TC4`, các sự kiện mẫu thực tế và tài khoản 4 vai trò) khi khởi động lần đầu:

| Vai trò | Email / Mã đăng nhập | Mật khẩu | Đơn vị / Ghi chú |
| :--- | :--- | :--- | :--- |
| **Admin Nhà trường** | `admin@dainam.edu.vn` hoặc `admin` | `admin123` | Phòng Công tác Sinh viên (CTSV) |
| **Chủ nhiệm Sự kiện 1** | `chunhiem@dainam.edu.vn` hoặc `chunhiem` | `chunhiem123` | ThS. Nguyễn Minh Quân — Khoa CNTT |
| **Chủ nhiệm Sự kiện 2** | `chunhiem2@dainam.edu.vn` hoặc `chunhiem2` | `chunhiem123` | ThS. Lê Thu Hà — Phòng CTSV |
| **Người Soát Vé 1** | `soatve@dainam.edu.vn` hoặc `soatve` | `soatve123` | Phạm Quốc Bảo — Tổ Kiểm soát Vé |
| **Người Soát Vé 2** | `soatve2@dainam.edu.vn` hoặc `soatve2` | `soatve123` | Đỗ Khánh Linh — Tổ Kiểm soát Vé |
| **Sinh viên 1** | `sinhvien@dainam.edu.vn` hoặc `sinhvien` | `sinhvien123` | Trần Hoàng Anh — Khoa CNTT |
| **Sinh viên 2** | `sv02@dainam.edu.vn` hoặc `1671020002` | `sinhvien123` | Nguyễn Mai Phương — Khoa QTKD |

---

## 9. Bộ Tài liệu Luận văn & Vận hành Production

### Hồ sơ Đặc tả & Luận văn Tốt nghiệp (`docs/`)

- [Tài liệu Chức năng Hệ thống 4 Vai trò DNU UniEvent (.docx)](./docs/Tai-Lieu-Chuc-Nang-4-Vai-Tro-DNU-UniEvent.docx)
- [01 — Khảo sát & Đặc tả Nghiệp vụ](./docs/thesis/01-khao-sat-va-dac-ta-nghiep-vu.md)
- [02 — Đặc tả Use Cases Chi tiết](./docs/thesis/02-dac-ta-use-cases-chi-tiet.md)
- [03 — Thiết kế Kiến trúc & Cơ sở dữ liệu](./docs/thesis/03-thiet-ke-kien-truc-va-co-so-du-lieu.md)
- [04 — Sơ đồ Tuần tự & Trạng thái](./docs/thesis/04-so-do-tuan-tu-va-trang-thai.md)
- [05 — Kịch bản Demo & 35 Câu hỏi Phản biện](./docs/thesis/05-kich-ban-demo-va-35-cau-hoi-phan-bien.md)
- [06 — Báo cáo Kiểm thử & Thực nghiệm](./docs/thesis/06-bao-cao-kiem-thu-va-thuc-nghiem.md)

### Vận hành Production & Sao lưu (`ops/production/`)

- [Hướng dẫn Triển khai Production](./ops/production/PRODUCTION-DEPLOYMENT-GUIDE.md)
- Script sao lưu tự động: [`backup-system.ps1`](./ops/production/backup-system.ps1) / [`backup-system.sh`](./ops/production/backup-system.sh)
- Script khôi phục dữ liệu: [`restore-system.ps1`](./ops/production/restore-system.ps1) / [`restore-system.sh`](./ops/production/restore-system.sh)

---

<div align="center">
  <sub>© 2026 DNU UniEvent · Đồ án Tốt nghiệp — Trường Đại học Đại Nam</sub>
</div>
