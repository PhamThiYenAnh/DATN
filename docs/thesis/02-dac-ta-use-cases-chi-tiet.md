# TÀI LIỆU 02: ĐẶC TẢ USE CASES CHI TIẾT HỆ THỐNG DNU UNIEVENT

**Tên đề tài:** Xây dựng Hệ thống Đăng ký & Quản lý Sự kiện và Điểm rèn luyện Sinh viên Trường Đại học Đại Nam (**DNU UniEvent — Mô hình 4 Vai trò Cấp Trường**)  
**Phạm vi tài liệu:** Sơ đồ tổng quan & phân rã chức năng theo phân hệ, bảng ánh xạ 15 Use Cases cốt lõi và đặc tả học thuật chi tiết cho từng Use Case (Tác nhân, Tiền điều kiện, Luồng sự kiện chính, Luồng rẽ nhánh / Xử lý ngoại lệ, Hậu điều kiện, Quy tắc nghiệp vụ).  
**Phiên bản tài liệu:** 2.0 (Đồng bộ 100% Mô hình 4 Vai trò Đại học Đại Nam)

---

## Mục lục
1. [Sơ đồ tổng quan và phân rã chức năng theo phân hệ](#1-sơ-đồ-tổng-quan-và-phân-rã-chức-năng-theo-phân-hệ)
2. [Bảng danh mục 15 Use Cases cốt lõi](#2-bảng-danh-mục-15-use-cases-cốt-lõi)
3. [Đặc tả chi tiết 15 Use Cases cốt lõi (UC-01 đến UC-15)](#3-đặc-tả-chi-tiết-15-use-cases-cốt-lõi-uc-01-đến-uc-15)

---

## 1. Sơ đồ tổng quan và phân rã chức năng theo phân hệ

Hệ thống **UniEvent** được tổ chức theo hướng mô-đun hóa nghiệp vụ (Feature-Sliced cả Backend Application Services lẫn Frontend Features), gồm **6 phân hệ chính** liên kết chặt chẽ từ khâu đề xuất sự kiện cho tới tổng hợp Điểm rèn luyện và xác thực chứng nhận:

```mermaid
flowchart TD
    ROOT["HỆ THỐNG QUẢN LÝ SỰ KIỆN & ĐRL SINH VIÊN (UNIEVENT)"]

    M1["Phân hệ 1: Định danh 4 Vai trò & Khám phá"]
    M2["Phân hệ 2: Vòng đời Sự kiện & Phân công"]
    M3["Phân hệ 3: Đăng ký & Hàng chờ FIFO"]
    M4["Phân hệ 4: Điểm danh 2 Kênh & Chống gian lận"]
    M5["Phân hệ 5: Uy tín, Giải trình 72h & Chứng nhận"]
    M6["Phân hệ 6: Học kỳ, ĐRL & Quản trị Trường"]

    ROOT --> M1
    ROOT --> M2
    ROOT --> M3
    ROOT --> M4
    ROOT --> M5
    ROOT --> M6

    M1 --> UC01["UC-01: Xác thực, RBAC 4 Vai trò & Xoay vòng JWT"]
    M1 --> UC02["UC-02: Khám phá, Theo dõi Khoa & Gợi ý bù ĐRL"]

    M2 --> UC05["UC-05: Tạo/Phân công Chủ nhiệm/Chỉnh sửa sự kiện"]
    M2 --> UC06["UC-06: Kiểm duyệt trùng lịch & Hủy hàng loạt"]
    M2 --> UC07["UC-07: Phân công Người Soát Vé & Trạm Soát Vé QR"]

    M3 --> UC03["UC-03: Đăng ký Concurrency & Xếp Waitlist"]
    M3 --> UC04["UC-04: Hủy vé trước hạn & Smart Waitlist Promotion"]

    M4 --> UC08["UC-08: Check-in QR động 30s + GPS Phố Xốm + Fingerprint + SignalR"]
    M4 --> UC09["UC-09: Check-out kiểm soát thời lượng & Điểm danh cổng dự phòng"]

    M5 --> UC10["UC-10: Hangfire nhắc lịch, No-Show & Sổ cái uy tín"]
    M5 --> UC11["UC-11: Nộp minh chứng & Duyệt giải trình 72h"]
    M5 --> UC12["UC-12: Khảo sát JSONB ẩn danh & Mở khóa PDF"]
    M5 --> UC13["UC-13: Tải PDF & Xác thực công khai QR"]

    M6 --> UC14["UC-14: Quản lý Học kỳ, Chốt sổ & Xuất Excel ĐRL 2 Sheets"]
    M6 --> UC15["UC-15: Master Data, Import SV Excel & Dashboard"]
```

### Sơ đồ liên kết Tác nhân – Use Cases (Actor-to-Subsystem Mapping)

```mermaid
flowchart LR
    A1["Khách / Nhà tuyển dụng"] --> G1["UC-01 (Login), UC-13 (Public Verify)"]
    A2["Sinh viên (Student)"] --> G2["UC-01, UC-02, UC-03, UC-04, UC-08, UC-09 (Out), UC-11 (Submit), UC-12, UC-13, UC-14 (My DRL)"]
    A3["Người Soát Vé (TicketScanner)"] --> G3["UC-07 (InspectTicket & ConfirmScan), UC-09 (Gate Check-in/Out)"]
    A4["Chủ nhiệm Sự kiện (EventManager)"] --> G4["UC-05, UC-06 (Cancel), UC-07 (Assign Scanners), UC-08 (Live QR), UC-09, UC-11 (Review), UC-14 (Export Event), UC-15 (Manager Dashboard)"]
    A5["Phòng CTSV (Admin)"] --> G5["UC-05 (Assign Manager), UC-06 (Approve/Reject/Cancel), UC-07, UC-11 (Review), UC-14 (Semester & Export All), UC-15 (Master Data & Import)"]
    A6["Hangfire Scheduler"] --> G6["UC-10 (Reminder & NoShow), UC-12 (Render QuestPDF)"]
```

---

## 2. Bảng danh mục 15 Use Cases cốt lõi

| Mã UC | Tên Use Case | Tác nhân chính | Endpoint / Thành phần tiêu biểu |
| :---: | :--- | :--- | :--- |
| **UC-01** | Đăng ký tài khoản, Đăng nhập & Xoay vòng phiên JWT (Reuse Detection) | Khách, 4 Vai trò DNU | `POST /api/auth/register`, `/login`, `/refresh`, `/logout`, `GET /api/auth/me` |
| **UC-02** | Khám phá sự kiện, Theo dõi Khoa/Đơn vị & Gợi ý bù khuyết ĐRL theo Học kỳ | Sinh viên (`Student`) | `GET /api/events`, `GET /api/events/{id}`, `POST /api/faculties/{id}/follow`, `GET /api/events/recommendations` |
| **UC-03** | Đăng ký sự kiện xử lý đồng thời cao (Concurrency) & Xếp hàng chờ (Waitlist) | Sinh viên | `POST /api/events/{eventId}/register` (`RegistrationService.RegisterAsync`) |
| **UC-04** | Hủy đăng ký trước hạn & Tự động đôn danh sách chờ thông minh (FIFO) | Sinh viên, Hệ thống | `DELETE /api/events/{eventId}/register` (`WaitlistPromotionService`) |
| **UC-05** | Tạo sự kiện, Phân công Chủ nhiệm, Lưu nháp, Upload Poster & Chỉnh sửa | `EventManager`, `Admin` | `POST /api/events`, `PUT /api/events/{id}`, `POST /api/events/{id}/submit`, `POST /api/events/upload-poster` |
| **UC-06** | Kiểm duyệt cảnh báo trùng lịch địa điểm & Hủy sự kiện hàng loạt | `Admin`, `EventManager` | `GET /api/events/pending`, `PATCH /api/events/{id}/approve`, `/reject`, `POST /api/events/{id}/cancel` |
| **UC-07** | Phân công Người Soát Vé (`TicketScanner`) & Trạm Soát Vé QR (Chỉ đọc + Xác nhận) | `Admin`, `EventManager`, `TicketScanner` | `PUT /api/events/{id}/scanners`, `GET /api/checkins/inspect-ticket`, `POST /api/checkins/confirm-scan` |
| **UC-08** | Điểm danh Check-in QR động 30s (HMAC-SHA256) + GPS Phố Xốm + Device Fingerprint | `Student`, `EventManager`, `Admin` | `GET /api/events/{id}/dynamic-qr`, `POST /api/checkins/scan-dynamic`, SignalR `EventRealtimeHub` |
| **UC-09** | Điểm danh Check-out kiểm soát thời lượng thực tế & Điểm danh dự phòng tại cổng | `Student`, `TicketScanner`, `EventManager`, `Admin` | `POST /api/checkins/scan-dynamic (CheckOut)`, `POST /api/checkins/confirm-scan`, `GET /api/events/{id}/attendance` |
| **UC-10** | Tác vụ nền nhắc lịch, Xử lý vắng mặt (`No-Show`), Sổ cái Điểm uy tín 2 chiều | Hangfire Scheduler | `EventReminderJob` (15m), `NoShowProcessorJob` (30m), `reputation_logs` |
| **UC-11** | Nộp minh chứng & Xét duyệt giải trình vắng mặt có phép trong hạn 72h (`Absence Appeal`) | `Student`, `EventManager`, `Admin` | `POST /api/appeals`, `GET /api/appeals`, `PATCH /api/appeals/{id}/review` |
| **UC-12** | Gửi khảo sát sau sự kiện (JSONB, ẩn danh) & Mở khóa Chứng nhận điện tử PDF | `Student`, Hangfire | `POST /api/events/{eventId}/feedback`, `CertificateGenerationJob` (QuestPDF) |
| **UC-13** | Tải Chứng nhận điện tử PDF & Xác thực công khai qua mã QR | `Student`, Khách / Nhà tuyển dụng | `GET /api/certificates/{id}/download`, `GET /api/public/certificates/verify/{code}` |
| **UC-14** | Quản lý Học kỳ, Theo dõi tiến độ ĐRL, Khóa sổ & Xuất Excel 2 Sheets chuẩn CTSV | `Admin`, `EventManager`, `Student` | `GET /api/drl/my-summary`, `GET /api/events/{id}/export-drl`, `GET /api/drl/export-all`, `/api/semesters/*` |
| **UC-15** | Quản trị Master Data, Import sinh viên từ Excel & Giám sát Dashboard 4 Vai trò | `Admin`, `EventManager` | `/api/admin/faculties`, `/api/admin/users/import-students`, `GET /api/dashboard/admin`, `GET /api/dashboard/manager` |

---

## 3. Đặc tả chi tiết 15 Use Cases cốt lõi (UC-01 đến UC-15)

---

### UC-01: Đăng ký tài khoản, Đăng nhập & Xoay vòng phiên xác thực JWT

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-01** — Đăng ký tài khoản, Đăng nhập & Xoay vòng phiên xác thực JWT |
| **Tác nhân chính** | Khách vãng lai (`Guest`), Sinh viên (`Student`), Người Soát Vé (`TicketScanner`), Chủ nhiệm Sự kiện (`EventManager`), Phòng CTSV (`Admin`) |
| **Mô tả tóm tắt** | Cho phép sinh viên tự đăng ký tài khoản gắn MSSV và Khoa; cho phép 4 vai trò đăng nhập qua cửa ngõ Login-First (`/login`) bằng Email `@dainam.edu.vn` hoặc MSSV/Mã nhân sự để nhận cặp `AccessToken` + `RefreshToken`, tự động làm mới phiên an toàn kèm **OAuth 2.0 Refresh Token Reuse Detection** và hàng đợi chống gọi trùng trên `axiosClient`. |
| **Tiền điều kiện** | - Hệ thống đã khởi tạo danh mục Khoa (`faculties`).<br>- Người dùng đăng nhập phải có tài khoản ở trạng thái `IsActive = true`. |
| **Luồng sự kiện chính** | **Luồng A — Đăng ký Sinh viên (`POST /api/auth/register`):**<br>1. Khách truy cập `/register`, nhập Họ tên, MSSV, Email trường, Mật khẩu và chọn Khoa.<br>2. Hệ thống chuẩn hóa `Email` (chữ thường), `StudentCode` (chữ hoa) và kiểm tra định dạng qua `RegisterRequestValidator`.<br>3. Hệ thống kiểm tra tính duy nhất của `Email` và `StudentCode` trong bảng `users`.<br>4. Hệ thống băm mật khẩu bằng **BCrypt**, khởi tạo `Role = Student`, `ReputationScore = 100`, `IsActive = true`.<br>5. Hệ thống sinh JWT Access Token (ký HMAC-SHA256 chứa claims `sub`, `email`, `role`, `student_code`, `jti`) và lưu bản ghi `RefreshToken` (48 bytes ngẫu nhiên, hạn 14 ngày) vào bảng `refresh_tokens`.<br>6. Trả về `HTTP 201 Created` cùng `AuthResponse`.<br><br>**Luồng B — Đăng nhập & Xoay vòng phiên (`POST /api/auth/login` & `/refresh`):**<br>1. Người dùng đăng nhập tại `/login` và được điều hướng vào đúng cổng theo vai trò (`Admin` → `/admin`, `EventManager` → `/manager`, `TicketScanner` → `/scanner`, `Student` → `/events`).<br>2. Khi Access Token hết hạn và API trả `HTTP 401`, Axios Response Interceptor đặt `isRefreshing = true`, đưa các request song song vào `failedQueue` và gọi duy nhất 1 lần `POST /api/auth/refresh` qua `refreshClient`.<br>3. Backend kiểm tra `RefreshToken`: nếu token hợp lệ, thu hồi token cũ (`RevokedAt`, `ReplacedByToken`) và cấp cặp mới; nếu phát hiện **replay token đã thu hồi**, lập tức thu hồi toàn bộ refresh token đang hoạt động của `UserId` đó rồi trả `401 INVALID_REFRESH_TOKEN`. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Trùng Email hoặc MSSV:** Ném `ConflictException` (`409` — `EMAIL_EXISTS` / `STUDENT_CODE_EXISTS`).<br>- **E2 — Sai thông tin đăng nhập:** Ném `UnauthorizedException` (`401` — `INVALID_CREDENTIALS`), chống user enumeration.<br>- **E3 — Tài khoản bị vô hiệu hóa (`IsActive = false`):** Ném `ForbiddenException` (`403` — `ACCOUNT_INACTIVE`).<br>- **E4 — Refresh Token hết hạn hoặc bị replay (Reuse Detection):** Backend thu hồi toàn bộ chuỗi token của người dùng và trả `401 INVALID_REFRESH_TOKEN`; Frontend hủy `failedQueue`, gọi `authStore.logout()` và chuyển về `/login`.<br>- **E5 — Đăng xuất (`POST /api/auth/logout`):** Thu hồi `RefreshToken` và xóa state phía client. |
| **Hậu điều kiện** | - Phiên làm việc hợp lệ được thiết lập; bản ghi `RefreshToken` mới được lưu bền vững; token cũ bị vô hiệu hóa không thể tái sử dụng. |
| **Quy tắc nghiệp vụ** | - Access Token ngắn hạn (60 phút, `ClockSkew = 30s`); Refresh Token xoay vòng một lần dùng kèm Reuse Detection.<br>- Tài khoản tự đăng ký luôn có `Role = Student`; không cho phép client tự truyền vai trò `TicketScanner`, `EventManager` hoặc `Admin`. |

---

### UC-02: Khám phá sự kiện, Theo dõi Khoa / Đơn vị & Gợi ý sự kiện bù khuyết Điểm rèn luyện theo Học kỳ

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-02** — Khám phá sự kiện, Theo dõi Khoa / Đơn vị & Gợi ý sự kiện bù khuyết Điểm rèn luyện theo Học kỳ |
| **Tác nhân chính** | Sinh viên (`Student`) |
| **Mô tả tóm tắt** | Cho phép tìm kiếm, lọc đa tiêu chí sự kiện cấp Trường/Khoa; cho phép sinh viên theo dõi các Khoa/Đơn vị yêu thích (`faculty_followers`) để nhận thông báo khi có sự kiện mới; đồng thời hệ thống phân tích bảng điểm ĐRL hiện tại của sinh viên trong Học kỳ hiện hành để **gợi ý thông minh các sự kiện bù khuyết** ở những tiêu chí còn thiếu điểm. |
| **Tiền điều kiện** | - Hệ thống có Học kỳ hiện tại (`Semester.IsCurrent = true`) và các sự kiện `Approved` / `Completed`.<br>- Để xem gợi ý ĐRL và theo dõi Khoa, người dùng đăng nhập vai trò `Student`. |
| **Luồng sự kiện chính** | 1. Người dùng mở Cổng sự kiện (`/events`), nhập từ khóa (tên sự kiện, địa điểm, Khoa) hoặc chọn bộ lọc: Tiêu chí ĐRL (`drlCategoryId`), Khoa/Đơn vị (`facultyId`), khoảng thời gian (`Thời gian ⌄`), chuyển đổi chế độ xem **Lưới 3 cột / Danh sách / Lịch tháng**. <br>2. `EventService.GetEventsAsync` áp dụng quy tắc lọc hiển thị theo vai trò: Khách, Sinh viên và Người Soát Vé **chỉ nhận sự kiện `Approved` hoặc `Completed`**, ẩn toàn bộ trường nội bộ (`RejectionReason = null`).<br>3. Khối **"Gợi ý dành cho bạn"** (`GET /api/events/recommendations`) phân tích khoảng thiếu điểm `deficit = Max(0, MaxPoints - EarnedPoints)` từng tiêu chí ĐRL trong Học kỳ hiện tại, kết hợp danh sách Khoa đang theo dõi (`faculty_followers`) và chỗ trống để xếp hạng ưu tiên sự kiện phù hợp.<br>4. Sinh viên có thể nhấn **"Theo dõi Khoa"** trên trang Hồ sơ Khoa (`/faculties/{id}`) → lưu bản ghi vào `faculty_followers (FacultyId, StudentId)`.<br>5. Khi nhấn vào sự kiện (`/events/{id}`), hệ thống trả `EventDetailDto` kèm tên **Chủ nhiệm Sự kiện (`ManagerName`)**, Bản đồ GPS Leaflet tại Số 1 Phố Xốm và trạng thái vé cá nhân. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Cố tình truyền `?status=Pending` hoặc `?status=Draft`:** Hệ thống trả `PagedResult` rỗng (`TotalCount = 0`).<br>- **E2 — Truy cập ID sự kiện `Draft`/`Pending`/`Rejected` không thuộc quyền quản lý:** Ném `NotFoundException` (`404 EVENT_NOT_FOUND`) chống dò ID.<br>- **E3 — Sinh viên đã đủ điểm trần mọi tiêu chí ĐRL:** Gợi ý chuyển sang ưu tiên sự kiện thuộc Khoa đang theo dõi. |
| **Hậu điều kiện** | - Sinh viên tìm đúng sự kiện tối ưu điểm rèn luyện học kỳ; trạng thái theo dõi Khoa được lưu bền vững. |
| **Quy tắc nghiệp vụ** | - Quy tắc cách ly dữ liệu công khai: `PublicEventStatuses = { Approved, Completed }`.<br>- Gợi ý bù khuyết tính toán theo đúng phạm vi `Semester` hiện tại và áp trần `DrlCategory.MaxPoints`. |

---

### UC-03: Đăng ký sự kiện xử lý đồng thời cao (Concurrency) & Xếp hàng chờ (Waitlist)

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-03** — Đăng ký sự kiện xử lý đồng thời cao (Concurrency) & Xếp hàng chờ (`Waitlist`) |
| **Tác nhân chính** | Sinh viên (`Student`) |
| **Mô tả tóm tắt** | Cho phép sinh viên đăng ký tham gia sự kiện đã duyệt. Hệ thống thực thi giao dịch nguyên tử có khóa mức hàng (`SELECT ... FOR UPDATE`) kết hợp kiểm soát đồng thời lạc quan (`xmin`) để đảm bảo tuyệt đối không vượt sức chứa `MaxCapacity`; nếu sự kiện đã đầy, tự động xếp sinh viên vào danh sách chờ (`Waitlisted`). |
| **Tiền điều kiện** | - Sinh viên đã đăng nhập (`UserRole.Student`), tài khoản `IsActive = true`, không bị khóa uy tín (`LockedUntil == null` hoặc `<= UtcNow`).<br>- Sự kiện tồn tại, `Status == EventStatus.Approved`, và `UtcNow <= RegistrationDeadline`. |
| **Luồng sự kiện chính** | 1. Sinh viên xem chi tiết sự kiện và nhấn **"Đăng ký tham gia"** (`POST /api/events/{eventId}/register`).<br>2. `RegistrationService.RegisterAsync` mở vòng lặp retry tối đa `MaxConcurrencyRetries = 3` lần.<br>3. Trong mỗi lần thử, `IUnitOfWork.ExecuteInTransactionAsync` khởi tạo PostgreSQL Transaction.<br>4. Kiểm tra tài khoản sinh viên (`IsActive`, `!IsLocked(UtcNow)`).<br>5. Thực thi truy vấn khóa bi quan mức hàng trên đúng bản ghi sự kiện:<br>&nbsp;&nbsp;&nbsp;`SELECT * FROM events WHERE "Id" = {eventId} FOR UPDATE` (`EventRepository.GetByIdForUpdateAsync`).<br>6. Kiểm tra sự kiện còn mở (`Approved`) và chưa quá `RegistrationDeadline`.<br>7. Kiểm tra sinh viên chưa có đăng ký hoạt động (`Status <> 'Cancelled'`) cho sự kiện này.<br>8. Kiểm tra sinh viên không có sự kiện `Confirmed` nào khác có khung giờ chồng lấn (`StartTime < ev.EndTime && EndTime > ev.StartTime`).<br>9. **Nhánh còn chỗ (`ev.HasAvailableSlot()` tức `RegisteredCount < MaxCapacity`):**<br>&nbsp;&nbsp;&nbsp;a. Gọi `ev.IncrementRegisteredCount()` tăng `RegisteredCount` lên 1.<br>&nbsp;&nbsp;&nbsp;b. Sinh mã vé điện tử ngẫu nhiên an toàn mật mã: `DNU-{yyMMdd}-{10 ký tự Hex}`.<br>&nbsp;&nbsp;&nbsp;c. Tạo bản ghi `Registration` với `Status = Confirmed`, `TicketCode != null`.<br>&nbsp;&nbsp;&nbsp;d. Tạo bản ghi `Notification` loại `RegistrationConfirmed`.<br>10. **Nhánh hết chỗ (`RegisteredCount >= MaxCapacity`):**<br>&nbsp;&nbsp;&nbsp;a. Không tăng `RegisteredCount`, giữ `TicketCode = null`.<br>&nbsp;&nbsp;&nbsp;b. Tạo bản ghi `Registration` với `Status = Waitlisted`, lưu mốc `RegisteredAt = UtcNow` để sắp xếp hàng đợi FIFO.<br>11. Gọi `SaveChangesAsync` (EF Core tự đính kèm điều kiện `WHERE xmin = @expected_xmin`) và `Commit` giao dịch, giải phóng khóa hàng.<br>12. Trả về `HTTP 201 Created` kèm `RegistrationDto` (và mã vé QR nếu `Confirmed`). |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Tài khoản đang bị khóa uy tín (`IsLocked`):** Ném `ForbiddenException` (`403` — `STUDENT_LOCKED`) hiển thị rõ thời điểm mở khóa (GMT+7).<br>- **E2 — Đã quá hạn đăng ký hoặc sự kiện chưa duyệt/đã hủy:** Ném `ConflictException` (`409` — `REGISTRATION_CLOSED` / `EVENT_NOT_OPEN`).<br>- **E3 — Sinh viên đã đăng ký sự kiện này trước đó:** Ném `ConflictException` (`409` — `ALREADY_REGISTERED`); nếu 2 tab trình duyệt gửi đồng thời, Filtered Unique Index `UX_registrations_event_student_active` chặn tuyệt đối ở tầng DB.<br>- **E4 — Trùng khung giờ với sự kiện `Confirmed` khác:** Ném `ConflictException` (`409` — `SCHEDULE_CONFLICT`).<br>- **E5 — Xung đột `xmin` (`DbUpdateConcurrencyException`):** Tự động retry tối đa 3 lần với backoff `25ms * attempt`.<br>- **E6 — Học kỳ của sự kiện đã khóa sổ (`Semester.IsLocked = true`):** Chặn đăng ký mới (`SEMESTER_LOCKED`). |
| **Hậu điều kiện** | - Dữ liệu nhất quán tuyệt đối: `RegisteredCount` luôn khớp đúng số vé `Confirmed + Attended` và không bao giờ vượt `MaxCapacity`. |
| **Quy tắc nghiệp vụ** | - Tuân thủ **BR-02** (Chống Overbooking 3 lớp) và **BR-03** (Chống đăng ký trùng & trùng lịch).<br>- Sinh viên từng hủy vé (`Cancelled`) vẫn có thể đăng ký lại hợp lệ vì Filtered Unique Index chỉ ràng buộc bản ghi có `Status <> 'Cancelled'`. |

---

### UC-04: Hủy đăng ký trước hạn & Tự động đôn danh sách chờ thông minh (Smart Waitlist Promotion)

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-04** — Hủy đăng ký trước hạn & Tự động đôn danh sách chờ thông minh (`Smart Waitlist Promotion`) |
| **Tác nhân chính** | Sinh viên (`Student`), Hệ thống (tự động kích hoạt trong cùng giao dịch) |
| **Mô tả tóm tắt** | Cho phép sinh viên chủ động hủy vé trước giờ diễn ra sự kiện tối thiểu 2 giờ mà không bị phạt điểm uy tín. Nếu vé bị hủy là suất chính thức (`Confirmed`), hệ thống ngay lập tức giải phóng chỗ và duyệt hàng đợi `Waitlisted` theo thứ tự FIFO thông minh (bỏ qua ứng viên bị khóa hoặc trùng lịch) để đôn người kế tiếp lên `Confirmed`, cấp mã vé `DNU-...` và gửi thông báo + email. |
| **Tiền điều kiện** | - Sinh viên đang có bản ghi `Registration` trạng thái `Confirmed` hoặc `Waitlisted` cho sự kiện.<br>- Thời điểm hủy thỏa mãn `Event.StartTime - UtcNow >= 2 giờ`. |
| **Luồng sự kiện chính** | 1. Sinh viên mở trang **"Vé của tôi"** (`/student/registrations`) và nhấn **"Hủy"** (`DELETE /api/events/{eventId}/register`).<br>2. `RegistrationService.CancelByEventAsync` mở PostgreSQL Transaction và khóa hàng sự kiện bằng `SELECT ... FOR UPDATE`.<br>3. Nạp bản ghi đăng ký đang hoạt động của sinh viên và kiểm tra trạng thái khác `Attended` / `NoShow`.<br>4. Kiểm tra điều kiện thời gian `targetEvent.StartTime - UtcNow >= MinimumCancelLeadTime (2 giờ)`.<br>5. Cập nhật bản ghi: `Status = Cancelled`, `CancelledAt = UtcNow`.<br>6. **Nếu vé hủy là `Confirmed`:**<br>&nbsp;&nbsp;&nbsp;a. Gọi `targetEvent.DecrementRegisteredCount()`.<br>&nbsp;&nbsp;&nbsp;b. Nếu sự kiện vẫn đang `Approved`, gọi `WaitlistPromotionService.PromoteEligibleAsync(targetEvent)`.<br>&nbsp;&nbsp;&nbsp;c. Service truy vấn toàn bộ danh sách `Waitlisted` sắp xếp tăng dần theo `RegisteredAt ASC, Id ASC` (FIFO tuyệt đối).<br>&nbsp;&nbsp;&nbsp;d. Với từng ứng viên trong hàng đợi cho đến khi hết chỗ trống:<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;- Bỏ qua nếu tài khoản không hoạt động (`!IsActive`) hoặc đang bị khóa uy tín (`IsLocked(UtcNow)`).<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;- Bỏ qua nếu sinh viên đã có sự kiện `Confirmed` khác trùng khung giờ (`HasOverlappingConfirmedEventAsync`).<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;- Với ứng viên hợp lệ đầu tiên: gọi `ev.IncrementRegisteredCount()`, đổi `candidate.Status = Confirmed`, cấp `TicketCode = DNU-{yyMMdd}-{Hex}`, tạo `Notification` loại `WaitlistPromoted`.<br>7. Commit giao dịch (đảm bảo giải phóng chỗ và đôn người kế tiếp xảy ra nguyên tử — atomic).<br>8. **Sau khi Commit thành công:** Gọi `WaitlistPromotionService.SendPromotionEmailsAsync` gửi email thông báo mã vé mới qua MailKit (tách ngoài transaction để không giữ khóa DB khi gọi SMTP).<br>9. Trả về `HTTP 200 OK` cùng `RegistrationDto` đã hủy. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Hủy sát giờ (< 2 giờ trước `StartTime`):** Ném `ConflictException` (`409` — `CANCEL_WINDOW_CLOSED`).<br>- **E2 — Vé đã `Attended` hoặc `NoShow`:** Ném `ConflictException` (`409` — `INVALID_REGISTRATION_STATE`).<br>- **E3 — Không có ứng viên Waitlist nào đủ điều kiện:** `RegisteredCount` giảm đi 1 và suất trống mở lại cho sinh viên khác đăng ký mới.<br>- **E4 — Lỗi kết nối SMTP khi gửi email đôn Waitlist:** Ghi log cảnh báo nhưng **không rollback** kết quả đôn vé. |
| **Hậu điều kiện** | - Bản ghi đăng ký cũ chuyển sang `Cancelled` (lưu lịch sử kiểm toán); ứng viên Waitlist hợp lệ đầu tiên nhận trạng thái `Confirmed`, có mã vé QR `DNU-...` và nhận thông báo ngay lập tức. |
| **Quy tắc nghiệp vụ** | - Tuân thủ **BR-04** và **BR-05**. Thực thi gửi email bên ngoài DB Transaction để tối ưu thời gian giữ lock `FOR UPDATE`. |

---

### UC-05: Tạo sự kiện, Phân công Chủ nhiệm, Lưu nháp, Upload Poster & Chỉnh sửa sự kiện

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-05** — Tạo sự kiện, Phân công Chủ nhiệm (`ManagerUserId`), Lưu nháp (`Draft`), Upload Poster & Chỉnh sửa sự kiện |
| **Tác nhân chính** | Chủ nhiệm Sự kiện (`EventManager`), Phòng CTSV (`Admin`) |
| **Mô tả tóm tắt** | Cho phép `Admin` khởi tạo sự kiện cấp Trường/Khoa, chỉ định/thay đổi **Chủ nhiệm Sự kiện (`ManagerUserId`)** và gán **Người Soát Vé (`TicketScanner`)** ngay khi tạo; đồng thời cho phép `EventManager` đề xuất sự kiện mới (`Draft` hoặc `Pending`), tải poster kiểm tra Magic Bytes, cấu hình GPS Phố Xốm trên bản đồ Leaflet và chỉnh sửa sự kiện an toàn. |
| **Tiền điều kiện** | - Người dùng đã đăng nhập với vai trò `EventManager` hoặc `Admin`.<br>- Hệ thống có sẵn danh mục `Faculty`, `DrlCategory` và `Semester` đang mở. |
| **Luồng sự kiện chính** | **Luồng A — Tải ảnh Poster (`POST /api/events/upload-poster`):**<br>1. Kiểm tra dung lượng `<= 5MB`, đuôi `{.jpg, .jpeg, .png, .webp}` và chữ ký nhị phân **Magic Bytes** qua `ImageSignatureValidator`.<br>2. Lưu file vào `posters/` và trả về URL ảnh.<br><br>**Luồng B — Khởi tạo & Phân công (`POST /api/events` & `POST /api/events/{id}/submit`):**<br>1. Điền biểu mẫu: Tiêu đề, Mô tả, PosterUrl, `StartTime`, `EndTime`, `RegistrationDeadline`, `LocationName`, ghim tọa độ trên bản đồ Leaflet (`20.94711, 105.75925`), `CheckInRadiusMeters`, `MaxCapacity`, `FacultyId`, `DrlCategoryId`, `DrlPoints`, `SemesterId`, `RequireCheckOut`, danh sách `ScannerUserIds`.<br>2. Nếu là `Admin`: chọn `ManagerUserId` (phân công đúng 1 `EventManager` phụ trách), sự kiện có thể công bố ngay (`Approved`) hoặc lưu nháp (`Draft`); gửi thông báo tới `ManagerUserId` và từng `TicketScanner` được gán.<br>3. Nếu là `EventManager`: hệ thống tự động gán `ManagerUserId = chính mình`, khởi tạo ở trạng thái `Draft` hoặc `Pending` chờ `Admin` duyệt; sinh khóa bí mật `HmacSecretKey` 256-bit riêng cho sự kiện và ghi `EventApprovalLog`.<br><br>**Luồng C — Chỉnh sửa sự kiện (`PUT /api/events/{id}`):**<br>1. Trong DB Transaction có `FOR UPDATE`, kiểm tra quyền `EventOwnershipHelper.EnsureCanManageEventAsync` (`Admin` hoặc `Event.ManagerUserId == actorId`) và trạng thái khác `Completed`/`Cancelled`.<br>2. Kiểm tra `request.MaxCapacity >= ev.RegisteredCount`.<br>3. Nếu `Admin` đổi `ManagerUserId`, cập nhật Chủ nhiệm mới và gửi thông báo tới người nhận bàn giao.<br>4. Nếu sự kiện đang `Approved`, do `EventManager` chỉnh sửa **trường trọng yếu** (`DrlPoints`, `DrlCategoryId`, `StartTime`, `EndTime`, `LocationName`, `RequireCheckOut`): tự động hạ `Status` về `Pending` để `Admin` duyệt lại và ghi `EventApprovalLog (Resubmitted)`.<br>5. Nếu sự kiện vẫn `Approved` và `MaxCapacity` tăng thêm: tự động gọi `WaitlistPromotionService.PromoteEligibleAsync` đôn sinh viên Waitlist FIFO. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — File tải lên giả mạo đuôi ảnh:** `ImageSignatureValidator` từ chối `400 Bad Request`.<br>- **E2 — `EventManager` sửa/gửi duyệt sự kiện của Chủ nhiệm khác:** `EventOwnershipHelper` ném `ForbiddenException` (`403 FORBIDDEN_EVENT`).<br>- **E3 — Giảm `MaxCapacity < RegisteredCount`:** Ném `ConflictException` (`409 CAPACITY_BELOW_REGISTERED`).<br>- **E4 — Sửa sự kiện `Completed` hoặc `Cancelled`:** Ném `ConflictException` (`409 INVALID_EVENT_STATUS`). |
| **Hậu điều kiện** | - Sự kiện được lưu nhất quán với `ManagerUserId`, `FacultyId`, `HmacSecretKey` độc lập và danh sách `EventScannerAssignment`; sinh viên Waitlist được đôn tự động nếu tăng chỗ. |
| **Quy tắc nghiệp vụ** | - Tuân thủ **BR-01** và **BR-14**. |

---

### UC-06: Kiểm duyệt sự kiện (Cảnh báo trùng lịch địa điểm) & Hủy sự kiện hàng loạt

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-06** — Kiểm duyệt sự kiện (Phát hiện cảnh báo trùng lịch địa điểm) & Hủy sự kiện hàng loạt bảo toàn uy tín |
| **Tác nhân chính** | Phòng CTSV (`Admin`), Chủ nhiệm Sự kiện (`EventManager` — chỉ luồng Hủy sự kiện do mình phụ trách) |
| **Mô tả tóm tắt** | Cung cấp cho Phòng CTSV hàng đợi kiểm duyệt sự kiện `Pending` kèm cơ chế phát hiện tự động xung đột địa điểm & khung giờ; cho phép Phê duyệt, Từ chối kèm lý do bắt buộc, hoặc Hủy sự kiện khẩn cấp với quy trình hủy vé hàng loạt mà **không làm giảm điểm uy tín sinh viên**. |
| **Tiền điều kiện** | - Luồng Duyệt/Từ chối: Tác nhân là `Admin`; sự kiện khác `Completed`/`Cancelled`.<br>- Luồng Hủy sự kiện: Tác nhân là `Admin` hoặc `EventManager` (`ManagerUserId == actorId`); sự kiện khác `Completed`/`Cancelled`. |
| **Luồng sự kiện chính** | **Luồng A — Phê duyệt sự kiện (`PATCH /api/events/{id}/approve`):**<br>1. Admin mở `/admin/approvals`, xem chi tiết đề xuất trên Drawer và nhấn **"Phê duyệt sự kiện"**.<br>2. `EventService.ApproveEventAsync` thực thi `FindApprovedConflictsAsync` đối chiếu địa điểm và giao nhau khung giờ với các sự kiện `Approved` khác, trả kèm danh sách `ScheduleConflictWarnings` nếu trùng.<br>3. Cập nhật `ev.Status = Approved`, ghi `EventApprovalLog (Approved)` và gửi `Notification` tới `EventManager` + sinh viên theo dõi Khoa (`faculty_followers`).<br><br>**Luồng B — Từ chối sự kiện (`PATCH /api/events/{id}/reject`):**<br>1. Admin nhập lý do từ chối bắt buộc (1..1000 ký tự).<br>2. Cập nhật `ev.Status = Rejected`, lưu `RejectionReason`, ghi `EventApprovalLog (Rejected)` và gửi `Notification` dẫn tới `/manager/events` để Chủ nhiệm chỉnh sửa và gửi duyệt lại.<br><br>**Luồng C — Hủy sự kiện hàng loạt (`POST /api/events/{id}/cancel`):**<br>1. Nhập lý do hủy bắt buộc (`>= 10 ký tự`).<br>2. Trong DB Transaction có khóa `FOR UPDATE`: đặt `ev.Status = Cancelled`, `ev.RegisteredCount = 0`, ghi `EventApprovalLog (Cancelled)`, chuyển toàn bộ vé `Confirmed`/`Waitlisted` sang `Cancelled`, **tuyệt đối không trừ `ReputationScore`**, tạo `Notification` và gửi email thông báo sau Commit. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Sự kiện đã duyệt trước đó:** `409 ALREADY_APPROVED`.<br>- **E2 — Lý do từ chối trống hoặc lý do hủy < 10 ký tự:** `400 Bad Request`.<br>- **E3 — `EventManager` hủy sự kiện của Chủ nhiệm khác:** `403 FORBIDDEN_EVENT`.<br>- **E4 — Hủy sự kiện đã `Completed`:** `409 INVALID_EVENT_STATUS`. |
| **Hậu điều kiện** | - Trạng thái sự kiện, danh sách vé và `event_approval_logs` đồng bộ hoàn toàn; điểm uy tín sinh viên được bảo toàn 100%. |
| **Quy tắc nghiệp vụ** | - Tuân thủ **BR-04**. Mọi chuyển đổi trạng thái lưu vết bất biến trong `event_approval_logs`. |

---

### UC-07: Phân công Người Soát Vé (`TicketScanner`) & Vận hành Trạm Soát Vé QR Hội trường

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-07** — Phân công Người Soát Vé (`TicketScanner`) & Vận hành Trạm Soát Vé QR (Đối chiếu Chỉ đọc + Xác nhận Qua cổng) |
| **Tác nhân chính** | Phòng CTSV (`Admin`), Chủ nhiệm Sự kiện (`EventManager`), Người Soát Vé (`TicketScanner`) |
| **Mô tả tóm tắt** | Cho phép `Admin` hoặc `EventManager` (chính chủ) gán đội ngũ `TicketScanner` trực cho từng sự kiện thông qua bảng `event_scanner_assignments`, và cung cấp **Trạm Soát Vé QR (`/scanner`)** tách rõ 2 bước: **Kiểm tra vé chỉ đọc (`InspectTicket`)** để đối chiếu trực tiếp thông tin sinh viên và **Xác nhận qua cổng (`ConfirmScan`)** ghi nhận Check-in/Check-out realtime. |
| **Tiền điều kiện** | - Người phân công là `Admin` hoặc `EventManager` sở hữu sự kiện (`ManagerUserId == actorId`).<br>- Tài khoản được gán phải có vai trò `UserRole.TicketScanner` và `IsActive = true`. |
| **Luồng sự kiện chính** | **Bước 1 — Phân công Người Soát Vé (`PUT /api/events/{eventId}/scanners`):**<br>1. `Admin` hoặc `EventManager` mở Modal **"Phân công Soát vé"** trên sự kiện, chọn một hoặc nhiều nhân sự `TicketScanner` và bấm **Lưu phân công**.<br>2. Hệ thống kiểm tra `EnsureCanManageEventAsync`, xác thực tất cả `scannerUserIds` có `Role == TicketScanner`, đồng bộ bảng `event_scanner_assignments` và gửi `Notification` thông báo lịch trực tới từng nhân sự mới được gán.<br><br>**Bước 2 — Kiểm tra Vé QR Chỉ đọc tại cổng (`GET /api/checkins/inspect-ticket`):**<br>1. `TicketScanner` đăng nhập vào `/scanner`, chọn sự kiện được phân công (hệ thống tải qua `GET /api/events/scanner-assigned`).<br>2. Quét mã QR vé trên điện thoại sinh viên (`DNU-...`) hoặc nhập MSSV → gọi `GET /api/checkins/inspect-ticket?eventId={id}&query={code}`.<br>3. Backend xác thực `TicketScanner` có bản ghi trong `event_scanner_assignments` cho sự kiện đó; truy vấn thông tin SV (Họ tên, Avatar, MSSV, Khoa, Điểm uy tín, trạng thái tài khoản) và đánh giá `IsAssignedEventMatch` + `VerificationVerdict` (`EligibleForCheckIn`, `EligibleForCheckOut`, `AlreadyCheckedIn`, `AlreadyCompleted`, `InWaitlist`, `CancelledOrInvalid`) — **TUYỆT ĐỐI KHÔNG GHI DB**.<br>4. Giao diện hiển thị **Thẻ Đối Chiếu Sinh Viên cỡ lớn** màu Xanh lá / Vàng / Đỏ để Người Soát Vé đối chiếu trực tiếp khuôn mặt và thẻ sinh viên.<br><br>**Bước 3 — Xác nhận Cho Qua Cổng (`POST /api/checkins/confirm-scan`):**<br>1. Người Soát Vé nhấn nút **"Xác nhận Cho Qua Cổng (Check-in / Check-out)"**.<br>2. Backend kiểm tra quyền `TicketScanner`, tài khoản SV `IsActive`, vé đúng sự kiện & khung giờ hợp lệ, lưu `CheckIn` kèm `VerifiedByUserId = scannerUserId`, cập nhật `Attended` + cộng `+5` uy tín nếu hoàn tất, và broadcast SignalR `AttendanceUpdated` lên màn chiếu hội trường. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — `TicketScanner` gọi `inspect-ticket`, `confirm-scan` hoặc `attendance` cho sự kiện không được gán:** Ném `ForbiddenException` (`403 FORBIDDEN_SCANNER_EVENT`).<br>- **E2 — Sinh viên đưa nhầm mã vé của sự kiện khác:** `InspectTicket` trả `isAssignedEventMatch = false`, `canConfirmCheckIn = false` và hiển thị cảnh báo đỏ `(SAI SỰ KIỆN!)`.<br>- **E3 — Sinh viên bị vô hiệu hóa tài khoản (`IsActive = false`):** `ConfirmScan` từ chối `403 ACCOUNT_INACTIVE`. |
| **Hậu điều kiện** | - Người Soát Vé chỉ thao tác đúng các sự kiện được phân công; bước kiểm tra vé không làm sai lệch số liệu điểm danh; mọi lượt duyệt qua cổng đều lưu vết nhân sự xác minh `VerifiedByUserId`. |
| **Quy tắc nghiệp vụ** | - Tuân thủ tuyệt đối nguyên tắc **Least Privilege**; `TicketScanner` không có quyền tạo/sửa/hủy sự kiện hay xuất báo cáo ĐRL toàn trường. |

---

### UC-08: Điểm danh Check-in QR động 30s (HMAC-SHA256) + GPS Phố Xốm + Chống điểm danh hộ Device Fingerprint

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-08** — Điểm danh Check-in QR động xoay vòng 30 giây (HMAC-SHA256) + Xác thực tọa độ GPS Haversine (Phố Xốm) + Chống điểm danh hộ Device Fingerprint & SignalR |
| **Tác nhân chính** | Sinh viên (`Student`), Chủ nhiệm Sự kiện (`EventManager`) / `Admin` chiếu màn hình QR |
| **Mô tả tóm tắt** | Thực hiện điểm danh đầu giờ tự động không tiếp xúc trên điện thoại sinh viên với **4 tầng bảo mật liên hoàn**: (1) Xác thực chữ ký HMAC-SHA256 và cửa sổ thời gian 30 giây của mã QR động, (2) Kiểm tra sai số GPS `<= 250m` và khoảng cách vật lý Haversine tại khuôn viên Đại học Đại Nam (`20.94711, 105.75925`), (3) Chống điểm danh hộ bằng kiểm tra trùng `DeviceFingerprintHash` trong cùng sự kiện và ghi `suspicious_check_in_logs`, (4) Đẩy sự kiện cập nhật thời gian thực qua **SignalR (`EventRealtimeHub`)** lên màn chiếu hội trường. |
| **Tiền điều kiện** | - Sự kiện đang `Approved` và thời điểm hiện tại nằm trong khung giờ mở cổng Check-in: `[StartTime - 60 phút, EndTime]`.<br>- Sinh viên có đăng ký `Status == Confirmed`, chưa có bản ghi `CheckIn`.<br>- Màn chiếu hội trường đang mở `/manager/events/{eventId}/live-qr`; điện thoại sinh viên đã cấp quyền Camera và Location (GPS). |
| **Luồng sự kiện chính** | **Phía màn chiếu hội trường (`EventManager` / `Admin`):**<br>1. Trình duyệt kết nối SignalR Hub (`/hubs/realtime`) tham gia group `event-{eventId}` và gọi `GET /api/events/{eventId}/dynamic-qr?checkType=CheckIn`.<br>2. `QrSecurityService.GenerateDynamicQrToken` tính cửa sổ thời gian `W = floor(UnixSeconds / 30)` và chữ ký `sig = Base64Url(HMACSHA256(ev.HmacSecretKey, "{EventId:N}:{W}:CheckIn"))`.<br>3. Hiển thị mã QR lớn cùng vòng đếm ngược SVG màu cam 30 giây; khi về 0 tự động lấy mã cửa sổ kế tiếp.<br><br>**Phía điện thoại Sinh viên (`/student/checkin`):**<br>4. Trình duyệt lấy tọa độ WGS-84 (`latitude`, `longitude`, `accuracyMeters`) và tạo/đọc mã băm thiết bị `deviceFingerprintHash`.<br>5. Sinh viên quét mã QR trên màn chiếu → gửi `POST /api/checkins/scan-dynamic`.<br>6. **Lớp kiểm tra 1 — QR động Stateless:** Kiểm tra cửa sổ `W` hoặc `W-1` và so sánh chữ ký bằng `CryptographicOperations.FixedTimeEquals`.<br>7. **Lớp kiểm tra 2 — GPS Haversine:** Chặn nếu `accuracyMeters > 250m` (`403 GPS_ACCURACY_TOO_LOW`) hoặc khoảng cách Haversine `> CheckInRadiusMeters` (`403 OUT_OF_GPS_RADIUS`).<br>8. **Lớp kiểm tra 3 — Chống điểm danh hộ:** Kiểm tra `deviceFingerprintHash` chưa dùng cho `StudentId` khác trong cùng `EventId`; nếu trùng chặn `403 DEVICE_ALREADY_USED_FOR_EVENT` và ghi `suspicious_check_in_logs`.<br>9. Lưu `CheckIn`: nếu `RequireCheckOut == false` thì chuyển ngay `registration.Status = Attended`, cộng thưởng uy tín `+5` (nếu `< 100`) và phát SignalR `AttendanceUpdated` lên màn chiếu. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Mã QR quá hạn (> 60s) hoặc sửa chữ ký:** Trả `409 INVALID_DYNAMIC_QR`.<br>- **E2 — Thiếu tọa độ GPS khi sự kiện yêu cầu:** Trả `400 VALIDATION_ERROR`.<br>- **E3 — Sai số GPS > 250m hoặc ngoài bán kính Phố Xốm:** Ghi `suspicious_check_in_logs` (`LowGpsAccuracy` / `OutOfGpsRadius`) và trả `403`.<br>- **E4 — Trùng `deviceFingerprintHash` với SV khác cùng sự kiện:** Ghi `suspicious_check_in_logs (DeviceSharedAttempt)` và trả `403 DEVICE_ALREADY_USED_FOR_EVENT`, hướng dẫn SV ra Trạm Soát Vé để `TicketScanner` xác minh trực tiếp.<br>- **E5 — Quét quá sớm / quá hạn / đã Check-in:** Trả `409 Conflict` kèm mốc giờ GMT+7. |
| **Hậu điều kiện** | - Bản ghi `check_ins` được tạo duy nhất (`UX_check_ins_registration_id`); mọi bất thường lưu vết đầy đủ trong `suspicious_check_in_logs`. |
| **Quy tắc nghiệp vụ** | - Tuân thủ **BR-06**, **BR-08**, **BR-09**. |

---

### UC-09: Điểm danh Check-out kiểm soát thời lượng thực tế & Điểm danh dự phòng tại Trạm Soát Vé

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-09** — Điểm danh Check-out kiểm soát thời lượng tham gia thực tế & Điểm danh dự phòng tại Trạm Soát Vé |
| **Tác nhân chính** | Sinh viên (`Student`), Người Soát Vé (`TicketScanner`), Chủ nhiệm Sự kiện (`EventManager`), Phòng CTSV (`Admin`) |
| **Mô tả tóm tắt** | Đáp ứng hai bài toán thực tế tại hội trường: (1) Buộc sinh viên tham dự thực chất thông qua **Check-out cuối giờ** có kiểm tra thời lượng hiện diện `>= 50%` (hoặc 30 phút cuối); (2) Xử lý sự cố thiết bị (hết pin, mất mạng, lệch GPS trong nhà kín) thông qua **Trạm Soát Vé (`/scanner`)** xác minh trực diện kèm ân hạn `+30 phút`. |
| **Tiền điều kiện** | - **Check-out:** `RequireCheckOut = true`; sinh viên đã có bản ghi `CheckIn` và chưa `CheckOutTime`.<br>- **Trạm Soát Vé:** Tác nhân là `Admin`, `EventManager` chính chủ hoặc `TicketScanner` đã được phân công trong `event_scanner_assignments`. |
| **Luồng sự kiện chính** | **Luồng A — Sinh viên Check-out bằng QR động cuối giờ:**<br>1. Cuối sự kiện, Chủ nhiệm chuyển màn chiếu sang **QR Check-out** (`checkType = CheckOut`).<br>2. Sinh viên quét mã QR Check-out; hệ thống xác thực HMAC, GPS Phố Xốm và Device Fingerprint.<br>3. Kiểm tra khung giờ `UtcNow <= ev.EndTime + 60 phút` và thời lượng tham dự thực tế `>= 50%` thời lượng sự kiện **HOẶC** trong `30 phút cuối`.<br>4. Cập nhật `CheckOutTime`, chuyển `registration.Status = Attended`, cộng thưởng `+5` uy tín và phát SignalR cập nhật màn chiếu.<br><br>**Luồng B — Xác nhận tại Trạm Soát Vé (`POST /api/checkins/confirm-scan`):**<br>1. Sinh viên xuất trình mã QR vé (`DNU-...`) hoặc thẻ sinh viên tại cổng; `TicketScanner` thực hiện `InspectTicket` đối chiếu rồi bấm `ConfirmScan` (chế độ `CheckIn` hoặc `CheckOut`).<br>2. Bỏ qua bước đo GPS điện thoại sinh viên (đã xác minh trực diện), lưu `VerifiedByUserId`, cho phép ân hạn Check-in tới `ev.EndTime + 30 phút` và broadcast SignalR. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Check-out quá sớm (< 50% thời lượng):** `409 CHECKOUT_TOO_EARLY`.<br>- **E2 — Check-out khi chưa Check-in:** `409 NOT_CHECKED_IN`.<br>- **E3 — Quá 60 phút sau `EndTime`:** `409 CHECKOUT_WINDOW_CLOSED`.<br>- **E4 — Quét vé sai sự kiện:** `409 EVENT_MISMATCH`. |
| **Hậu điều kiện** | - Thời lượng tham dự được xác nhận bằng `(CheckInTime, CheckOutTime)`; lượt duyệt qua cổng có truy vết rõ `VerifiedByUserId`. |
| **Quy tắc nghiệp vụ** | - Tuân thủ **BR-06** và **BR-07**. |

---

### UC-10: Tác vụ nền Hangfire nhắc lịch, Xử lý vắng mặt (`No-Show`), Sổ cái Uy tín 2 chiều & Tạm khóa đăng ký

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-10** — Tác vụ nền Hangfire nhắc lịch (24h/1h), Xử lý vắng mặt tự động (`No-Show`), Sổ cái Điểm uy tín 2 chiều & Tạm khóa đăng ký |
| **Tác nhân chính** | Hệ thống Tác vụ nền (`Hangfire Scheduler` — `Hangfire.PostgreSql`) |
| **Mô tả tóm tắt** | Tự động hóa công tác nhắc lịch trước sự kiện và thực thi chế tài công bằng đối với sinh viên đăng ký ảo bỏ chỗ không đi (`No-Show`), ghi nhận minh bạch mọi biến động cộng/trừ vào Sổ cái Điểm uy tín 2 chiều (`reputation_logs`) và tạm khóa quyền đăng ký khi uy tín rơi dưới ngưỡng cảnh báo. |
| **Tiền điều kiện** | - Hangfire Server đang hoạt động và kết nối schema `hangfire` trên PostgreSQL 16.<br>- Các Recurring Jobs đã được đăng ký lúc khởi động trong `ApplicationBuilderExtensions.ConfigureHangfirePipeline()`. |
| **Luồng sự kiện chính** | **Tác vụ A — Nhắc lịch tự động (`EventReminderJob.ProcessUpcomingRemindersAsync`, chu kỳ `*/15 * * * *`):**<br>1. Quét các sự kiện `Approved` có `StartTime` trong khoảng `(now + 1h, now + 24h]` và `!Reminder24hSent` → gửi Notification + Email (kèm `TicketCode`, giờ GMT+7, địa điểm) cho tất cả sinh viên `Confirmed`, rồi đặt `Reminder24hSent = true`.<br>2. Quét các sự kiện `Approved` có `StartTime` trong khoảng `(now, now + 1h]` và `!Reminder1hSent` → gửi Notification + Email nhắc trước 1 giờ, rồi đặt `Reminder1hSent = true`.<br><br>**Tác vụ B — Xử lý kết thúc sự kiện & phạt No-Show (`NoShowPenaltyJob.ProcessEndedEventsAsync`, chu kỳ `*/30 * * * *`):**<br>1. Truy vấn các sự kiện `Approved` đã kết thúc qua ngưỡng đóng cổng điểm danh (ví dụ `EndTime + 60 phút < UtcNow` đối với sự kiện cần Check-out, hoặc `EndTime < UtcNow`), chuyển `Event.Status = Completed`.<br>2. Truy vấn toàn bộ `Registration` có `Status == Confirmed`, chưa hoàn thành điểm danh (không có `CheckIn`, hoặc `RequireCheckOut = true` nhưng `CheckOutTime == null`) thuộc các sự kiện đã kết thúc.<br>3. Với mỗi bản ghi vi phạm:<br>&nbsp;&nbsp;&nbsp;a. Cập nhật `reg.Status = RegistrationStatus.NoShow`.<br>&nbsp;&nbsp;&nbsp;b. Ghi nhận `scoreBefore = student.ReputationScore`, tính `scoreAfter = Math.Max(0, scoreBefore - 15)` và cập nhật `student.ReputationScore = scoreAfter`.<br>&nbsp;&nbsp;&nbsp;c. Chèn 1 dòng bất biến vào Sổ cái **`reputation_logs`**: `Delta = -15`, `ScoreBefore`, `ScoreAfter`, `ReasonCode = NoShowPenalty`, `ReferenceEventId = reg.EventId`.<br>&nbsp;&nbsp;&nbsp;d. Nếu `scoreAfter < 55` (`LockReputationThreshold`): đặt `student.LockedUntil = UtcNow.AddDays(14)` (`LockDurationDays = 14`).<br>&nbsp;&nbsp;&nbsp;e. Tạo `Notification` loại `ReputationUpdated` thông báo số điểm còn lại, thời hạn khóa (nếu có) và hướng dẫn quyền nộp đơn khiếu nại có minh chứng nếu có lý do bất khả kháng.<br>4. Lưu tất cả thay đổi trong một đợt `SaveChangesAsync` (đảm bảo tính lũy đẳng — các bản ghi đã chuyển sang `NoShow` sẽ không bao giờ bị trừ điểm lần thứ hai). |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Không có bản ghi nào đủ điều kiện xử lý:** Job thoát sớm (`return`), không ghi thừa vào DB.<br>- **E2 — Lỗi mạng SMTP khi gửi email nhắc lịch:** `MailKitEmailService` bắt lỗi, ghi log cảnh báo và tiếp tục gửi cho các sinh viên tiếp theo, không làm gián đoạn vòng lặp.<br>- **E3 — Server khởi động lại giữa chừng khi job đang chạy:** Hangfire lưu trạng thái job trên PostgreSQL (`hangfire.job`) và tự động retry theo chính sách mặc định (tối đa 10 lần với exponential backoff); nhờ điều kiện truy vấn kiểm tra `Status == Confirmed` và cờ `Reminder24hSent`/`Reminder1hSent`, việc retry luôn an toàn không gây trừ điểm kép. |
| **Hậu điều kiện** | - Các sự kiện đã qua tự động chốt sang `Completed`; tỷ lệ No-Show được phản ánh trung thực trên Dashboard; Sổ cái `reputation_logs` khớp tuyệt đối với `users.ReputationScore`. |
| **Quy tắc nghiệp vụ** | - Tuân thủ **BR-10** (Trừ `-15`, ngưỡng khóa `< 55`, khóa `14` ngày; thưởng phục hồi `+5` khi hoàn thành sự kiện, giới hạn `[0..100]`). |

---

### UC-11: Nộp minh chứng & Xét duyệt khiếu nại xin vắng mặt có phép (`Absence Appeal`)

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-11** — Nộp minh chứng & Xét duyệt giải trình vắng mặt có phép trong hạn 72h (`Absence Appeal`) |
| **Tác nhân chính** | Sinh viên (`Student`), Chủ nhiệm Sự kiện (`EventManager`), Phòng CTSV (`Admin`) |
| **Mô tả tóm tắt** | Cung cấp cơ chế giải trình nhân văn, minh bạch cho các sinh viên bị đánh dấu `NoShow` vì lý do bất khả kháng (ốm đau có giấy bệnh viện, trùng lịch thi đột xuất của Khoa). Khi Chủ nhiệm Sự kiện (chính chủ) hoặc Phòng CTSV chấp thuận minh chứng, hệ thống chuyển trạng thái vé sang `Excused`, hoàn lại đúng số điểm uy tín đã trừ và tự động gỡ khóa tài khoản nếu đủ điều kiện. |
| **Tiền điều kiện** | - Sinh viên có bản ghi `Registration` trạng thái `NoShow` và chưa từng nộp đơn `AbsenceAppeal` cho lượt đăng ký này.<br>- Thời điểm nộp đơn nằm trong thời hạn cho phép (**72 giờ** kể từ `Event.EndTime`) và Học kỳ chưa khóa sổ. |
| **Luồng sự kiện chính** | **Bước 1 — Sinh viên nộp đơn giải trình (`POST /api/appeals`):**<br>1. Từ trang lịch sử đăng ký hoặc thông báo phạt No-Show, sinh viên nhấn **"Gửi minh chứng xin vắng"**.<br>2. Sinh viên nhập lý do chi tiết (`Reason`) và tải lên tệp minh chứng (`.jpg`, `.png`, `.webp`, `.pdf` ≤ 5MB — kiểm tra Magic Bytes).<br>3. Hệ thống kiểm tra vé thuộc quyền sở hữu của sinh viên, có `Status == NoShow`, còn hạn **72 giờ** và chưa có đơn tồn tại (`UX_absence_appeals_registration_id`).<br>4. Lưu bản ghi `absence_appeals` với `Status = Pending`, `EvidenceUrl` và gửi thông báo tới Chủ nhiệm Sự kiện & Phòng CTSV.<br><br>**Bước 2 — Chủ nhiệm Sự kiện (chính chủ) hoặc Phòng CTSV xét duyệt (`PATCH /api/appeals/{id}/review`):**<br>1. Mở danh sách giải trình chờ duyệt thuộc phạm vi quản lý, xem chi tiết sự kiện, lý do và tệp minh chứng.<br>2. Trong DB Transaction:<br>&nbsp;&nbsp;&nbsp;- **Phê duyệt (`Approved`):** Đổi `appeal.Status = Approved`, chuyển vé `NoShow → Excused` (**không cộng ĐRL**), hoàn đúng số điểm uy tín đã trừ vào Sổ cái **`reputation_logs`** (`AppealApprovedRefund`), tự động gỡ `LockedUntil = null` nếu điểm đạt `>= 55`, và gửi thông báo/Email cho sinh viên.<br>&nbsp;&nbsp;&nbsp;- **Từ chối (`Rejected`):** Nhập `ReviewNote`, cập nhật `appeal.Status = Rejected`, giữ nguyên `NoShow` và thông báo kết quả cho sinh viên. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Nộp đơn quá hạn 72 giờ sau khi sự kiện kết thúc:** Ném `ConflictException` (`409` — `APPEAL_WINDOW_EXPIRED`).<br>- **E2 — Đã nộp đơn cho lượt đăng ký này trước đó:** Ném `ConflictException` (`409` — `APPEAL_ALREADY_EXISTS`).<br>- **E3 — Minh chứng giả mạo định dạng hoặc vượt 5MB:** Ném `ValidationException` (`400`).<br>- **E4 — `EventManager` duyệt đơn thuộc sự kiện của Chủ nhiệm khác:** Ném `ForbiddenException` (`403 FORBIDDEN_EVENT`). |
| **Hậu điều kiện** | - Đơn khiếu nại có kết quả cuối cùng; trạng thái vé `Excused`, số dư `ReputationScore`, `LockedUntil` và Sổ cái `reputation_logs` đồng bộ nguyên tử trong cùng giao dịch. |
| **Quy tắc nghiệp vụ** | - Tuân thủ **BR-11**: `Excused` chỉ hoàn điểm uy tín và gỡ khóa, **tuyệt đối không cộng Điểm rèn luyện** vì sinh viên không tham dự thực tế. |

---

### UC-12: Gửi khảo sát sau sự kiện (JSONB, ẩn danh) & Mở khóa Chứng nhận điện tử PDF

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-12** — Gửi khảo sát sau sự kiện (JSONB, hỗ trợ ẩn danh) & Mở khóa cấp Chứng nhận điện tử PDF |
| **Tác nhân chính** | Sinh viên (`Student`), Hệ thống Tác vụ nền (`Hangfire Scheduler`) |
| **Mô tả tóm tắt** | Áp dụng cơ chế *"Survey-to-Unlock"*: chỉ sinh viên đã hoàn thành tham dự (`Attended`) sau khi sự kiện kết thúc mới được gửi đánh giá (1–5 sao, nhận xét, bộ câu hỏi khảo sát động lưu ở cột `jsonb` và tùy chọn ẩn danh `IsAnonymous`). Ngay khi gửi thành công, hệ thống phát hành mã xác thực chứng nhận và đẩy tác vụ render PDF sang Hangfire chạy nền. |
| **Tiền điều kiện** | - Sinh viên đã đăng nhập, có lượt đăng ký `Status == Attended` cho sự kiện.<br>- Thời điểm hiện tại `UtcNow >= Event.EndTime` và sinh viên chưa gửi đánh giá trước đó (`!ExistsByRegistrationIdAsync`). |
| **Luồng sự kiện chính** | 1. Sinh viên mở modal **Đánh giá & Nhận Chứng nhận** (`FeedbackModal.tsx`) trên trang Vé của tôi hoặc ĐRL.<br>2. Sinh viên chọn số sao (`Rating`: 1..5), nhập nhận xét (`Comment`), trả lời các câu hỏi khảo sát động (`SurveyAnswers`: chất lượng diễn giả, khâu tổ chức, đề xuất chủ đề tiếp theo...) và chọn bật/tắt công tắc **"Gửi đánh giá ẩn danh (`IsAnonymous`)"**.<br>3. Gửi `POST /api/events/{eventId}/feedback`.<br>4. `CertificateService.SubmitFeedbackAndIssueCertificateAsync` kiểm tra `SubmitFeedbackRequestValidator`, xác nhận `Status == Attended`, `UtcNow >= Event.EndTime` và chưa tồn tại `Feedback`.<br>5. Tuần tự hóa `SurveyAnswers` sang chuỗi JSON lưu vào cột PostgreSQL `jsonb` của bảng `feedbacks`, kèm cờ `IsAnonymous`.<br>6. Khởi tạo bản ghi `Certificate` gắn 1–1 với `RegistrationId`, sinh mã xác thực duy nhất `DNU-CERT-{yyyy}-{10 ký tự Hex ngẫu nhiên}` và `IssuedAt = UtcNow`.<br>7. Tạo `Notification` loại `CertificateIssued` chứa mã xác thực và đường dẫn `/student/certificates`.<br>8. Gọi `SaveChangesAsync` lưu giao dịch và gọi `_jobScheduler.EnqueueCertificateGeneration(registration.Id)` để đẩy tác vụ vào hàng đợi Hangfire.<br>9. Trả về ngay `HTTP 201 Created` (`< 200ms`) chứa `FeedbackResultDto` và mã xác thực.<br>10. **Ở tiến trình nền Hangfire (`CertificateGenerationJob.GenerateAsync`):**<br>&nbsp;&nbsp;&nbsp;a. Tải chi tiết sinh viên, Khoa, Sự kiện và Chủ nhiệm Sự kiện.<br>&nbsp;&nbsp;&nbsp;b. Tạo hình ảnh mã QR (mức sửa lỗi `ECCLevel.Q`) mã hóa URL xác thực công khai `{PublicBaseUrl}/verify/{VerificationCode}` bằng thư viện `QRCoder`.<br>&nbsp;&nbsp;&nbsp;c. Render chứng nhận A4 nằm ngang chuẩn thương hiệu cam `#F36F21` Đại học Đại Nam (họ tên, MSSV, Khoa, tên sự kiện, ngày tổ chức GMT+7, mã QR) bằng `QuestPDF`.<br>&nbsp;&nbsp;&nbsp;d. Lưu file `{VerificationCode}.pdf` vào `uploads/certificates/` và cập nhật `Certificate.PdfUrl`. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Chưa hoàn thành điểm danh (`Confirmed`, `Waitlisted`, `NoShow`, `Excused`):** Ném `ConflictException` (`409` — `NOT_ATTENDED`).<br>- **E2 — Sự kiện chưa kết thúc (`UtcNow < Event.EndTime`):** Ném `ConflictException` (`409` — `EVENT_NOT_ENDED`).<br>- **E3 — Đã gửi đánh giá trước đó:** Ném `ConflictException` (`409` — `ALREADY_REVIEWED`), đồng thời DB bảo vệ bằng Unique Index `UX_feedbacks_registration_id`.<br>- **E4 — Đánh giá sao nằm ngoài `[1..5]`:** FluentValidation trả `400 Bad Request` và DB có `CK_feedbacks_rating`.<br>- **E5 — Sinh viên bấm tải PDF ngay lập tức trước khi Hangfire render xong:** Cơ chế fallback trong UC-13 sẽ tự động render trực tiếp (on-demand) và cache lại, sinh viên không bao giờ gặp lỗi file trống. |
| **Hậu điều kiện** | - Đánh giá được lưu trữ linh hoạt trên `jsonb` (khi `IsAnonymous = true`, API xem phản hồi của BTC che giấu `FullName` và `StudentCode`, chỉ hiển thị *"Sinh viên ẩn danh"*); bản ghi `Certificate` và tệp PDF có QR đã sẵn sàng. |
| **Quy tắc nghiệp vụ** | - Tuân thủ **BR-13**: Mỗi `Registration` có quan hệ 1–1 với `Feedback` và 1–1 với `Certificate`. |

---

### UC-13: Tải Chứng nhận điện tử PDF & Xác thực công khai qua mã QR

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-13** — Tải Chứng nhận điện tử PDF & Xác thực tính hợp lệ công khai qua mã QR |
| **Tác nhân chính** | Sinh viên (`Student`), Khách vãng lai / Nhà tuyển dụng / Hội đồng học bổng (`Guest`) |
| **Mô tả tóm tắt** | Cho phép sinh viên tải tệp PDF Chứng nhận điện tử của bản thân (có chống IDOR) để đính kèm vào CV/hồ sơ học bổng; đồng thời cung cấp cổng xác thực công khai không cần đăng nhập cho phép bên thứ ba quét mã QR trên PDF hoặc nhập `VerificationCode` để kiểm chứng chứng nhận thật/giả. |
| **Tiền điều kiện** | - Luồng Tải PDF: Đã đăng nhập; chứng nhận tồn tại trong bảng `certificates`.<br>- Luồng Xác thực công khai: Không yêu cầu đăng nhập (`[AllowAnonymous]`). |
| **Luồng sự kiện chính** | **Luồng A — Tải tệp Chứng nhận PDF (`GET /api/certificates/{id}/download`):**<br>1. Sinh viên mở trang **"Chứng nhận của tôi"** (`/student/certificates`) và nhấn **"Tải chứng nhận PDF"**.<br>2. `CertificateService.DownloadCertificatePdfAsync` nạp `Certificate` kèm `Registration`, `Student`, `Event`.<br>3. Kiểm tra phân quyền chống IDOR: `Student` chỉ tải của chính mình; `EventManager` chỉ tải của sự kiện mình phụ trách; `Admin` được phép tải.<br>4. Nếu `cert.PdfUrl` đã sẵn sàng (cache hit): trả trực tiếp `application/pdf`; nếu Hangfire chưa kịp render, fallback sinh trực tiếp bằng `QuestPdfCertificateService`.<br><br>**Luồng B — Xác thực công khai qua QR (`GET /api/public/certificates/verify/{verificationCode}`):**<br>1. Nhà tuyển dụng hoặc Phòng CTSV quét mã QR in trên PDF → mở `/verify/{VerificationCode}` (`PublicCertificateVerifyPage.tsx`).<br>2. Backend tra cứu theo Unique Index `UX_certificates_verification_code` và trả về `PublicCertificateVerificationDto` (`IsValid = true`, `VerificationCode = DNU-CERT-...`, `StudentName`, `StudentCode`, `EventTitle`, `FacultyName`, `EventDate`, `IssuedAt`).<br>3. Giao diện hiển thị huy hiệu **CHỨNG NHẬN HỢP LỆ** để đối chiếu trực tiếp. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Sinh viên A đoán GUID chứng nhận của sinh viên B để tải trộm:** Ném `ForbiddenException` (`403` — chống IDOR).<br>- **E2 — Nhà tuyển dụng quét mã giả mạo / chỉnh sửa `VerificationCode`:** Backend trả `404 Not Found` (`CERTIFICATE_INVALID`); giao diện hiển thị cảnh báo đỏ *"Mã chứng nhận không tồn tại hoặc không hợp lệ"*. |
| **Hậu điều kiện** | - Tệp PDF hợp lệ được tải về máy người dùng; bên thứ ba xác minh minh bạch tính xác thực của chứng nhận trong vài giây. |
| **Quy tắc nghiệp vụ** | - API xác thực công khai chỉ trả về các trường định danh tối thiểu phục vụ đối chiếu chứng nhận (không lộ Email, SĐT, điểm uy tín hay lịch sử cá nhân khác của sinh viên). |

---

### UC-14: Quản lý Học kỳ, Theo dõi tiến độ ĐRL, Chốt sổ & Xuất báo cáo Excel chuẩn Phòng CTSV

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-14** — Quản lý Học kỳ (`Semester`), Theo dõi tiến độ ĐRL cá nhân, Khóa sổ & Xuất báo cáo Excel 2 Sheets chuẩn Phòng CTSV |
| **Tác nhân chính** | Phòng CTSV (`Admin`), Chủ nhiệm Sự kiện (`EventManager`), Sinh viên (`Student`) |
| **Mô tả tóm tắt** | Quản trị vòng đời Học kỳ để phân tách dữ liệu ĐRL chính xác từng kỳ; cung cấp bảng theo dõi tiến độ ĐRL theo từng nhóm tiêu chí có áp trần `MaxPoints` cho sinh viên; cho phép Admin khóa sổ Học kỳ và xuất tệp Excel `.xlsx` 2 Sheets chuẩn Phòng CTSV bằng `ClosedXML`. |
| **Tiền điều kiện** | - Đã tồn tại danh mục `drl_categories` (TC1..TC4) và các bản ghi `semesters`.<br>- Dữ liệu ĐRL chỉ tính trên các bản ghi `Registration` đạt `Status == Attended`. |
| **Luồng sự kiện chính** | **Luồng A — Sinh viên xem tiến độ ĐRL (`GET /api/drl/my-summary?semesterId=...`):**<br>1. Sinh viên mở `/student/drl`, chọn Học kỳ (`IsCurrent = true`).<br>2. Nhóm các sự kiện `Attended` theo `DrlCategoryId` và **áp trần**: `EarnedPoints = Math.Min(category.MaxPoints, rawPoints)`.<br><br>**Luồng B — Quản lý & Khóa sổ Học kỳ (`POST /api/semesters`, `PATCH /api/semesters/{id}/lock`):**<br>1. Đầu kỳ mới, Admin tạo `Semester` (`2026-2027-HK1`) và đặt `IsCurrent = true`.<br>2. Cuối kỳ sau khi giải quyết hết giải trình, Admin khóa sổ (`IsLocked = true`) đóng băng toàn bộ dữ liệu ĐRL kỳ đó.<br><br>**Luồng C — Xuất báo cáo Excel ĐRL chuẩn Phòng CTSV (`ClosedXML`):**<br>1. **Theo sự kiện (`GET /api/events/{eventId}/export-drl` — `EventManager` / `Admin`):** Kiểm tra `EnsureCanManageEventAsync`, xuất sheet `BangDiemRenLuyen` với tên file ASCII an toàn.<br>2. **Toàn trường theo Học kỳ (`GET /api/drl/export-all?semesterId=...` — `Admin`):** Xuất workbook **2 Sheets**: Sheet 1 `TongHopSinhVien` (9 cột tổng hợp áp trần ĐRL theo từng SV) và Sheet 2 `ChiTietSuKien` (9 cột chi tiết từng sự kiện & giờ Check-in/Check-out GMT+7), định dạng thương hiệu cam Đại học Đại Nam `#F36F21`. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — `EventManager` cố gắng xuất ĐRL sự kiện của Chủ nhiệm khác:** Ném `ForbiddenException` (`403 FORBIDDEN_EVENT`).<br>- **E2 — Cố chỉnh sửa sự kiện thuộc Học kỳ đã khóa (`IsLocked = true`):** Từ chối `409 SEMESTER_LOCKED`.<br>- **E3 — Chưa có SV hoàn thành điểm danh:** Vẫn xuất file Excel hợp lệ chỉ có dòng tiêu đề, không lỗi 500. |
| **Hậu điều kiện** | - Tệp Excel `.xlsx` chuẩn múi giờ GMT+7 sẵn sàng nộp Phòng CTSV; dữ liệu Học kỳ đã khóa được đóng băng toàn vẹn. |
| **Quy tắc nghiệp vụ** | - Tuân thủ **BR-12** (Chỉ tính `Attended`, áp trần `MaxPoints` theo tiêu chí và theo Học kỳ). |

---

### UC-15: Quản trị Master Data, Import danh sách sinh viên hàng loạt từ Excel & Giám sát Dashboard

| Thuộc tính | Nội dung đặc tả |
| :--- | :--- |
| **Mã & Tên UC** | **UC-15** — Quản trị Master Data, Import danh sách sinh viên hàng loạt từ Excel & Giám sát Dashboard Thống kê 4 Vai trò |
| **Tác nhân chính** | Phòng CTSV (`Admin`), Chủ nhiệm Sự kiện (`EventManager` — chỉ Dashboard Chủ nhiệm) |
| **Mô tả tóm tắt** | Cung cấp bộ công cụ quản trị dữ liệu nền tảng (Khoa/Đơn vị, Học kỳ, Tiêu chí ĐRL, tài khoản đủ 4 vai trò), tính năng **Import hàng loạt sinh viên đầu khóa từ file Excel `.xlsx`** có báo cáo lỗi chi tiết từng dòng, và hệ thống Dashboard trực quan hóa biểu đồ cho Phòng CTSV và Chủ nhiệm Sự kiện. |
| **Tiền điều kiện** | - Tác nhân đăng nhập vai trò `Admin` (Master Data, Import & Admin Dashboard) hoặc `EventManager` (Manager Dashboard). |
| **Luồng sự kiện chính** | **Luồng A — Quản trị Master Data:**<br>1. Admin thêm/sửa/vô hiệu hóa danh mục `Faculty`, `Semester`, `DrlCategory`, và quản lý tài khoản đủ 4 vai trò (`Admin`, `EventManager`, `TicketScanner`, `Student`), bao gồm khóa/mở khóa tài khoản và điều chỉnh `ReputationScore` có ghi `reputation_logs`.<br><br>**Luồng B — Import danh sách sinh viên hàng loạt (`GET /api/admin/users/import-template` & `POST /api/admin/users/import-students`):**<br>1. Admin tải file mẫu `.xlsx` (`Sheet: ImportSinhVien`, 6 cột: `StudentCode`, `FullName`, `Email`, `FacultyCode`, `PhoneNumber`, `InitialPassword`).<br>2. Admin tải lên file danh sách tân sinh viên; hệ thống đọc bằng `ClosedXML`, tải trước tập `FacultyCode`, `Email`, `StudentCode` vào `HashSet` tra cứu `O(1)`, kiểm tra hợp lệ từng dòng, băm mật khẩu BCrypt và nạp hàng loạt.<br>3. Trả báo cáo tổng kết: `TotalRows`, `SuccessCount`, `FailureCount` và mảng `Errors` chi tiết từng số dòng.<br><br>**Luồng C — Giám sát Dashboard Thống kê (`GET /api/dashboard/admin` & `/api/dashboard/manager`):**<br>1. **Admin Dashboard (`/admin`):** Tổng sự kiện, sự kiện chờ duyệt, tổng lượt đăng ký, tỷ lệ tham dự thực tế, biểu đồ xu hướng 6 tháng, **Top 5 Khoa / Đơn vị** tích cực nhất và bảng cảnh báo sinh viên No-Show/uy tín thấp.<br>2. **Manager Dashboard (`/manager`):** Tự động lọc theo `Event.ManagerUserId == actorUserId`; hiển thị thống kê tỷ lệ tham dự thực tế từng sự kiện phụ trách, điểm sao đánh giá trung bình và biểu đồ phân bố 1–5 sao. |
| **Luồng rẽ nhánh / Xử lý ngoại lệ** | - **E1 — Xóa Khoa/Tiêu chí ĐRL đang có dữ liệu ràng buộc:** Ràng buộc khóa ngoại `DeleteBehavior.Restrict` bảo vệ toàn vẹn tham chiếu.<br>- **E2 — File Excel sai cấu trúc cột tiêu đề hoặc hỏng định dạng:** Trả `400 Bad Request` và không ghi dữ liệu nào vào DB.<br>- **E3 — File Excel có dòng trùng MSSV / Email sai định dạng:** Hệ thống nạp sạch các dòng hợp lệ và trả về danh sách chi tiết từng dòng lỗi (`FailureCount` + `Errors`). |
| **Hậu điều kiện** | - Dữ liệu danh mục đồng bộ toàn trường; tài khoản sinh viên khởi tạo nhanh, an toàn; lãnh đạo Phòng CTSV và Chủ nhiệm Sự kiện nắm bắt tức thời hiệu quả hoạt động. |
| **Quy tắc nghiệp vụ** | - Cấm xóa cứng thực thể Master Data đang có sự kiện tham chiếu (`DeleteBehavior.Restrict`). Mọi truy vấn tổng hợp Dashboard dùng `AsNoTracking()`. |
