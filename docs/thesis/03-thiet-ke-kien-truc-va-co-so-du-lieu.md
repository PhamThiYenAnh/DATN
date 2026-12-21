# TÀI LIỆU 03: THIẾT KẾ KIẾN TRÚC HỆ THỐNG, ADR VÀ CƠ SỞ DỮ LIỆU DNU UNIEVENT

**Tên đề tài:** Xây dựng Hệ thống Đăng ký & Quản lý Sự kiện và Điểm rèn luyện Sinh viên Trường Đại học Đại Nam (**DNU UniEvent — Mô hình 4 Vai trò Cấp Trường**)  
**Phạm vi tài liệu:** Kiến trúc tổng thể hệ thống (Clean Architecture .NET 8, Feature-Sliced React/TypeScript, Nginx, PostgreSQL 16, Hangfire.PostgreSql, SignalR), 4 Quyết định Thiết kế Kiến trúc (ADR-01 đến ADR-04), Sơ đồ Thực thể Liên kết (ERD 17 bảng 4 Vai trò) và Từ điển Dữ liệu (Data Dictionary) chuẩn PostgreSQL 16.  
**Phiên bản tài liệu:** 2.0 (Đồng bộ 100% Mô hình 4 Vai trò Đại học Đại Nam)

---

## Mục lục
1. [Kiến trúc tổng thể hệ thống (System & Deployment Architecture)](#1-kiến-trúc-tổng-thể-hệ-thống-system--deployment-architecture)
2. [Phân tích kiến trúc Backend Clean Architecture (.NET 8) và Frontend Feature-Sliced](#2-phân-tích-kiến-trúc-backend-clean-architecture-net-8-và-frontend-feature-sliced)
3. [Các Quyết định Thiết kế Kiến trúc (Architectural Decision Records — ADR)](#3-các-quyết-định-thiết-kế-kiến-trúc-architectural-decision-records--adr)
4. [Sơ đồ Thực thể Liên kết đầy đủ (ERD — 17 bảng)](#4-sơ-đồ-thực-thể-liên-kết-đầy-đủ-erd--17-bảng)
5. [Từ điển Dữ liệu chi tiết (Data Dictionary — PostgreSQL 16)](#5-từ-điển-dữ-liệu-chi-tiết-data-dictionary--postgresql-16)
6. [Chiến lược Chỉ mục (Indexes), Ràng buộc Kiểm tra (Check Constraints) và Toàn vẹn Tham chiếu](#6-chiến-lược-chỉ-mục-indexes-ràng-buộc-kiểm-tra-check-constraints-và-toàn-vẹn-tham-chiếu)

---

## 1. Kiến trúc tổng thể hệ thống (System & Deployment Architecture)

Hệ thống **UniEvent** được thiết kế theo mô hình **Containerized Modular Monolith** áp dụng nghiêm ngặt **Clean Architecture** ở Backend (.NET 8), **Feature-Sliced Architecture** ở Frontend (React 18 + TypeScript), định tuyến tập trung qua **Nginx Reverse Proxy** và thống nhất lưu trữ quan hệ lẫn hàng đợi tác vụ nền trên **PostgreSQL 16** (không phụ thuộc Redis hay Message Broker rời).

```mermaid
flowchart TD
    subgraph CLIENTS["Tầng Khách hàng (Clients)"]
        WEB["Trình duyệt Laptop Admin / Chủ nhiệm SK\n(React SPA + Live QR + Dashboard)"]
        MOBILE["Trình duyệt Di động Sinh viên / Người Soát Vé\n(Camera html5-qrcode + GPS Phố Xốm + Fingerprint)"]
        EXT["Nhà tuyển dụng / Bên thứ ba\n(Quét QR xác thực /verify/code)"]
    end

    subgraph PROXY["Cổng vào hợp nhất (Docker Network)"]
        NGINX["Nginx 1.27 Reverse Proxy\nPort 80 (HTTP/1.1 + WebSocket Upgrade)"]
    end

    subgraph FE["Container Frontend (React 18 + Vite + TS)"]
        SPA["Feature-Sliced React SPA\n(auth, events, registrations, checkin,\ndrl, certificates, appeals, admin-dashboard)"]
        AXIOS["Axios Client + Refresh Mutex Queue\n& Zustand State Stores"]
        SGR_CL["SignalR Client\n(Live Attendance & Notifications)"]
        SPA --- AXIOS
        SPA --- SGR_CL
    end

    subgraph BE["Container Backend (ASP.NET Core 8 Clean Architecture)"]
        subgraph L_API["1. StudentEvent.API (Presentation Layer)"]
            MW["GlobalExceptionMiddleware\n+ JWT Auth + RBAC + Swagger"]
            CTRL["Thin REST Controllers\n(ApiResponse Wrapper)"]
            HUB["SignalR Hub (/hubs/realtime)\nReal-time Auditorium Push"]
            HF_UI["Hangfire Dashboard (/hangfire)\nAdmin-only in Production"]
        end

        subgraph L_APP["2. StudentEvent.Application (Use Cases Layer)"]
            SVC["Application Services\n(Event, Registration, Waitlist,\nCheckIn, Drl, Certificate, Appeal)"]
            SEC["Domain Utilities\n(QrSecurityService HMAC-SHA256,\nGpsDistanceCalculator Haversine,\nEventOwnershipHelper, ImageSignatureValidator)"]
            VAL["FluentValidation Validators\n& Common Abstractions"]
        end

        subgraph L_DOM["3. StudentEvent.Domain (Enterprise Core — Zero Dependencies)"]
            ENT["Entities, Rich Domain Methods,\nEnums, DomainExceptions"]
            REPO_IF["Repository Interfaces\n& IUnitOfWork"]
        end

        subgraph L_INFRA["4. StudentEvent.Infrastructure (Adapters & Drivers)"]
            EF["EF Core 8 + Npgsql\n(DbContext, UnitOfWork, Repositories)"]
            HF_SRV["Hangfire.PostgreSql Server\n(EventReminderJob, NoShowPenaltyJob,\nCertificateGenerationJob)"]
            DOC["External Adapters\n(QuestPDF + QRCoder, ClosedXML,\nMailKit SMTP, BCrypt, JWT, FileStorage)"]
        end

        MW --> CTRL
        CTRL --> SVC
        HUB --> SVC
        SVC --> SEC
        SVC --> VAL
        SVC --> ENT
        SVC --> REPO_IF
        EF -. "Implements" .-> REPO_IF
        HF_SRV -. "Implements IBackgroundJobScheduler" .-> VAL
        DOC -. "Implements Services" .-> VAL
        L_API --> L_INFRA
    end

    subgraph DATA["Tầng Dữ liệu & Hạ tầng ngoài"]
        PG_PUB[("PostgreSQL 16\nSchema: public (17 bảng nghiệp vụ)")]
        PG_HF[("PostgreSQL 16\nSchema: hangfire (Job Queues & State)")]
        STORAGE[("File Storage Volume\n(/uploads/posters, /certificates, /appeals)")]
        SMTP["SMTP Server\n(MailKit Email Delivery)"]
    end

    WEB --> NGINX
    MOBILE --> NGINX
    EXT --> NGINX

    NGINX -->|"/"| SPA
    NGINX -->|"/api/*, /swagger, /health"| MW
    NGINX -->|"/hubs/* (WebSocket)"| HUB
    NGINX -->|"/hangfire"| HF_UI
    NGINX -->|"/uploads/*"| STORAGE

    EF --> PG_PUB
    HF_SRV --> PG_HF
    HF_SRV --> PG_PUB
    DOC --> STORAGE
    DOC --> SMTP
```

---

## 2. Phân tích kiến trúc Backend Clean Architecture (.NET 8) và Frontend Feature-Sliced

### 2.1. Quy tắc phụ thuộc 4 tầng của Backend (.NET 8)

Kiến trúc Backend tuân thủ nghiêm ngặt **Dependency Rule (Quy tắc hướng phụ thuộc vào trong)**: mọi tầng bên ngoài đều phụ thuộc vào tầng bên trong, tuyệt đối không có chiều ngược lại.

| Tầng (Project) | Vai trò & Trách nhiệm cốt lõi | Phụ thuộc được phép | Quy tắc cách ly (Kiểm chứng bằng `ArchitectureTests.cs`) |
| :--- | :--- | :--- | :--- |
| **`StudentEvent.Domain`** | Chứa các thực thể nghiệp vụ (`Event`, `Registration`, `User`, `EventScannerAssignment`...), phương thức miền giàu ngữ nghĩa (`IncrementRegisteredCount`, `DecrementRegisteredCount`, `IsLocked`), `Enums` (`UserRole`: `Admin`, `EventManager`, `TicketScanner`, `Student`), hệ thống ngoại lệ nghiệp vụ (`DomainException`, `ConflictException`, `ForbiddenException`, `NotFoundException`, `UnauthorizedException`, `ValidationException`) và hợp đồng `IRepository<T>`, `IUnitOfWork`. | **Không phụ thuộc bất kỳ gói ngoài nào** (thuần .NET 8 BCL). | **CẤM tuyệt đối** tham chiếu `Microsoft.EntityFrameworkCore`, `Npgsql`, `Hangfire`, `MailKit`. |
| **`StudentEvent.Application`** | Điều phối toàn bộ quy trình Use Cases (`RegistrationService`, `WaitlistPromotionService`, `CheckInService`, `EventService`, `DrlService`, `CertificateService`, `AuthService`...), kiểm tra tính hợp lệ DTO bằng `FluentValidation 11.11`, thuật toán nghiệp vụ thuần (`QrSecurityService`, `GpsDistanceCalculator`, `EventOwnershipHelper`, `ImageSignatureValidator`), định nghĩa giao diện hạ tầng (`IEmailService`, `IExcelExportService`, `ICertificatePdfService`, `IBackgroundJobScheduler`, `IAttendanceNotifier`). | Chỉ phụ thuộc `StudentEvent.Domain` + `FluentValidation`. | **CẤM tuyệt đối** tham chiếu `EF Core`, `Npgsql`, `Hangfire`, `MailKit`. Cho phép viết Unit Test siêu nhanh không cần CSDL thật. |
| **`StudentEvent.Infrastructure`** | Hiện thực hóa toàn bộ giao diện hạ tầng: `StudentEventDbContext` (`Npgsql.EntityFrameworkCore.PostgreSQL 8.0.11`), 17 file `IEntityTypeConfiguration<T>`, `UnitOfWork` (quản lý Transaction + ánh xạ `DbUpdateConcurrencyException` sang `ConflictException`), `Hangfire.PostgreSql 1.20.10`, `QuestPDF 2024.12.2` + `QRCoder 1.6.0`, `ClosedXML 0.104.2`, `MailKit 4.18.2`, `BCrypt.Net-Next 4.0.3`, `JwtTokenGenerator`, `DashboardService`. | Phụ thuộc `Domain` và `Application`. | Đóng vai trò **Plugin / Adapter**; thay thế hạ tầng (ví dụ Local Disk → AWS S3, SMTP → SendGrid) không chạm một dòng code nào ở `Domain`/`Application`. |
| **`StudentEvent.API`** | Cổng tiếp nhận HTTP & WebSocket: **Thin Controllers** (chỉ bind DTO, trích xuất `UserId`/`Role` từ `ClaimsPrincipal`, gọi Application Service và bọc kết quả bằng `ApiResponse<T>`), `GlobalExceptionMiddleware` (chuyển đổi nhất quán mọi `DomainException` sang HTTP status chuẩn + mã lỗi `errorCode`), SignalR `AttendanceHub`, cấu hình JWT Bearer, CORS, HealthCheck và Hangfire Pipeline. | Phụ thuộc `Application` và `Infrastructure` (chỉ để đăng ký DI Composition Root). | Không chứa logic nghiệp vụ hay truy vấn CSDL trực tiếp trong Controller. |

> **Cơ chế cưỡng chế kiến trúc tự động (Architecture Fitness Function):** Dự án tích hợp bộ kiểm thử `StudentEvent.Tests/ArchitectureTests.cs` sử dụng Reflection kiểm tra `GetReferencedAssemblies()` của cả `StudentEvent.Domain` và `StudentEvent.Application` trong mỗi lần chạy CI/test, bảo đảm không một lập trình viên nào có thể vô tình phá vỡ ranh giới Clean Architecture.

### 2.2. Kiến trúc Frontend Feature-Sliced (React 18 + TypeScript)

Thay vì chia thư mục kiểu cũ theo loại tệp (`components/`, `pages/`, `services/` dễ phình to), Frontend được tổ chức theo lát cắt tính năng (**Feature-Sliced Design**) dưới `frontend/src/`:
- **`src/api/`**: Duy nhất một `axiosClient.ts` tập trung xử lý tự động gắn Bearer JWT, cơ chế hàng đợi khóa (`isRefreshing` + `failedQueue`) cho Refresh Token Rotation và chuẩn hóa thông điệp lỗi từ `ApiResponse<T>`. Cấm component gọi trực tiếp `fetch` hay `axios` thô.
- **`src/store/`**: Quản lý trạng thái toàn cục siêu gọn với **Zustand 5** (`authStore.ts`, `notificationStore.ts`, `toastStore.ts`).
- **`src/routes/`**: `AppRoutes.tsx` và `RoleGuard.tsx` phân tách rõ 4 cổng trên khung dùng chung `<DnuPortalShell />` (Cổng Admin `/admin/*`, Cổng Chủ nhiệm SK `/manager/*`, Cổng Người Soát Vé `/scanner/*`, Cổng Sinh viên `/events` & `/student/*`) cùng cửa ngõ Login-First `/login` và xác thực công khai `/verify/:code`.
- **`src/features/<feature-name>/`**: Mỗi phân hệ (`auth`, `events`, `registrations`, `checkin`, `drl`, `certificates`, `appeals`, `admin-dashboard`) tự đóng gói trọn vẹn `api.ts`, `types.ts`, `components/`, và `pages/`. Thiết kế Mobile-First với Tailwind CSS để sinh viên mở Camera (`html5-qrcode`) và GPS mượt mà trên điện thoại.

---

## 3. Các Quyết định Thiết kế Kiến trúc (Architectural Decision Records — ADR)

### ADR-01: Tại sao kết hợp `SELECT ... FOR UPDATE` + PostgreSQL `xmin` + `CHECK` Constraint để chống Overbooking?

- **Bối cảnh (Context):** Sự kiện có sức chứa cố định `MaxCapacity` (ví dụ 100 ghế). Khi sự kiện "nóng" mở đăng ký hoặc còn 1 suất cuối, hàng chục đến hàng trăm sinh viên cùng bấm nút *Đăng ký* trong cùng một thời điểm. Nếu chỉ kiểm tra `if (ev.RegisteredCount < ev.MaxCapacity)` theo kiểu đọc-rồi-ghi thông thường (Check-Then-Act) trên mức cô lập mặc định `READ COMMITTED`, nhiều giao dịch sẽ cùng đọc thấy `RegisteredCount = 99`, cùng tăng lên `100` và ghi đè nhau (Lost Update), dẫn đến cấp thừa vé (Overbooking).
- **Các phương án đã xem xét:**
  1. *Chỉ dùng khóa bộ nhớ ứng dụng (`lock` / `SemaphoreSlim` trong C#):* Thất bại ngay khi triển khai đa instance (Horizontal Scaling nhiều container Backend).
  2. *Chỉ dùng Optimistic Concurrency (`xmin` / `RowVersion`):* Dưới tranh chấp cao (100 request tranh 1 suất cuối), 99 request sẽ đồng loạt fail `DbUpdateConcurrencyException`, gây bão retry và lãng phí tài nguyên CPU/IO.
  3. *Nâng mức cô lập toàn cục lên `SERIALIZABLE`:* Tăng tỷ lệ lỗi serialization failure trên diện rộng không cần thiết.
  4. *Dùng Distributed Lock trên Redis (Redlock):* Tăng thêm thành phần hạ tầng vận hành và rủi ro mất đồng bộ khi failover giữa Redis và PostgreSQL.
- **Quyết định (Decision):** Áp dụng chiến lược **Phòng thủ chiều sâu 3 lớp (3-Layer Defense-in-Depth)** ngay trên PostgreSQL:
  1. **Lớp 1 — Khóa hàng bi quan (`SELECT * FROM events WHERE "Id" = {id} FOR UPDATE`):** Đặt trong `EventRepository.GetByIdForUpdateAsync` bên trong PostgreSQL Transaction. Mọi yêu cầu đăng ký/hủy cùng sự kiện được tuần tự hóa chính xác trên đúng **1 bản ghi `events` duy nhất** (không khóa toàn bảng, không ảnh hưởng sự kiện khác). Suất cuối cùng được cấp cho giao dịch vào trước, 9 giao dịch đến sau đọc ngay giá trị mới nhất (`RegisteredCount == MaxCapacity`) và chuyển mượt sang `Waitlisted` mà không bị lỗi retry hàng loạt.
  2. **Lớp 2 — Kiểm soát đồng thời lạc quan bằng cột hệ thống PostgreSQL `xmin` (`builder.UseXminAsConcurrencyToken()`):** Là lưới an toàn thứ hai trong trường hợp một luồng cập nhật sự kiện khác (ví dụ `UpdateEventAsync` hoặc bất kỳ nơi nào quên gọi `FOR UPDATE`) cùng sửa `events`. EF Core tự động sinh `WHERE "Id" = @id AND xmin = @expected_xmin`; nếu sai lệch sẽ ném `DbUpdateConcurrencyException` → `UnitOfWork` chuyển thành `ConflictException("CONCURRENCY_CONFLICT")` và `RegistrationService` tự retry tối đa 3 lần với backoff `25ms * attempt`.
  3. **Lớp 3 — Ràng buộc bất biến ở tầng Cơ sở dữ liệu (`CK_events_capacity`):**
     `"MaxCapacity" > 0 AND "RegisteredCount" >= 0 AND "RegisteredCount" <= "MaxCapacity"`. Ngay cả khi có lỗi logic lập trình nghiêm trọng, PostgreSQL vẫn từ chối commit dữ liệu sai lệch.
- **Hệ quả & Kiểm chứng:** Đảm bảo tính nhất quán mạnh (Strong Consistency) ngay cả khi mở rộng nhiều container Backend; thời gian giữ khóa rất ngắn do toàn bộ thao tác gửi email đã được tách ra **sau khi Commit Transaction**. Đã kiểm chứng thực nghiệm với **100 luồng sinh viên đồng thời** tranh **10 suất** trên PostgreSQL 16 thật → đúng `10 Confirmed`, `90 Waitlisted`, `Overbooking = 0`, `HTTP 500 = 0` trong `1.907s` (`52.45 req/s`).

---

### ADR-02: Tại sao thiết kế QR động Stateless bằng HMAC-SHA256 theo cửa sổ thời gian 30s mà không cần Redis?

- **Bối cảnh (Context):** Cần chống triệt để tình trạng sinh viên chụp ảnh mã QR điểm danh gửi qua Zalo/Messenger cho bạn bè ở nhà quét hộ, trong khi vẫn phải chịu tải hàng trăm sinh viên quét cùng lúc trong 2 phút đầu giờ hội trường.
- **Các phương án đã xem xét:**
  1. *Sinh chuỗi UUID ngẫu nhiên mỗi 30s và lưu vào Redis hoặc bảng PostgreSQL với TTL 30s:* Khi 300 sinh viên quét cùng lúc, mọi request phải truy vấn DB/Redis để tìm và kiểm tra hạn mã QR; nếu lưu trong PostgreSQL sẽ gây ghi/xóa (write amplification + table bloat/VACUUM) liên tục mỗi 30 giây cho mỗi sự kiện đang diễn ra; nếu dùng Redis lại phải bổ sung thêm dịch vụ hạ tầng mới.
  2. *TOTP chuẩn 6 chữ số (RFC 6238):* Chỉ có 1 triệu tổ hợp (`000000..999999`), dễ bị dò brute-force nếu không có rate-limit chặt và không mang theo ngữ cảnh `EventId` hay `CheckType` (`CheckIn` vs `CheckOut`).
- **Quyết định (Decision):** Thiết kế giao thức **Stateless Time-Windowed HMAC-SHA256 Token** trong `QrSecurityService`:
  - Mỗi sự kiện khi tạo mới được cấp một khóa bí mật đối xứng 256-bit ngẫu nhiên (`Event.HmacSecretKey`, 64 ký tự Hex lưu trong DB).
  - Chia trục thời gian Unix UTC thành các cửa sổ cố định **30 giây**: `W = floor(UnixTimeSeconds / 30)`.
  - Payload ký: `"{EventId:N}:{W}:{CheckType}"` (gắn chặt cả mã sự kiện, cửa sổ thời gian và loại thao tác `CheckIn`/`CheckOut`).
  - Mã QR động có định dạng: `"{EventId:N}|{W}|{CheckType}|{Base64Url(HMACSHA256(HmacSecretKey, payload))}"`.
  - Khi xác thực: chỉ chấp nhận `parsed.TimeWindow == currentWindow || parsed.TimeWindow == currentWindow - 1` (chấp nhận cửa sổ liền kề để bù 1–3 giây độ trễ mạng/thời gian sinh viên hướng camera, tức thời gian sống tối đa 30–60 giây) và đối chiếu chữ ký bằng `CryptographicOperations.FixedTimeEquals` (thời gian hằng số, chống Timing Attack).
- **Hệ quả & Đánh đổi:**
  - **Ưu điểm:** Hoàn toàn **Stateless** — không cần Redis, không phát sinh bất kỳ thao tác `INSERT`/`DELETE` mã QR nào vào PostgreSQL; độ phức tạp xác thực `O(1)` CPU (~micro-giây); chặn hoàn toàn hành vi giả mạo đổi `CheckIn` thành `CheckOut` hoặc dùng mã của sự kiện A sang sự kiện B (đã kiểm chứng trong `DynamicQrSecurityTests`).
  - **Đánh đổi & Biện pháp kiểm soát:** Phụ thuộc đồng bộ đồng hồ UTC trên máy chủ Backend (NTP); giải quyết tốt vì mọi API tạo và kiểm tra QR đều chạy trên cụm Backend đồng bộ NTP và có cửa sổ dung sai `W - 1`.

---

### ADR-03: Tại sao dùng `Hangfire.PostgreSql` thay vì tách thêm Message Broker ngoài (RabbitMQ / Kafka / Redis)?

- **Bối cảnh (Context):** Hệ thống cần xử lý đáng tin cậy các tác vụ định kỳ và tác vụ nền kéo dài: nhắc lịch trước 24h & 1h (`EventReminderJob`), quét sự kiện kết thúc trừ điểm No-Show (`NoShowPenaltyJob`), render PDF QuestPDF (`CertificateGenerationJob`) và gửi thông báo/email hàng loạt.
- **Các phương án đã xem xét:**
  1. *`IHostedService` / `BackgroundService` thuần của .NET:* Mất hoàn toàn trạng thái hàng đợi nếu container khởi động lại; không có cơ chế retry tự động, không có distributed lock khi chạy nhiều replica Backend (gây chạy trùng job), và không có giao diện giám sát (Dashboard).
  2. *Tách thêm RabbitMQ / Apache Kafka + Worker Service riêng (hoặc Hangfire + Redis):* Quá cồng kềnh (over-engineering) cho quy mô hệ thống cấp trường đại học (10.000–30.000 sinh viên), làm tăng chi phí RAM/container, thêm điểm lỗi đơn (SPOF) và độ phức tạp triển khai vận hành tại phòng máy nhà trường.
- **Quyết định (Decision):** Sử dụng **`Hangfire.PostgreSql`** lưu trữ hàng đợi công việc trên **schema riêng biệt `hangfire`** (tách biệt hoàn toàn khỏi schema nghiệp vụ `public`) ngay trong cụm **PostgreSQL 16** sẵn có.
- **Hệ quả & Đánh đổi:**
  - **Ưu điểm:** Kế thừa ngay tính bền vững ACID và chiến lược backup/restore của PostgreSQL (không mất job khi container restart); cung cấp sẵn cơ chế tự động thử lại (Automatic Retry với exponential backoff), khóa phân tán trên DB chống chạy trùng khi mở rộng đa node, và giao diện trực quan `/hangfire` (chỉ mở cho `Admin` trên Production). Kiến trúc triển khai Docker Compose tinh gọn chỉ gồm 4 container (`postgres`, `backend`, `frontend`, `nginx`).
  - **Đánh đổi:** Không phù hợp cho bài toán streaming hàng trăm nghìn thông điệp/giây như Kafka; nhưng với tải sự kiện đại học (vài trăm đến vài nghìn job/ngày), PostgreSQL chịu tải dư dả với độ trễ polling vài giây là hoàn toàn lý tưởng. Nếu tương lai cần tách Broker, lớp `IBackgroundJobScheduler` trong `Application` cho phép hoán đổi sạch sẽ.

---

### ADR-04: Tại sao dùng Filtered Unique Index (`"Status" <> 'Cancelled'`) và cột `jsonb` cho khảo sát?

- **Bối cảnh (Context):** Hai yêu cầu nghiệp vụ đặc thù nảy sinh ở bảng `registrations` và `feedbacks`:
  1. *Tại `registrations`:* Sinh viên không được phép đăng ký 2 lần cho cùng 1 sự kiện, **NHƯNG** nếu sinh viên đã hủy vé trước hạn (`Status = 'Cancelled'`) rồi đổi ý muốn đăng ký lại, hệ thống phải cho phép đăng ký mới mà vẫn **giữ nguyên bản ghi đã hủy** để phục vụ thống kê tỷ lệ hủy và kiểm toán.
  2. *Tại `feedbacks`:* Mỗi loại sự kiện (Hội thảo kỹ thuật, Hiến máu tình nguyện, Hội thao, Talkshow doanh nghiệp) có thể có bộ câu hỏi khảo sát mở rộng khác nhau; bảng cứng nhiều cột `Question1..Question20` vừa lãng phí NULL vừa đòi hỏi migration mỗi khi BTC đổi câu hỏi.
- **Quyết định (Decision):** Khai thác triệt để hai tính năng thế mạnh của **PostgreSQL 16**:
  1. **Partial / Filtered Unique Index trên `registrations`:**
     ```sql
     CREATE UNIQUE INDEX "UX_registrations_event_student_active"
     ON registrations ("EventId", "StudentId")
     WHERE "Status" <> 'Cancelled';
     ```
     Tương tự áp dụng cho `UX_users_student_code WHERE "StudentCode" IS NOT NULL` (Admin/EventManager không có MSSV vẫn để `NULL` không xung đột) và `UX_registrations_ticket_code WHERE "TicketCode" IS NOT NULL` (Waitlisted chưa có mã vé để `NULL`).
  2. **Kiểu dữ liệu nhị phân `jsonb` trên `feedbacks."SurveyAnswers"`:** Lưu trữ cấu trúc khóa-giá trị linh hoạt cho các câu hỏi khảo sát động ở dạng nhị phân đã parse sẵn (hiệu quả hơn `text`/`json` thuần), hỗ trợ truy vấn thống kê trực tiếp bằng toán tử PostgreSQL (`->`, `->>`, `@>`) và đánh chỉ mục GIN khi cần phân tích sâu dữ liệu khảo sát toàn trường.
- **Hệ quả:** Đạt được cả **toàn vẹn tuyệt đối ở tầng DB** (chống double-click tạo 2 vé song song), **bảo toàn dấu vết lịch sử hủy vé (Audit Trail)** và **tính linh hoạt Schema-on-Read** cho khảo sát mà không cần triển khai thêm CSDL NoSQL (MongoDB).

---

## 4. Sơ đồ Thực thể Liên kết đầy đủ (ERD — 17 bảng)

Hệ thống sở hữu **17 bảng nghiệp vụ** trong schema `public` của PostgreSQL 16 (bên cạnh schema `hangfire` do `Hangfire.PostgreSql` tự quản lý). Toàn bộ bảng nghiệp vụ kế thừa khóa chính `uuid` (`BaseEntity.Id`) cùng dấu thời gian kiểm toán `CreatedAt`, `UpdatedAt`.

```mermaid
erDiagram
    FACULTIES ||--o{ USERS : "co_thanh_vien"
    FACULTIES ||--o{ EVENTS : "chu_tri_su_kien"
    FACULTIES ||--o{ FACULTY_FOLLOWERS : "duoc_theo_doi"
    USERS ||--o{ FACULTY_FOLLOWERS : "theo_doi_khoa"

    SEMESTERS ||--o{ EVENTS : "chua_su_kien"
    DRL_CATEGORIES ||--o{ EVENTS : "phan_loai_drl"
    USERS ||--o{ EVENTS : "chu_nhiem_phu_trach"

    EVENTS ||--o{ EVENT_SCANNER_ASSIGNMENTS : "phan_cong_soat_ve"
    USERS ||--o{ EVENT_SCANNER_ASSIGNMENTS : "truc_soat_ve"

    EVENTS ||--o{ EVENT_APPROVAL_LOGS : "co_lich_su_duyet"
    USERS ||--o{ EVENT_APPROVAL_LOGS : "thuc_hien_duyet"

    EVENTS ||--o{ REGISTRATIONS : "co_luot_dang_ky"
    USERS ||--o{ REGISTRATIONS : "dang_ky_tham_gia"

    REGISTRATIONS ||--o| CHECK_INS : "co_diem_danh"
    REGISTRATIONS ||--o| FEEDBACKS : "co_khao_sat"
    REGISTRATIONS ||--o| CERTIFICATES : "duoc_cap_chung_nhan"
    REGISTRATIONS ||--o| ABSENCE_APPEALS : "co_don_giai_trinh"

    USERS ||--o{ ABSENCE_APPEALS : "nop_hoac_duyet_giai_trinh"
    USERS ||--o{ REPUTATION_LOGS : "co_so_cai_uy_tin"
    EVENTS ||--o{ REPUTATION_LOGS : "lien_quan_su_kien"
    ABSENCE_APPEALS ||--o{ REPUTATION_LOGS : "hoan_diem_tu_giai_trinh"

    EVENTS ||--o{ SUSPICIOUS_CHECK_IN_LOGS : "ghi_nhan_nghi_van"
    USERS ||--o{ SUSPICIOUS_CHECK_IN_LOGS : "sinh_vien_bi_canh_bao"
    REGISTRATIONS ||--o{ SUSPICIOUS_CHECK_IN_LOGS : "ve_bi_canh_bao"

    USERS ||--o{ NOTIFICATIONS : "nhan_thong_bao"
    USERS ||--o{ REFRESH_TOKENS : "so_huu_phien_dang_nhap"

    FACULTIES {
        uuid Id PK
        varchar Code UK
        varchar Name
        varchar Description
        bool IsActive
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }

    EVENT_SCANNER_ASSIGNMENTS {
        uuid Id PK
        uuid EventId FK
        uuid ScannerUserId FK
        uuid AssignedByUserId FK
        timestamptz CreatedAt
    }

    USERS {
        uuid Id PK
        varchar StudentCode UK
        varchar Email UK
        varchar PasswordHash
        varchar FullName
        varchar PhoneNumber
        varchar AvatarUrl
        varchar Role
        uuid FacultyId FK
        int ReputationScore
        timestamptz LockedUntil
        bool IsActive
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }

    REFRESH_TOKENS {
        uuid Id PK
        uuid UserId FK
        varchar Token UK
        timestamptz ExpiresAt
        timestamptz RevokedAt
        varchar ReplacedByToken
        timestamptz CreatedAt
    }

    SEMESTERS {
        uuid Id PK
        varchar Code UK
        varchar Name
        varchar AcademicYear
        date StartDate
        date EndDate
        bool IsCurrent
        bool IsLocked
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }

    DRL_CATEGORIES {
        uuid Id PK
        varchar Code UK
        varchar Name
        varchar Description
        int MaxPoints
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }

    EVENTS {
        uuid Id PK
        varchar Title
        text Description
        varchar PosterUrl
        timestamptz StartTime
        timestamptz EndTime
        timestamptz RegistrationDeadline
        varchar LocationName
        double Latitude
        double Longitude
        int CheckInRadiusMeters
        int MaxCapacity
        int RegisteredCount
        int DrlPoints
        varchar Status
        bool RequireCheckOut
        varchar HmacSecretKey
        varchar RejectionReason
        bool Reminder24hSent
        bool Reminder1hSent
        uuid FacultyId FK
        uuid ManagerUserId FK
        uuid DrlCategoryId FK
        uuid SemesterId FK
        uuid CreatedByUserId FK
        xid xmin
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }

    EVENT_APPROVAL_LOGS {
        uuid Id PK
        uuid EventId FK
        uuid ActorUserId FK
        varchar Action
        varchar Note
        timestamptz CreatedAt
    }

    REGISTRATIONS {
        uuid Id PK
        uuid EventId FK
        uuid StudentId FK
        varchar Status
        varchar TicketCode UK
        timestamptz RegisteredAt
        timestamptz CancelledAt
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }

    CHECK_INS {
        uuid Id PK
        uuid RegistrationId FK
        timestamptz CheckInTime
        timestamptz CheckOutTime
        double Latitude
        double Longitude
        double CheckOutLatitude
        double CheckOutLongitude
        varchar DeviceFingerprintHash
        varchar CheckInMethod
        uuid VerifiedByUserId FK
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }

    FEEDBACKS {
        uuid Id PK
        uuid RegistrationId FK
        int Rating
        varchar Comment
        bool IsAnonymous
        jsonb SurveyAnswers
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }

    CERTIFICATES {
        uuid Id PK
        uuid RegistrationId FK
        varchar VerificationCode UK
        varchar PdfUrl
        timestamptz IssuedAt
        timestamptz CreatedAt
    }

    NOTIFICATIONS {
        uuid Id PK
        uuid UserId FK
        varchar Title
        varchar Content
        varchar Type
        bool IsRead
        varchar ReferenceUrl
        timestamptz CreatedAt
    }

    REPUTATION_LOGS {
        uuid Id PK
        uuid UserId FK
        int Delta
        int ScoreBefore
        int ScoreAfter
        varchar ReasonCode
        varchar Description
        uuid ReferenceEventId FK
        uuid ReferenceAppealId FK
        uuid ActorUserId FK
        timestamptz CreatedAt
    }

    ABSENCE_APPEALS {
        uuid Id PK
        uuid RegistrationId FK
        uuid StudentId FK
        uuid EventId FK
        varchar Reason
        varchar EvidenceUrl
        varchar Status
        uuid ReviewedByUserId FK
        varchar ReviewNote
        timestamptz ReviewedAt
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }

    FACULTY_FOLLOWERS {
        uuid Id PK
        uuid FacultyId FK
        uuid StudentId FK
        timestamptz CreatedAt
    }

    SUSPICIOUS_CHECK_IN_LOGS {
        uuid Id PK
        uuid EventId FK
        uuid RegistrationId FK
        uuid StudentId FK
        varchar DeviceFingerprintHash
        varchar AttemptType
        varchar DetailMessage
        double Latitude
        double Longitude
        double DistanceMeters
        timestamptz CreatedAt
    }
```

---

## 5. Từ điển Dữ liệu chi tiết (Data Dictionary — PostgreSQL 16)

> **Quy ước chung:** Mọi bảng kế thừa `BaseEntity` đều có cột `Id uuid PRIMARY KEY`, `CreatedAt timestamptz NOT NULL`, `UpdatedAt timestamptz NULL`. Mọi cột Enum được lưu dạng chuỗi đọc được (`HasConversion<string>()`, `varchar(32..40)`) để tăng tính tự mô tả khi truy vấn kiểm toán và báo cáo SQL.

### Bảng 1: `faculties` (Danh mục Khoa / Viện)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh duy nhất của Khoa/Viện. |
| `Code` | `varchar(32)` | `UNIQUE (UX_faculties_code), NOT NULL` | Mã khoa viết tắt (ví dụ: `CNTT`, `KT`, `NN`). |
| `Name` | `varchar(200)` | `NOT NULL` | Tên đầy đủ của Khoa/Viện. |
| `Description` | `varchar(1000)` | `NULL` | Mô tả các chuyên ngành đào tạo trực thuộc. |
| `CreatedAt`, `UpdatedAt` | `timestamptz` | `NOT NULL / NULL` | Thời điểm tạo và cập nhật gần nhất (UTC). |

### Bảng 2: `event_scanner_assignments` (Phân công Người Soát Vé theo Từng Sự kiện)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh bản ghi phân công soát vé. |
| `EventId` | `uuid` | `FK -> events(Id) ON DELETE CASCADE, NOT NULL` | Sự kiện được bố trí nhân sự soát vé. |
| `ScannerUserId` | `uuid` | `FK -> users(Id) ON DELETE CASCADE, NOT NULL` | Tài khoản có vai trò `TicketScanner` được giao trực sự kiện (Unique Composite `(EventId, ScannerUserId)`). |
| `AssignedByUserId` | `uuid` | `FK -> users(Id) ON DELETE SET NULL, NULL` | `Admin` hoặc `EventManager` thực hiện phân công. |
| `CreatedAt` | `timestamptz` | `NOT NULL` | Thời điểm phân công. |

### Bảng 3: `users` (Người dùng hệ thống — 4 Vai trò DNU)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh người dùng (lưu trong JWT claim `sub`). |
| `StudentCode` | `varchar(32)` | `UNIQUE PARTIAL (WHERE "StudentCode" IS NOT NULL), NULL` | Mã số sinh viên / Mã nhân sự (ví dụ: `1671020001`, `NV202601`). `NULL` với Admin. |
| `Email` | `varchar(256)` | `UNIQUE (UX_users_email), NOT NULL` | Email đăng nhập duy nhất `@dainam.edu.vn` (chuẩn hóa chữ thường). |
| `PasswordHash` | `varchar(512)` | `NOT NULL` | Chuỗi băm mật khẩu BCrypt (`BCrypt.Net-Next`). |
| `FullName` | `varchar(150)` | `NOT NULL` | Họ và tên đầy đủ (in trên Chứng nhận và Excel ĐRL). |
| `PhoneNumber` | `varchar(25)` | `NULL` | Số điện thoại liên hệ khẩn cấp. |
| `AvatarUrl` | `varchar(500)` | `NULL` | Ảnh đại diện người dùng. |
| `Role` | `varchar(32)` | `NOT NULL` | Đúng 4 vai trò chuẩn: `Admin`, `EventManager`, `TicketScanner`, `Student`. |
| `FacultyId` | `uuid` | `FK -> faculties(Id) ON DELETE SET NULL` | Khoa / Phòng ban của sinh viên hoặc cán bộ (`CNTT`, `QTKD`, `YD`, `CTSV`). |
| `ReputationScore` | `integer` | `NOT NULL, DEFAULT 100, CHECK (0..100)` | Điểm uy tín hiện hành của sinh viên (`CK_users_reputation_score`). |
| `LockedUntil` | `timestamptz` | `NULL` | Mốc thời gian hết hạn tạm khóa quyền đăng ký (nếu điểm `< 55`). |
| `IsActive` | `boolean` | `NOT NULL, DEFAULT true` | Cho phép đăng nhập/điểm danh hay đã bị khóa bởi Admin. |

### Bảng 4: `refresh_tokens` (Quản lý phiên & Xoay vòng Token)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh bản ghi token. |
| `UserId` | `uuid` | `FK -> users(Id) ON DELETE CASCADE, NOT NULL` | Chủ sở hữu phiên đăng nhập. |
| `Token` | `varchar(256)` | `UNIQUE (UX_refresh_tokens_token), NOT NULL` | Chuỗi ngẫu nhiên 48 bytes Base64Url. |
| `ExpiresAt` | `timestamptz` | `NOT NULL` | Hạn sử dụng (14 ngày từ lúc phát hành). |
| `RevokedAt` | `timestamptz` | `NULL` | Mốc thời điểm token bị thu hồi (đăng xuất hoặc đã xoay vòng). |
| `ReplacedByToken` | `varchar(256)` | `NULL` | Chuỗi token kế nhiệm trong chuỗi Rotation (phục vụ phát hiện tái sử dụng trộm). |

### Bảng 5: `semesters` (Quản lý Học kỳ & Chốt sổ ĐRL — Bảng mở rộng)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh Học kỳ. |
| `Code` | `varchar(32)` | `UNIQUE (UX_semesters_code), NOT NULL` | Mã học kỳ chuẩn (ví dụ: `HK1-2026-2027`, `HK2-2026-2027`). |
| `Name` | `varchar(150)` | `NOT NULL` | Tên hiển thị (ví dụ: *"Học kỳ I — Năm học 2026–2027"*). |
| `AcademicYear` | `varchar(20)` | `NOT NULL` | Năm học (ví dụ: `2026-2027`). |
| `StartDate` | `date` | `NOT NULL` | Ngày bắt đầu học kỳ. |
| `EndDate` | `date` | `NOT NULL, CHECK ("EndDate" > "StartDate")` | Ngày kết thúc học kỳ. |
| `IsActive` | `boolean` | `NOT NULL, DEFAULT false` | Cờ học kỳ hiện hành (Filtered Unique Index đảm bảo tối đa 1 kỳ `IsActive = true`). |
| `IsClosed` | `boolean` | `NOT NULL, DEFAULT false` | Cờ chốt sổ cuối kỳ — khi `true`, đóng băng toàn bộ ĐRL của kỳ này. |
| `ClosedAt` | `timestamptz` | `NULL` | Thời điểm Admin chốt sổ học kỳ. |
| `ClosedByUserId` | `uuid` | `FK -> users(Id) ON DELETE SET NULL, NULL` | Tài khoản Admin thực hiện chốt sổ. |

### Bảng 6: `drl_categories` (Danh mục Tiêu chí Điểm rèn luyện)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh nhóm tiêu chí ĐRL. |
| `Code` | `varchar(32)` | `UNIQUE (UX_drl_categories_code), NOT NULL` | Mã tiêu chí theo Thông tư 16 (ví dụ: `TC1`, `TC2`, `TC3`, `TC4`). |
| `Name` | `varchar(250)` | `NOT NULL` | Tên tiêu chí (ví dụ: *Ý thức tham gia học tập & NCKH*). |
| `Description` | `varchar(1000)` | `NULL` | Diễn giải các nhóm hoạt động thuộc tiêu chí. |
| `MaxPoints` | `integer` | `NOT NULL, CHECK ("MaxPoints" > 0)` | Mức điểm trần tối đa được cộng trong một Học kỳ (`CK_drl_categories_max_points`). |

### Bảng 7: `events` (Sự kiện sinh viên — Bảng trung tâm xử lý Concurrency)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh sự kiện. |
| `Title` | `varchar(250)` | `NOT NULL` | Tên sự kiện. |
| `Description` | `text` | `NOT NULL` | Nội dung chi tiết, lịch trình, diễn giả. |
| `PosterUrl` | `varchar(500)` | `NULL` | Đường dẫn ảnh poster đã qua kiểm tra Magic Bytes. |
| `StartTime`, `EndTime` | `timestamptz` | `NOT NULL, CHECK ("EndTime" > "StartTime")` | Khung giờ tổ chức sự kiện (UTC). |
| `RegistrationDeadline` | `timestamptz` | `NOT NULL, CHECK (<= "StartTime")` | Hạn chót đăng ký (`CK_events_time_range`). |
| `LocationName` | `varchar(250)` | `NOT NULL` | Tên địa điểm/hội trường (dùng kiểm tra xung đột lịch). |
| `Latitude`, `Longitude` | `double precision` | `NULL` | Tọa độ WGS-84 của hội trường phục vụ tính khoảng cách GPS Haversine. |
| `CheckInRadiusMeters` | `integer` | `NOT NULL, DEFAULT 100, CHECK (> 0)` | Bán kính cho phép điểm danh GPS (mét). |
| `MaxCapacity` | `integer` | `NOT NULL, CHECK (> 0)` | Sức chứa tối đa sinh viên tham dự. |
| `RegisteredCount` | `integer` | `NOT NULL, DEFAULT 0, CHECK (0 <= RegisteredCount <= MaxCapacity)` | Số suất đã xác nhận (`CK_events_capacity`). |
| `DrlPoints` | `integer` | `NOT NULL, DEFAULT 0, CHECK (>= 0)` | Số điểm ĐRL cộng cho sinh viên hoàn thành (`Attended`). |
| `Status` | `varchar(32)` | `NOT NULL` | Trạng thái: `Draft`, `Pending`, `Approved`, `Rejected`, `Cancelled`, `Completed`. |
| `RequireCheckOut` | `boolean` | `NOT NULL, DEFAULT false` | Bật/tắt chế độ bắt buộc Check-out kiểm soát 50% thời lượng. |
| `HmacSecretKey` | `varchar(256)` | `NOT NULL` | Khóa bí mật 256-bit riêng cho từng sự kiện để ký QR động 30s. |
| `RejectionReason` | `varchar(1000)` | `NULL` | Lý do từ chối duyệt (ẩn hoàn toàn với Guest/Student/TicketScanner). |
| `Reminder24hSent`, `Reminder1hSent` | `boolean` | `NOT NULL, DEFAULT false` | Cờ lũy đẳng của `EventReminderJob` chống gửi email nhắc lịch trùng. |
| `FacultyId` | `uuid` | `FK -> faculties(Id) ON DELETE RESTRICT, NOT NULL` | Khoa / Phòng ban chủ trì sự kiện cấp Trường DNU. |
| `ManagerUserId` | `uuid` | `FK -> users(Id) ON DELETE RESTRICT, NOT NULL` | **Chủ nhiệm Sự kiện (`EventManager` hoặc `Admin`)** chịu trách nhiệm chính (dùng kiểm tra chống IDOR). |
| `DrlCategoryId` | `uuid` | `FK -> drl_categories(Id) ON DELETE RESTRICT, NOT NULL` | Nhóm tiêu chí ĐRL của sự kiện. |
| `SemesterId` | `uuid` | `FK -> semesters(Id) ON DELETE RESTRICT, NOT NULL` | Học kỳ tính điểm rèn luyện cho sự kiện. |
| `CreatedByUserId` | `uuid` | `FK -> users(Id) ON DELETE RESTRICT, NOT NULL` | Người khởi tạo sự kiện. |
| `xmin` *(System Column)* | `xid` | `Concurrency Token` | Cột hệ thống PostgreSQL tự tăng mỗi giao dịch `UPDATE`, dùng chống Lost Update. |

### Bảng 8: `event_approval_logs` (Nhật ký Kiểm duyệt & Trạng thái Sự kiện)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh bản ghi kiểm toán. |
| `EventId` | `uuid` | `FK -> events(Id) ON DELETE RESTRICT, NOT NULL` | Sự kiện được tác động. |
| `ActorUserId` | `uuid` | `FK -> users(Id) ON DELETE RESTRICT, NOT NULL` | Người thực hiện hành động (`EventManager` / `Admin`). |
| `Action` | `varchar(32)` | `NOT NULL` | Hành động: `CreatedDraft`, `Submitted`, `Approved`, `Rejected`, `Cancelled`, `Resubmitted`. |
| `Note` | `varchar(1000)` | `NULL` | Lý do từ chối/hủy hoặc cảnh báo trùng lịch địa điểm lúc duyệt. |
| `CreatedAt` | `timestamptz` | `NOT NULL` | Mốc thời gian bất biến của hành động. |

### Bảng 9: `registrations` (Vé đăng ký & Hàng chờ FIFO)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh lượt đăng ký. |
| `EventId` | `uuid` | `FK -> events(Id) ON DELETE RESTRICT, NOT NULL` | Sự kiện được đăng ký. |
| `StudentId` | `uuid` | `FK -> users(Id) ON DELETE RESTRICT, NOT NULL` | Sinh viên đăng ký. |
| `Status` | `varchar(32)` | `NOT NULL` | 6 trạng thái thống nhất: `Confirmed`, `Waitlisted`, `Cancelled`, `Attended`, `NoShow`, `Excused`. |
| `TicketCode` | `varchar(64)` | `UNIQUE PARTIAL (WHERE "TicketCode" IS NOT NULL), NULL` | Mã vé điện tử `DNU-yyMMdd-XXXXXXXXXX` (`NULL` khi `Waitlisted`). |
| `RegisteredAt` | `timestamptz` | `NOT NULL` | Thời điểm đăng ký (khóa sắp xếp FIFO cho `WaitlistPromotionService`). |
| `CancelledAt` | `timestamptz` | `NULL` | Thời điểm hủy vé (nếu có). |

### Bảng 10: `check_ins` (Bản ghi Điểm danh Check-in & Check-out)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh bản ghi điểm danh. |
| `RegistrationId` | `uuid` | `FK -> registrations(Id) ON DELETE CASCADE, UNIQUE` | Quan hệ 1–1 với lượt đăng ký (`UX_check_ins_registration_id`). |
| `CheckInTime` | `timestamptz` | `NOT NULL` | Thời điểm Check-in đầu giờ. |
| `CheckOutTime` | `timestamptz` | `NULL` | Thời điểm Check-out cuối giờ (nếu `RequireCheckOut = true`). |
| `Latitude`, `Longitude` | `double precision` | `NULL` | Tọa độ GPS sinh viên tại thời điểm Check-in (Số 1 Phố Xốm). |
| `CheckOutLatitude`, `CheckOutLongitude` | `double precision` | `NULL` | Tọa độ GPS sinh viên tại thời điểm Check-out. |
| `DeviceFingerprintHash` | `varchar(128)` | `NULL` | Mã băm định danh thiết bị dùng quét QR động (chặn quét hộ nhiều MSSV trên 1 máy). |
| `CheckInMethod` | `varchar(32)` | `NOT NULL` | Phương thức: `DynamicQr`, `TicketQrScan` (Trạm Soát Vé) hoặc `Manual`. |
| `VerifiedByUserId` | `uuid` | `FK -> users(Id) ON DELETE SET NULL, NULL` | ID của `TicketScanner` / `EventManager` / `Admin` đã xác minh tại cổng (`NULL` nếu SV tự quét QR động). |

### Bảng 11: `feedbacks` (Khảo sát & Đánh giá sau sự kiện)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh bản ghi đánh giá. |
| `RegistrationId` | `uuid` | `FK -> registrations(Id) ON DELETE CASCADE, UNIQUE` | Quan hệ 1–1 (`UX_feedbacks_registration_id`), đảm bảo mỗi vé đánh giá tối đa 1 lần. |
| `Rating` | `integer` | `NOT NULL, CHECK ("Rating" >= 1 AND "Rating" <= 5)` | Điểm đánh giá sao (`CK_feedbacks_rating`). |
| `Comment` | `varchar(2000)` | `NULL` | Góp ý tự do của sinh viên. |
| `IsAnonymous` | `boolean` | `NOT NULL, DEFAULT false` | Cờ ẩn danh: khi `true`, che danh tính sinh viên trên màn hình xem phản hồi của BTC. |
| `SurveyAnswers` | `jsonb` | `NULL` | Payload JSON nhị phân lưu bộ câu hỏi khảo sát động tùy biến theo sự kiện. |

### Bảng 12: `certificates` (Chứng nhận Điện tử PDF có mã QR xác thực)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh chứng nhận. |
| `RegistrationId` | `uuid` | `FK -> registrations(Id) ON DELETE CASCADE, UNIQUE` | Quan hệ 1–1 (`UX_certificates_registration_id`). |
| `VerificationCode` | `varchar(100)` | `UNIQUE (UX_certificates_verification_code), NOT NULL` | Mã xác thực công khai `CERT-YYYY-XXXXXXXXXX` nhúng trong mã QR. |
| `PdfUrl` | `varchar(500)` | `NOT NULL` | Đường dẫn tệp PDF đã render bởi `QuestPDF` (rỗng tạm thời trước khi job hoàn tất). |
| `IssuedAt` | `timestamptz` | `NOT NULL` | Thời điểm cấp chứng nhận. |

### Bảng 13: `notifications` (Thông báo In-App đa sự kiện)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh thông báo. |
| `UserId` | `uuid` | `FK -> users(Id) ON DELETE CASCADE, NOT NULL` | Người nhận thông báo. |
| `Title` | `varchar(200)` | `NOT NULL` | Tiêu đề ngắn gọn. |
| `Content` | `varchar(2000)` | `NOT NULL` | Nội dung chi tiết thông báo. |
| `Type` | `varchar(40)` | `NOT NULL` | Phân loại: `System`, `RegistrationConfirmed`, `WaitlistPromoted`, `EventReminder`, `EventStatusChanged`, `CheckInConfirmed`, `CertificateIssued`, `ReputationUpdated`. |
| `IsRead` | `boolean` | `NOT NULL, DEFAULT false` | Trạng thái đã đọc/chưa đọc. |
| `ReferenceUrl` | `varchar(500)` | `NULL` | Đường dẫn điều hướng nội bộ khi bấm vào thông báo. |

### Bảng 14: `reputation_logs` (Sổ cái Điểm uy tín 2 chiều — Bảng mở rộng)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh bút toán sổ cái (chỉ chèn — Append-only). |
| `UserId` | `uuid` | `FK -> users(Id) ON DELETE CASCADE, NOT NULL` | Sinh viên biến động điểm uy tín. |
| `Delta` | `integer` | `NOT NULL, CHECK ("Delta" <> 0)` | Mức thay đổi có dấu (ví dụ: `-15` No-Show, `+5` Attended, `+15` hoàn điểm duyệt khiếu nại). |
| `ScoreBefore` | `integer` | `NOT NULL, CHECK (0..100)` | Điểm uy tín ngay trước giao dịch. |
| `ScoreAfter` | `integer` | `NOT NULL, CHECK (0..100)` | Điểm uy tín ngay sau giao dịch. |
| `ReasonCode` | `varchar(40)` | `NOT NULL` | Mã lý do: `NoShowPenalty`, `AttendanceReward`, `AppealApprovedRefund`, `AdminAdjustment`. |
| `Description` | `varchar(1000)` | `NOT NULL` | Mô tả chi tiết biến động hiển thị cho sinh viên & kiểm toán. |
| `ReferenceEventId` | `uuid` | `FK -> events(Id) ON DELETE SET NULL, NULL` | Sự kiện liên quan (nếu có). |
| `ReferenceAppealId` | `uuid` | `FK -> absence_appeals(Id) ON DELETE SET NULL, NULL` | Đơn khiếu nại dẫn đến hoàn điểm (nếu có). |
| `ActorUserId` | `uuid` | `FK -> users(Id) ON DELETE SET NULL, NULL` | Admin thực hiện điều chỉnh/duyệt (`NULL` nếu do Hangfire tự động). |

### Bảng 15: `absence_appeals` (Đơn Khiếu nại Vắng mặt có phép — Bảng mở rộng)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh đơn khiếu nại. |
| `RegistrationId` | `uuid` | `FK -> registrations(Id) ON DELETE RESTRICT, UNIQUE` | Vé bị đánh dấu `NoShow` (`UX_absence_appeals_registration_id` — tối đa 1 đơn/vé). |
| `StudentId` | `uuid` | `FK -> users(Id) ON DELETE RESTRICT, NOT NULL` | Sinh viên gửi đơn khiếu nại. |
| `EventId` | `uuid` | `FK -> events(Id) ON DELETE RESTRICT, NOT NULL` | Sự kiện bị vắng mặt (hỗ trợ lọc nhanh theo sự kiện/học kỳ). |
| `Reason` | `varchar(1500)` | `NOT NULL` | Trình bày lý do vắng mặt bất khả kháng (≥ 20 ký tự). |
| `EvidenceUrl` | `varchar(500)` | `NOT NULL` | Đường dẫn tệp minh chứng (ảnh giấy khám bệnh/lịch thi PDF đã kiểm tra Magic Bytes). |
| `Status` | `varchar(32)` | `NOT NULL, DEFAULT 'Pending'` | Trạng thái xét duyệt: `Pending`, `Approved`, `Rejected`. |
| `ReviewedByUserId` | `uuid` | `FK -> users(Id) ON DELETE SET NULL, NULL` | Cán bộ Phòng CTSV xử lý đơn. |
| `ReviewNote` | `varchar(1000)` | `NULL` | Ghi chú phê duyệt hoặc lý do từ chối minh chứng. |
| `ReviewedAt` | `timestamptz` | `NULL` | Thời điểm ra quyết định xét duyệt. |

### Bảng 16: `faculty_followers` (Theo dõi Khoa / Đơn vị — Nhận thông báo sự kiện mới)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh bản ghi theo dõi. |
| `FacultyId` | `uuid` | `FK -> faculties(Id) ON DELETE CASCADE, NOT NULL` | Khoa / Phòng ban được theo dõi. |
| `StudentId` | `uuid` | `FK -> users(Id) ON DELETE CASCADE, NOT NULL` | Sinh viên theo dõi (Composite Unique `(FacultyId, StudentId)`). |
| `CreatedAt` | `timestamptz` | `NOT NULL` | Thời điểm bắt đầu theo dõi. |

### Bảng 17: `suspicious_check_in_logs` (Nhật ký Nghi vấn Gian lận Điểm danh)
| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK, NOT NULL` | Định danh bản ghi cảnh báo an ninh. |
| `EventId` | `uuid` | `FK -> events(Id) ON DELETE CASCADE, NOT NULL` | Sự kiện phát sinh cảnh báo. |
| `RegistrationId` | `uuid` | `FK -> registrations(Id) ON DELETE SET NULL, NULL` | Lượt đăng ký liên quan (nếu xác định được). |
| `StudentId` | `uuid` | `FK -> users(Id) ON DELETE CASCADE, NOT NULL` | Tài khoản sinh viên thực hiện yêu cầu bất thường. |
| `DeviceFingerprintHash` | `varchar(128)` | `NULL` | Mã băm thiết bị trùng lặp khi phát hiện điểm danh hộ. |
| `Latitude`, `Longitude` | `double precision` | `NULL` | Tọa độ GPS gửi lên lúc xảy ra vi phạm. |
| `DistanceMeters` | `double precision` | `NULL` | Khoảng cách Haversine tính được (mét) vượt ngưỡng. |
| `AttemptType` | `varchar(40)` | `NOT NULL` | Loại vi phạm: `DeviceSharedAttempt`, `OutOfGpsRadius`, `LowGpsAccuracy`. |
| `DetailMessage` | `varchar(1000)` | `NOT NULL` | Mô tả chi tiết (ví dụ: *"Thiết bị đã điểm danh cho 1671020001 trước đó"*). |
| `CreatedAt` | `timestamptz` | `NOT NULL` | Thời điểm phát hiện bất thường. |

---

## 6. Chiến lược Chỉ mục (Indexes), Ràng buộc Kiểm tra (Check Constraints) và Toàn vẹn Tham chiếu

| Loại tối ưu | Tên Index / Constraint | Bảng & Cột áp dụng | Mục đích kỹ thuật |
| :--- | :--- | :--- | :--- |
| **Filtered Unique Index** | `UX_registrations_event_student_active` | `registrations (EventId, StudentId) WHERE "Status" <> 'Cancelled'` | Chống đăng ký kép tuyệt đối nhưng cho phép đăng ký lại sau khi hủy. |
| **Filtered Unique Index** | `UX_registrations_ticket_code` | `registrations (TicketCode) WHERE "TicketCode" IS NOT NULL` | Tra cứu mã vé `O(log N)` tại Trạm Soát Vé; cho phép nhiều dòng `Waitlisted` có `NULL`. |
| **Filtered Unique Index** | `UX_users_student_code` | `users (StudentCode) WHERE "StudentCode" IS NOT NULL` | MSSV/Mã nhân sự duy nhất toàn trường; Admin không có mã vẫn lưu `NULL`. |
| **Composite Unique Index** | `UX_event_scanner_assignments_event_scanner` | `event_scanner_assignments (EventId, ScannerUserId)` | Bảo đảm mỗi `TicketScanner` chỉ được gán tối đa 1 lần cho cùng sự kiện và tra cứu phân quyền cổng `O(log N)`. |
| **Composite B-Tree Index** | `IX_registrations_event_status_registered_at` | `registrations (EventId, Status, RegisteredAt)` | Tăng tốc truy vấn đôn Waitlist FIFO (`WaitlistPromotionService`) không cần Full Table Scan. |
| **Composite B-Tree Index** | `IX_check_ins_event_device` | `check_ins (DeviceFingerprintHash)` + Join `registrations(EventId)` | Tra cứu tức thì trong `< 2ms` xem thiết bị đã quét cho sinh viên khác trong cùng sự kiện chưa. |
| **Composite B-Tree Index** | `IX_notifications_user_unread_created` | `notifications (UserId, IsRead, CreatedAt)` | Tối ưu chuông thông báo chưa đọc ở Topbar. |
| **Composite B-Tree Index** | `IX_reputation_logs_user_created` | `reputation_logs (UserId, CreatedAt DESC)` | Hiển thị nhanh lịch sử sổ cái điểm uy tín cá nhân. |
| **Composite B-Tree Index** | `IX_suspicious_logs_event_detected` | `suspicious_check_in_logs (EventId, CreatedAt DESC)` | Giám sát cảnh báo gian lận cho Chủ nhiệm Sự kiện & Admin. |
| **Check Constraint** | `CK_events_capacity` | `events` | Bảo đảm tuyệt đối `0 <= RegisteredCount <= MaxCapacity` ở tầng CSDL. |
| **Check Constraint** | `CK_users_reputation_score` & `CK_feedbacks_rating` | `users`, `feedbacks` | Giữ `ReputationScore` trong `[0..100]` và `Rating` trong `[1..5]`. |
| **Delete Behavior** | `Restrict` trên `events`, `registrations`, `event_approval_logs`, `absence_appeals` | Khóa ngoại quan trọng | Chống mất lịch sử ĐRL/kiểm toán do vô tình xóa Khoa hay tài khoản. |
