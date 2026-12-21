# TÀI LIỆU 05: KỊCH BẢN DEMO BẢO VỆ ĐATN (12–15 PHÚT) VÀ BỘ 35 CÂU HỎI PHẢN BIỆN HÓC BÚA

**Tên đề tài:** Xây dựng Hệ thống Đăng ký & Quản lý Sự kiện và Điểm rèn luyện Sinh viên Trường Đại học Đại Nam (**DNU UniEvent — Mô hình 4 Vai trò Cấp Trường**)  
**Phạm vi tài liệu:** Kịch bản trình diễn trực tiếp sản phẩm (Live Demo) theo từng phút trên 2 thiết bị song song (Laptop Admin/Chủ nhiệm SK & Điện thoại Sinh viên/Người Soát Vé) kèm Bộ **35 Câu hỏi Phản biện chuyên sâu nhất** chia theo 5 nhóm kiến thức cùng đáp án chuẩn điểm tối đa trước Hội đồng Chấm Đồ án Tốt nghiệp.  
**Phiên bản tài liệu:** 2.0 (Đồng bộ 100% Mô hình 4 Vai trò Đại học Đại Nam & Số liệu thực nghiệm PostgreSQL 16)

---

## Mục lục
1. [Kịch bản Trình diễn Demo Bảo vệ ĐATN (12–15 phút)](#1-kịch-bản-trình-diễn-demo-bảo-vệ-đatn-1215-phút)
2. [Bộ 35 Câu hỏi Phản biện Hóc búa Nhất & Đáp án Trả lời Xuất sắc](#2-bộ-35-câu-hỏi-phản-biện-hóc-búa-nhất--đáp-án-trả-lời-xuất-sắc)
   - [Nhóm 1: Kiến trúc Phần mềm & Clean Architecture (Câu 1 – Câu 7)](#nhóm-1-kiến-trúc-phần-mềm--clean-architecture-câu-1--câu-7)
   - [Nhóm 2: Concurrency & Cơ sở dữ liệu PostgreSQL (Câu 8 – Câu 14)](#nhóm-2-concurrency--cơ-sở-dữ-liệu-postgresql-câu-8--câu-14)
   - [Nhóm 3: Bảo mật QR, GPS, Chống gian lận, JWT & IDOR (Câu 15 – Câu 21)](#nhóm-3-bảo-mật-qr-gps-chống-gian-lận-jwt--idor-câu-15--câu-21)
   - [Nhóm 4: Nghiệp vụ ĐRL, Uy tín & Xử lý sự cố thực tế tại Hội trường (Câu 22 – Câu 28)](#nhóm-4-nghiệp-vụ-đrl-uy-tín--xử-lý-sự-cố-thực-tế-tại-hội-trường-câu-22--câu-28)
   - [Nhóm 5: Kiểm thử, Triển khai & Hướng phát triển mở rộng (Câu 29 – Câu 35)](#nhóm-5-kiểm-thử-triển-khai--hướng-phát-triển-mở-rộng-câu-29--câu-35)

---

## 1. Kịch bản Trình diễn Demo Bảo vệ ĐATN (12–15 phút)

### 1.1. Chuẩn bị trước giờ Bảo vệ (Checklist 10 phút trước khi lên trình bày)

- **Hạ tầng khởi chạy:** Đảm bảo 4 container Docker (`postgres`, `backend`, `frontend`, `nginx`) đã khởi động khỏe mạnh (`GET http://localhost/health` trả `Healthy`).
- **Tài khoản Seed sẵn sàng (`DbInitializer`):**

| Vai trò | Email / Mã định danh | Mật khẩu | Cửa sổ trình duyệt / Thiết bị |
| :--- | :--- | :--- | :--- |
| **1. Admin (Phòng CTSV)** | `admin@dainam.edu.vn` | `Admin@123` | Chrome Profile 1 (Laptop — Chiếu lên máy chiếu) |
| **2. Chủ nhiệm SK (`EventManager`)** | `manager.cntt@dainam.edu.vn` | `Manager@123` | Chrome Profile 2 / Quick Switch Dock |
| **3. Người Soát Vé (`TicketScanner`)** | `scanner01@dainam.edu.vn` / `NV202601` | `Scanner@123` | Điện thoại hoặc Mobile View (`/scanner`) |
| **4. Sinh viên 1 (`SV01`)** | `sv01@dainam.edu.vn` / `1671020001` | `Student@123` | Điện thoại thật (hoặc Chrome Mobile View + Sensors GPS) |
| **Sinh viên 2 (`SV02`)** | `sv02@dainam.edu.vn` / `1671020002` | `Student@123` | Cửa sổ Ẩn danh Mobile View (demo Waitlist & quét hộ) |

- **Tab mở sẵn trên Laptop:**
  1. `http://localhost:5173` (Cổng DNU UniEvent — Login-First `/login` có 4 thẻ vai trò 1-Click)
  2. `http://localhost:5000/hangfire` (Hangfire Dashboard — chứng minh không cần Redis)
  3. `http://localhost:5000/swagger` (Swagger API Documentation)
  4. Một cửa sổ Terminal hiển thị kết quả thực nghiệm: `dotnet test StudentEvent.sln` (**45/45 PASS**), `run_security_audit_tests.py` (**7/7 — 62/62 PASS**), và `run_concurrency_benchmark.py` (**100 luồng / 10 chỗ / Overbooking = 0** trên PostgreSQL 16 thật).
- **Lưu ý kỹ thuật GPS & Camera khi Demo trong phòng bảo vệ:**
  - Nếu dùng điện thoại thật qua LAN, trình duyệt di động yêu cầu **HTTPS** để bật Camera & Geolocation. Nếu trình diễn cục bộ trong phòng bảo vệ, sử dụng sẵn bộ **Giả lập GPS** trên thanh `4 Vai trò Demo` hoặc Chrome DevTools Sensors với 2 tọa độ thực của **Trường Đại học Đại Nam — Số 1 Phố Xốm, Phú Lãm, Hà Đông**: (1) Trong bán kính khuôn viên `20.94715, 105.75920` (~10m) và (2) Ngoài bán kính khu vực Ba La `20.95350, 105.76400` (~880m) — giúp Hội đồng thấy rõ cả trường hợp *Hợp lệ* lẫn *Chặn sai GPS*.

---

### 1.2. Kịch bản Trình diễn Chi tiết theo Từng Phút (Tổng thời lượng: 14 phút)

| Khung giờ | Phân đoạn Demo | Thao tác trên Laptop (Admin / Chủ nhiệm SK) | Thao tác trên Điện thoại / Mobile View (Sinh viên / Người Soát Vé) | Điểm nhấn kỹ thuật ("Wow Moment") cần chỉ cho Hội đồng |
| :---: | :--- | :--- | :--- | :--- |
| **00:00 – 01:30** | **1. Cửa ngõ Login-First, Phân công Chủ nhiệm & Kiểm duyệt thông minh** | - Mở `/` tự động về `/login` (ảnh khuôn viên Phố Xốm + 4 thẻ vai trò).<br>- Đăng nhập **Chủ nhiệm SK (`manager.cntt`)** → vào `/manager/events`, tạo đề xuất sự kiện sức chứa `MaxCapacity = 1`, địa điểm trùng giờ tại *Hội trường Lớn Tòa GD1*, bật `RequireCheckOut = true`.<br>- Chuyển sang **Admin (`admin`)** → `/admin/approvals` → mở Drawer chi tiết → nhấn **Phê duyệt**. | *(Sinh viên)* Mở `/events`: chứng minh sự kiện `Pending` hoàn toàn ẩn trước khi duyệt; ngay sau khi Admin phê duyệt mới xuất hiện kèm bản đồ Leaflet ghim tọa độ Số 1 Phố Xốm. | - Chỉ rõ **cảnh báo trùng địa điểm & khung giờ tự động** (`ScheduleConflictWarnings`) ngay lúc Admin duyệt.<br>- Nhấn mạnh kiểm tra **Magic Bytes** khi upload poster và nhật ký kiểm toán `EventApprovalLog`. |
| **01:30 – 04:00** | **2. Đăng ký Concurrency (`MaxCapacity = 1`) & Smart Waitlist FIFO** | - Mở sẵn `/manager/events/{id}/registrations` để Hội đồng quan sát biến động sĩ số trực tiếp. | - **SV01 (`1671020001`)** bấm **Đăng ký tham gia** sự kiện `MaxCapacity = 1` → Nhận ngay `Confirmed` + mã vé QR `DNU-...`.<br>- **SV02 (`1671020002`)** bấm đăng ký cùng sự kiện → Tự động vào `Waitlisted` (chưa có mã vé).<br>- **SV01** vào `/student/registrations` bấm **Hủy** (trước > 2 giờ).<br>- Làm mới màn hình **SV02**: tự động nhảy từ `Waitlisted → Confirmed`, cấp ngay mã vé QR `DNU-...` và thông báo `WaitlistPromoted`! | - Giải thích cơ chế **3 lớp chống Overbooking** (`FOR UPDATE` + `xmin` + `CHECK`), tách gửi Email ra ngoài Transaction.<br>- Mở kết quả benchmark thật **100 luồng tranh 10 suất trên PostgreSQL 16**: `Confirmed=10`, `Waitlisted=90`, `Overbooking=0`, `HTTP 500=0`, đôn đúng 3 người FIFO. |
| **04:00 – 05:30** | **3. Kênh 1 — Phân công & Vận hành Trạm Soát Vé (`TicketScanner`)** | - **Chủ nhiệm SK (`manager.cntt`)** bấm **Phân công Soát vé** trên sự kiện đang mở cổng Check-in (*Hội thảo Khoa CNTT*) để xác nhận gán `Phạm Quốc Bảo (NV202601)`. | - Đăng nhập **Người Soát Vé (`scanner01`)** vào thẳng `/scanner` (**Trạm Soát Vé QR**).<br>- Nhập/quét mã vé **`DNU-26AI-0001`** của SV01 → Hiển thị **Thẻ Đối Chiếu Sinh Viên cỡ lớn** (`Trần Hoàng Anh`, `1671020001`, `100/100 Uy tín`, badge xanh `VÉ HỢP LỆ`) mà chưa ghi DB (`InspectTicket` chỉ đọc).<br>- Bấm **Xác nhận Cho Qua Cổng (Check-in)** → cập nhật realtime `50%`. | - Nhấn mạnh nguyên tắc **Least Privilege**: `TicketScanner` chỉ được soát vé đúng sự kiện được gán (`event_scanner_assignments`), bị chặn `403` với mọi sự kiện khác và không có quyền sửa/xóa sự kiện. |
| **05:30 – 08:30** | **4. Kênh 2 — Điểm danh Chống gian lận 4 lớp (QR động 30s + GPS Phố Xốm + Fingerprint + SignalR)** | - **Chủ nhiệm SK** mở `/manager/events/{id}/live-qr` chế độ **Toàn màn hình** (mã QR lớn, vòng đếm ngược 30 giây, bộ đếm *Đã Check-in / Hoàn thành* kết nối **SignalR**).<br>- Quan sát sau 30 giây mã QR tự động xoay vòng. | - **Kịch bản lỗi 1 (Ngoài GPS):** Bật giả lập *Ngoài >800m* → **SV02** quét QR → Hệ thống **chặn 403** (`OUT_OF_GPS_RADIUS`).<br>- **Kịch bản lỗi 2 (QR cũ / giả mạo):** Gửi QR quá 60s → **chặn 409** (`INVALID_DYNAMIC_QR`).<br>- **Kịch bản thành công:** Bật *Trong Phố Xốm* → **SV02** quét QR mới nhất → **Thành công!**<br>- **Kịch bản chống quét hộ:** Đăng nhập tài khoản khác trên **cùng thiết bị** quét lại → Chặn `403 DEVICE_ALREADY_USED_FOR_EVENT` & lưu `suspicious_check_in_logs`. | - **Khoảnh khắc ấn tượng nhất:** Khi SV02 quét thành công, bộ đếm trên màn chiếu Laptop **nhảy số tức thì qua SignalR** không cần F5!<br>- Nhấn mạnh QR động hoàn toàn **Stateless HMAC-SHA256**, không tốn Redis, so sánh `FixedTimeEquals`. |
| **08:30 – 10:00** | **5. Check-out kiểm soát thời lượng & Điểm danh dự phòng tại cổng** | - Chuyển màn chiếu sang chế độ **QR Check-out** để minh họa quy tắc bắt buộc đủ **≥ 50% thời lượng** (hoặc 30 phút cuối) mới chuyển `Attended`. | - Thử quét QR Check-out ngay sau khi vừa Check-in 1 phút → Hệ thống báo lỗi `CHECKOUT_TOO_EARLY` kèm số phút tối thiểu cần tham dự. | - Giải quyết triệt để hai câu hỏi thực tế Hội đồng hay hỏi nhất: *"Sinh viên quét xong bỏ về thì sao?"* và *"Hết pin / mất mạng tại hội trường thì sao?"*. |
| **10:00 – 11:30** | **6. Hangfire No-Show, Sổ cái Uy tín 2 chiều & Giải trình 72h** | - Mở **`http://localhost:5000/hangfire`** → mục *Recurring Jobs*: chỉ 2 job `event-reminders-24h-1h` (15 phút) và `process-ended-events-noshow` (30 phút).<br>- Chuyển sang màn hình **Chủ nhiệm SK / Admin** duyệt 1 đơn **Giải trình vắng mặt (`AbsenceAppeal`)** kèm minh chứng → chuyển `NoShow → Excused`. | - Mở `/student/profile`: hiển thị **Sổ cái Điểm uy tín (`reputation_logs`)** ghi rõ từng dòng biến động `-15`/`-10` (NoShow) và hoàn điểm khi duyệt giải trình + tự động gỡ khóa đăng ký. | - Chứng minh Hangfire chạy bền vững trên **PostgreSQL schema `hangfire`**, không cần Redis.<br>- Thể hiện tính nhân văn, công bằng của hệ thống (phạt nghiêm đăng ký ảo nhưng có lối mở minh bạch trong 72 giờ). |
| **11:30 – 13:00** | **7. Khảo sát ẩn danh → Chứng nhận PDF QuestPDF → Xác thực QR công khai** | - Mở Hangfire *Succeeded Jobs* chỉ tác vụ `CertificateGenerationJob` vừa hoàn tất trong < 1 giây.<br>- Mở Dashboard Chủ nhiệm thấy điểm sao trung bình cập nhật và nhận xét ẩn danh hiển thị *"Sinh viên ẩn danh"*. | - **SV02** (đã `Attended` sự kiện kết thúc) mở `FeedbackModal`: đánh giá 5 sao, bật **Ẩn danh** → Gửi.<br>- Vào `/student/certificates` bấm **Tải chứng nhận PDF**: mở tệp Chứng nhận A4 ngang có mã QR.<br>- Mở tab Ẩn danh (vai **Nhà tuyển dụng**) vào `/verify/{VerificationCode}` → Hiển thị huy hiệu **CHỨNG NHẬN HỢP LỆ**. Sửa 1 ký tự URL → Báo **Không hợp lệ**. | - API nộp khảo sát trả về tức thì nhờ đẩy QuestPDF sang Hangfire.<br>- Chứng nhận điện tử `DNU-CERT-...` chống làm giả Photoshop, xác thực công khai không cần đăng nhập. |
| **13:00 – 14:30** | **8. Điểm rèn luyện Học kỳ, Gợi ý bù khuyết & Xuất Excel 2 Sheets chuẩn CTSV** | - **Admin** mở `/admin` (Dashboard toàn trường): chỉ biểu đồ xu hướng 6 tháng, Top Khoa/Đơn vị, danh sách cảnh báo uy tín thấp.<br>- Bấm **Xuất Excel ĐRL toàn trường** (`ClosedXML`) và mở trực tiếp file `.xlsx` 2 Sheets (`TongHopSinhVien` + `ChiTietSuKien`) trên máy chiếu cho Hội đồng kiểm tra. | - **SV02** mở `/student/drl`: chỉ thanh tiến độ 4 tiêu chí `TC1..TC4` (áp trần `MaxPoints`), mục **Gợi ý sự kiện bù khuyết ĐRL** cho tiêu chí còn thiếu điểm. | - Kết thúc tròn trịa toàn bộ vòng đời khép kín 4 vai trò từ đề xuất/phân công → đăng ký → soát vé/điểm danh → ĐRL → chứng nhận → báo cáo quản trị. |

---

## 2. Bộ 35 Câu hỏi Phản biện Hóc búa Nhất & Đáp án Trả lời Xuất sắc

---

### Nhóm 1: Kiến trúc Phần mềm & Clean Architecture (Câu 1 – Câu 7)

#### Câu 1: Áp dụng Clean Architecture 4 tầng cho đồ án sinh viên có gây phức tạp hóa không cần thiết (Over-engineering) không? Em kiểm soát thế nào để mã nguồn thực sự tuân thủ chứ không chỉ "vẽ trên slide"?
> **Đáp án:**  
> - **Trọng tâm:** Clean Architecture không gây dư thừa trong UniEvent vì hệ thống chứa nhiều quy tắc nghiệp vụ phức tạp và độc lập với hạ tầng (chống Overbooking, HMAC QR 30s, Haversine GPS, áp trần ĐRL, Sổ cái uy tín). Việc tách 4 tầng giúp viết Unit Test cho toàn bộ logic cốt lõi chỉ trong vài mili-giây mà không cần bật PostgreSQL hay SMTP.
> - **Bằng chứng thực thi:** Em không chỉ giữ kỷ luật bằng tay mà đã viết bài kiểm thử kiến trúc tự động (**Architecture Fitness Function**) tại `StudentEvent.Tests/ArchitectureTests.cs`. Bài test dùng Reflection kiểm tra `GetReferencedAssemblies()` của `StudentEvent.Domain` và `StudentEvent.Application`, tự động **fail build** nếu có bất kỳ tham chiếu nào tới `Microsoft.EntityFrameworkCore`, `Npgsql`, `Hangfire`, hay `MailKit`.

#### Câu 2: Tại sao em chọn kiến trúc Modular Monolith (.NET 8) thay vì Microservices vốn đang phổ biến? Khi nào hệ thống này mới thực sự cần tách Microservices?
> **Đáp án:**  
> - **Trọng tâm:** Với quy mô trường đại học (10.000–30.000 sinh viên, 150–400 sự kiện/kỳ), **Modular Monolith theo Clean Architecture** là lựa chọn tối ưu về hiệu năng, độ tin cậy giao dịch và chi phí vận hành.
> - **Lập luận kỹ thuật:** Các nghiệp vụ cốt lõi như *Hủy vé + Đôn Waitlist + Ghi Notification* hay *Duyệt khiếu nại + Đổi trạng thái vé + Ghi Sổ cái uy tín + Gỡ khóa User* đòi hỏi **giao dịch ACID cục bộ** ngay trên PostgreSQL. Nếu tách Microservices sớm, em phải gánh thêm độ phức tạp của Saga/Outbox Pattern, độ trễ mạng RPC và khó debug.
> - **Điều kiện tách trong tương lai:** Chỉ nên tách các dịch vụ độc lập theo tải riêng biệt như *Notification/Email Service* hoặc *Certificate PDF Rendering Service* khi triển khai đa trường (Multi-tenant SaaS quy mô hàng triệu sinh viên). Vì mã nguồn đã chia mô-đun sạch qua Interface (`IEmailService`, `ICertificatePdfService`), việc trích xuất sang Microservice sau này rất ít phải viết lại.

#### Câu 3: Em nói tuân thủ Clean Architecture, vậy tại sao `DashboardService` lại nằm trong `StudentEvent.Infrastructure` và truy vấn trực tiếp `StudentEventDbContext` thay vì đi qua Repository ở `Application`?
> **Đáp án:**  
> - **Trọng tâm:** Đây là một quyết định có chủ đích theo tinh thần **CQRS nhẹ (Pragmatic Read/Write Separation)** và vẫn tuân thủ 100% Dependency Rule của Clean Architecture.
> - **Giải thích:** Interface `IDashboardService` và các DTO kết quả (`AdminDashboardDto`, `ManagerDashboardDto`) vẫn định nghĩa ở tầng `Application`, nên `API` và `Application` không hề biết đến EF Core. Các màn hình tổng hợp báo cáo (Read-heavy) cần `JOIN`, `GROUP BY`, `Include` qua nhiều bảng để tính xu hướng 6 tháng và phân bố sao; ép các truy vấn báo cáo phức tạp đi qua Generic Repository sẽ tạo ra hàng loạt method thừa và dễ sinh lỗi N+1. Ngược lại, toàn bộ luồng ghi nghiệp vụ (Write-side) đều đi chặt chẽ qua Repository + `IUnitOfWork` + Domain Entity.

#### Câu 4: Tại sao Frontend không gọi `fetch` trực tiếp trong các trang React cho gọn mà bắt buộc chia Feature-Sliced và đi qua `axiosClient.ts`?
> **Đáp án:**  
> - **Trọng tâm:** Việc tập trung hóa toàn bộ HTTP qua `src/api/axiosClient.ts` giải quyết 4 bài toán cắt ngang (Cross-cutting Concerns) mà gọi `fetch` rải rác sẽ gây lặp code và lỗi đồng bộ: (1) Tự động đính kèm `Authorization: Bearer <token>`, (2) Cơ chế tự động làm mới JWT bằng hàng đợi `isRefreshing` + `failedQueue`, (3) Giải nén thống nhất thông điệp lỗi Validation từ `ApiResponse<T>`, và (4) Cấu hình `baseURL` & `timeout` tập trung.
> - **Lợi ích Feature-Sliced (`src/features/<tính-năng>/`):** Khi chỉnh sửa hoặc mở rộng một nghiệp vụ (ví dụ `checkin` hay `appeals`), toàn bộ `api.ts`, `types.ts`, `components/`, `pages/` nằm gọn trong 1 thư mục, giảm mạnh độ phụ thuộc chéo giữa các màn hình.

#### Câu 5: Nếu nhà trường muốn chuyển nơi lưu ảnh Poster và PDF Chứng nhận từ ổ cứng container sang AWS S3 / MinIO, hoặc đổi MailKit SMTP sang dịch vụ gửi mail AWS SES/SendGrid, em phải sửa bao nhiêu tầng?
> **Đáp án:**  
> - **Trọng tâm:** Chỉ cần thêm 1 lớp triển khai mới tại tầng **`StudentEvent.Infrastructure`** và đổi đúng 1 dòng đăng ký DI trong `Infrastructure/DependencyInjection.cs` — **0 dòng sửa đổi** ở `Domain`, `Application` và `API`.
> - **Dẫn chứng:** Tầng `Application` chỉ giao tiếp thông qua các cổng trừu tượng `IFileStorageService` và `IEmailService` trong `ApplicationAbstractions.cs`. Đây chính là minh họa trực quan nhất cho nguyên lý **Dependency Inversion Principle (chữ D trong SOLID)**.

#### Câu 6: Tại sao các Service trong `Application` lại ném `ConflictException`, `ForbiddenException`, `NotFoundException` thay vì trả về đối tượng `Result` hay mã HTTP `409`/`403` trực tiếp?
> **Đáp án:**  
> - **Trọng tâm:** Tầng `Application` phải độc lập hoàn toàn với giao thức HTTP (không phụ thuộc `Microsoft.AspNetCore.Mvc`), nên Service chỉ thể hiện vi phạm quy tắc miền qua hệ thống phân cấp `DomainException` mang kèm mã lỗi định danh máy đọc được (`ErrorCode` như `EVENT_FULL`, `OUT_OF_GPS_RADIUS`, `CHECKOUT_TOO_EARLY`).
> - **Cơ chế ánh xạ tập trung:** `GlobalExceptionMiddleware` ở tầng `API` bắt thống nhất mọi ngoại lệ: `ValidationException → 400`, `UnauthorizedException → 401`, `ForbiddenException → 403`, `NotFoundException → 404`, `ConflictException → 409`, và mọi lỗi hệ thống ngoài ý muốn → `500` (đồng thời ghi log đầy đủ ở server nhưng ẩn stack trace khỏi client để chống lộ thông tin nội bộ). Nhờ vậy Controller cực kỳ mỏng và mọi phản hồi lỗi đều có cấu trúc JSON `ApiResponse<T>` đồng nhất.

#### Câu 7: Dùng `Hangfire.PostgreSql` chạy chung cơ sở dữ liệu với Web API, nếu có job gửi hàng nghìn email hoặc render hàng trăm PDF thì có làm treo CSDL và ảnh hưởng sinh viên đang điểm danh không? Em xử lý thế nào?
> **Đáp án:**  
> - **Trọng tâm:** Có rủi ro tranh chấp tài nguyên nếu không tách cấu hình tốt, và em đã chủ động kiểm soát bằng 3 biện pháp kỹ thuật:
>   1. **Tách schema riêng (`hangfire`):** Giữ sạch schema nghiệp vụ `public`, tránh xung đột migration.
>   2. **Giới hạn độ đồng thời Worker & Queue Priority:** Cấu hình `WorkerCount` hợp lý và chia hàng đợi ưu tiên (ví dụ queue `critical` cho thông báo khẩn, queue `default` cho PDF/Email) để Hangfire không chiếm hết Connection Pool của PostgreSQL (mặc định Npgsql pool = 100 kết nối).
>   3. **Không giữ DB Transaction khi gọi I/O bên ngoài:** Các thao tác gọi SMTP (`MailKit`) hoặc ghi file PDF đều chạy **sau khi Commit** hoặc nạp dữ liệu bằng `AsNoTracking()`, nên không gây khóa bảng `events` hay `registrations`. Khi tải lớn hơn nữa, chỉ cần tách container chạy riêng `AddHangfireServer()` nối về cùng DB hoặc dùng Read Replica.

---

### Nhóm 2: Concurrency & Cơ sở dữ liệu PostgreSQL (Câu 8 – Câu 14)

#### Câu 8: Đã dùng khóa bi quan `SELECT ... FOR UPDATE` rồi, tại sao em vẫn cấu hình thêm khóa lạc quan `UseXminAsConcurrencyToken()` và `CHECK` Constraint ở PostgreSQL? Có bị thừa không?
> **Đáp án:**  
> - **Trọng tâm:** Hoàn toàn không thừa — đó là kiến trúc **Phòng thủ chiều sâu 3 lớp (Defense-in-Depth)** vì mỗi lớp giải quyết một nguy cơ khác nhau:
>   1. **`SELECT ... FOR UPDATE` (Lớp chủ động tối ưu hiệu năng tranh chấp):** Tuần tự hóa các luồng đăng ký/hủy cùng 1 sự kiện ngay từ đầu giao dịch để luồng đến sau thấy ngay trạng thái mới và rẽ sang `Waitlisted` êm ái, không gây bão lỗi retry.
>   2. **PostgreSQL `xmin` (Lớp bảo vệ trước lỗi lập trình & các luồng cập nhật khác):** Nếu trong tương lai một chức năng mới cập nhật `events` mà lập trình viên quên dùng `GetByIdForUpdateAsync`, `xmin` vẫn tự động bắt được xung đột phiên bản (`DbUpdateConcurrencyException`) và kích hoạt retry 3 lần thay vì ghi đè mất dữ liệu (Lost Update).
>   3. **`CHECK ("RegisteredCount" <= "MaxCapacity")` (Lớp bất biến cuối cùng):** Ngay cả khi có thao tác SQL trực tiếp hoặc bug ở tầng ứng dụng, PostgreSQL vẫn kiên quyết từ chối commit dữ liệu vi phạm sức chứa hội trường.

#### Câu 9: `SELECT ... FOR UPDATE` có nguy cơ gây Deadlock hoặc làm tắc nghẽn (Bottleneck) khi 500 sinh viên bấm đăng ký cùng một sự kiện không? Em phòng tránh Deadlock bằng cách nào?
> **Đáp án:**  
> - **Trọng tâm về Bottleneck:** Khóa `FOR UPDATE` trong UniEvent là **Row-Level Lock** trên đúng **1 bản ghi `events.Id` duy nhất**, không khóa bảng và không ảnh hưởng sinh viên đăng ký các sự kiện khác. Trong transaction chỉ thực hiện vài câu SQL nhẹ mất ~5–10ms (tuyệt đối không gọi SMTP hay render file trong transaction), nên 1 dòng sự kiện xử lý tuần tự được 100–200 đăng ký/giây — đủ mượt cho hội trường đại học.
> - **Trọng tâm về Deadlock:** Deadlock chỉ xảy ra khi 2 giao dịch khóa nhiều tài nguyên theo **thứ tự ngược nhau** (ví dụ Tx1 khóa Event A → Event B, Tx2 khóa Event B → Event A). Trong UniEvent, mọi giao dịch (`RegisterAsync`, `CancelByEventAsync`, `UpdateEventAsync`, `CancelEventAsync`) đều tuân thủ **quy ước thứ tự khóa thống nhất (Lock Ordering)**: luôn khóa duy nhất bản ghi `Event` cha trước, sau đó mới thao tác trên bảng con `registrations` — do đó không thể hình thành chu trình chờ (wait-for cycle) gây Deadlock.

#### Câu 10: Trong `RegistrationConcurrencyTests`, em test 10 luồng đồng thời bằng `UseInMemoryDatabase` và `SemaphoreSlim`. Em đã kiểm chứng thực tế cơ chế `SELECT ... FOR UPDATE` trên PostgreSQL 16 thật chưa?
> **Đáp án:**  
> - **Trọng tâm:** Em kiểm chứng đầy đủ trên **cả 2 tầng**:
>   - **Unit/Component Concurrency Test (`RegistrationConcurrencyTests`):** Chạy siêu nhanh (< 1 giây) trong CI không cần Docker để chứng minh logic `RegistrationService` dưới tranh chấp 10 luồng song song (đúng `1 Confirmed`, `9 Waitlisted`).
>   - **Kiểm chứng thực nghiệm trên PostgreSQL 16 thật (`qa-automation/python-verifier/run_concurrency_benchmark.py`):** Em đã bắn trực tiếp **100 luồng sinh viên đồng thời** (đồng bộ qua `threading.Barrier`) tranh **10 chỗ** trên container **PostgreSQL 16** thật: kết quả đạt **`Confirmed = 10`**, **`Waitlisted = 90`**, **`Overbooking = 0`**, **`HTTP 500 = 0`** trong `1.907s` (`52.45 req/s`), sau đó hủy đồng thời `3` vé xác nhận hệ thống đôn chính xác `3` sinh viên đứng đầu `Waitlist` theo đúng thứ tự FIFO!

#### Câu 11: Tại sao em không tạo ràng buộc `UNIQUE (EventId, StudentId)` thông thường trên bảng `registrations` mà lại dùng Filtered Unique Index `WHERE "Status" <> 'Cancelled'`?
> **Đáp án:**  
> - **Trọng tâm:** Nếu dùng `UNIQUE (EventId, StudentId)` thông thường, khi sinh viên hủy vé trước hạn (`Status = Cancelled`) rồi sau đó đổi ý muốn đăng ký lại, hệ thống chỉ có 2 lựa chọn tệ: hoặc chặn không cho đăng ký lại, hoặc phải xóa cứng/ghi đè bản ghi cũ làm **mất hoàn toàn lịch sử hủy vé (Audit Trail)**.
> - **Giải pháp PostgreSQL Partial Unique Index:** Với `WHERE "Status" <> 'Cancelled'`, PostgreSQL vẫn cưỡng chế tuyệt đối chỉ tối đa **1 lượt đăng ký đang hoạt động** cho mỗi cặp `(EventId, StudentId)` (chặn cả lỗi double-click 2 request song song), đồng thời cho phép tồn tại nhiều bản ghi `Cancelled` lịch sử của các lần hủy trước đó. Thiết kế tương tự được áp dụng cho `UX_users_student_code` và `UX_registrations_ticket_code`.

#### Câu 12: Nếu 2 sinh viên `Confirmed` hủy vé trong cùng 1 mili-giây, liệu hệ thống có vô tình đôn cùng 1 sinh viên Waitlist lên 2 lần không? Và nếu người đứng đầu Waitlist bị trùng lịch sự kiện khác thì sao?
> **Đáp án:**  
> - **Trọng tâm chống đôn trùng:** Không thể xảy ra vì cả hai yêu cầu hủy vé (`CancelByEventAsync`) đều phải lấy khóa độc quyền **`SELECT ... FOR UPDATE`** trên cùng bản ghi `Event` đó. Giao dịch hủy thứ nhất chạy xong và Commit (SV Waitlist #1 đã chuyển thành `Confirmed`), lúc đó giao dịch hủy thứ hai mới vào, truy vấn danh sách `Waitlisted` mới nhất và tự động đôn SV Waitlist #2.
> - **Trọng tâm Smart Waitlist:** Trong `WaitlistPromotionService.PromoteEligibleAsync`, vòng lặp duyệt ứng viên theo thứ tự FIFO (`ORDER BY RegisteredAt ASC, Id ASC`) và kiểm tra 3 điều kiện cho từng người: (1) `IsActive == true`, (2) `!IsLocked(UtcNow)`, và (3) `!HasOverlappingConfirmedEventAsync(...)`. Nếu ứng viên đầu tiên bị khóa uy tín hoặc đã đăng ký sự kiện khác trùng giờ, hệ thống **bỏ qua mượt mà** và đôn ngay ứng viên hợp lệ kế tiếp để không bao giờ lãng phí ghế trống.

#### Câu 13: Tại sao em lưu câu trả lời khảo sát vào cột `jsonb` thay vì chuẩn hóa thành 2 bảng `survey_questions` và `survey_answers` theo chuẩn 3NF? Đánh đổi là gì?
> **Đáp án:**  
> - **Trọng tâm:** Các trường cốt lõi dùng thường xuyên cho biểu đồ Dashboard và ràng buộc toàn vẹn (`Rating` 1..5 có `CHECK`, `Comment`, `IsAnonymous`) vẫn được chuẩn hóa thành các cột quan hệ tường minh. Chỉ phần câu hỏi mở rộng biến thiên theo từng sự kiện (workshop kỹ thuật hỏi về độ sâu bài lab, hiến máu hỏi về khâu y tế) mới lưu vào cột `SurveyAnswers jsonb`.
> - **Ưu điểm & Đánh đổi:** Cách tiếp cận lai (Relational + JSONB) giúp linh hoạt Schema mà không cần chạy Migration hay JOIN nhiều bảng EAV phức tạp; PostgreSQL lưu `jsonb` dạng nhị phân đã parse và hỗ trợ đánh GIN Index. Đánh đổi là không có ràng buộc khóa ngoại ở mức từng key trong JSON và các truy vấn phân tích chéo theo từng câu hỏi tùy biến cần viết biểu thức JSON path (`->>`), hoàn toàn kiểm soát được bằng DTO Validation ở tầng Application.

#### Câu 14: Tại sao toàn bộ khóa chính bảng đều dùng `UUID` (`Guid`) thay vì `INT`/`BIGSERIAL` tự tăng? Dùng `Guid.NewGuid()` (UUIDv4) có gây phân mảnh B-Tree Index không?
> **Đáp án:**  
> - **Trọng tâm chọn UUID:** Dùng `Guid` giúp: (1) Chống lộ quy mô dữ liệu và ngăn tấn công dò đoán ID tuần tự (`/api/certificates/101`, `102` — giảm bề mặt tấn công IDOR/Enumeration), (2) Sinh được ID ngay ở tầng Domain trước khi gọi DB (thuận lợi cho Clean Architecture & Domain Events), và (3) Tránh xung đột khóa khi hợp nhất/import dữ liệu đa nguồn.
> - **Nhận diện đánh đổi & Tối ưu:** Em nắm rõ điểm yếu của `Guid.NewGuid()` (UUIDv4 ngẫu nhiên) là gây **B-Tree Page Split / Index Fragmentation** khi lượng ghi đạt hàng triệu dòng/giờ. Hướng tối ưu rất dễ áp dụng là chuyển hàm sinh khóa mặc định trong `BaseEntity` sang **UUIDv7 sắp xếp theo thời gian** (hỗ trợ sẵn qua `Guid.CreateVersion7()` từ .NET 9 hoặc thư viện chuẩn RFC 9562 trên .NET 8) để vừa giữ tính không đoán được, vừa đảm bảo ghi tuần tự cuối trang B-Tree như `BIGSERIAL`.

---

### Nhóm 3: Bảo mật QR, GPS, Chống gian lận, JWT & IDOR (Câu 15 – Câu 21)

#### Câu 15: Giả sử sinh viên A ở hội trường gọi video call (Zalo/Messenger) chiếu trực tiếp màn hình QR động 30 giây cho sinh viên B ở nhà quét trong vòng 5 giây. Lúc đó QR động vẫn còn hạn — hệ thống có chặn được không?
> **Đáp án:**  
> - **Trọng tâm:** **Chặn được ngay ở lớp bảo vệ thứ 2 (GPS Haversine)!**
> - **Giải thích:** Trong UniEvent, mã QR động 30 giây không đứng một mình mà là 1 trong **4 lớp phòng thủ liên hoàn**:
>   - *Lớp 1 (QR động 30s HMAC-SHA256):* Triệt tiêu việc chụp ảnh gửi lên nhóm chat (vì ảnh quá 30–60 giây sẽ hết hạn).
>   - *Lớp 2 (GPS Haversine):* Sinh viên B ngồi ở nhà dù quét kịp qua video call trong 5 giây vẫn có tọa độ cách hội trường hàng km (`> CheckInRadiusMeters`) → bị chặn tức thì với `403 OUT_OF_GPS_RADIUS` và ghi vào `suspicious_check_in_logs`.
>   - *Lớp 3 (Device Fingerprint):* Chặn sinh viên A cầm điện thoại của mình đăng nhập hộ tài khoản B ngay tại hội trường.
>   - *Lớp 4 (Check-out 50% thời lượng):* Chặn sinh viên đến quét đầu giờ rồi bỏ về ngay.

#### Câu 16: Vậy nếu sinh viên B vừa xem video call, vừa cài ứng dụng Fake GPS (Mock Location trên Android) để giả lập tọa độ ngay trong Hội trường A1 thì sao?
> **Đáp án:**  
> - **Trọng tâm (Trả lời thẳng thắn, khoa học):** Ở cấp độ trình duyệt Web (`navigator.geolocation`), trình duyệt không có quyền tầng hệ điều hành (như `Location.isFromMockProvider()` của Android Native) để phát hiện 100% ứng dụng Fake GPS. Việc thừa nhận đúng giới hạn công nghệ là rất quan trọng trong bảo mật.
> - **Giải pháp giảm thiểu đa tầng (Defense-in-Depth):**
>   1. **Rào cản phối hợp thời gian thực:** Kẻ gian phải *đồng thời* có người gọi video call quay cận cảnh màn chiếu trong đúng 30 giây (dễ bị Chủ nhiệm sự kiện / Người Soát Vé phát hiện ngay tại hội trường) *cả hai lần* đầu giờ và cuối giờ, lại vừa phải cấu hình Fake GPS đúng tọa độ khuôn viên Số 1 Phố Xốm (`20.94711, 105.75925`).
>   2. **Đối chiếu IP / Mạng Wi-Fi trường (nâng cấp tùy chọn):** Ghi nhận `IpAddress` trong `suspicious_check_in_logs`; với các sự kiện yêu cầu bảo mật cực cao, Nhà trường có thể cấu hình chỉ chấp nhận dải IP của hệ thống Wi-Fi khuôn viên trường (Campus Subnet Whitelist) hoặc tích hợp kiểm tra tốc độ di chuyển bất thường (`ImpossibleTravel`).
>   3. **Mức độ an ninh tối đa cho tương lai:** Khi phát triển app Mobile Native (Flutter/React Native), có thể kiểm tra trực tiếp cờ `isMocked` của OS và xác thực sóng Bluetooth Low Energy (BLE Beacon) đặt tại hội trường.

#### Câu 17: Tại sao khi kiểm tra chữ ký HMAC-SHA256 của mã QR động, em lại dùng `CryptographicOperations.FixedTimeEquals` thay vì so sánh chuỗi `==`? Và tại sao mỗi sự kiện lại có một `HmacSecretKey` riêng?
> **Đáp án:**  
> - **Về `FixedTimeEquals`:** Toán tử so sánh chuỗi `==` thông thường sẽ dừng ngay tại ký tự đầu tiên khác nhau (*short-circuit*), làm thời gian phản hồi nhanh/chậm chênh lệch vài nano-giây tùy số ký tự khớp từ trái sang phải. Kẻ tấn công có thể khai thác **Timing Side-Channel Attack** để dò dần từng byte chữ ký. `CryptographicOperations.FixedTimeEquals` luôn duyệt hết toàn bộ độ dài mảng byte trong thời gian hằng số, triệt tiêu hoàn toàn kênh kề này.
> - **Về `HmacSecretKey` riêng cho từng sự kiện (Key Isolation):** Nếu dùng 1 khóa bí mật toàn cục cho cả hệ thống, khi khóa bị lộ sẽ làm sụp đổ an ninh mọi sự kiện. Sinh khóa 256-bit ngẫu nhiên riêng (`RandomNumberGenerator.GetBytes(32)`) cho từng `Event` đảm bảo cô lập phạm vi ảnh hưởng, đồng thời payload ký ghép chặt `{EventId:N}:{W}:{CheckType}` nên không thể lấy mã sự kiện A sang sự kiện B hay sửa `CheckIn` thành `CheckOut`.

#### Câu 18: Cơ chế `DeviceFingerprint` chống điểm danh hộ hoạt động thế nào? Nếu hai sinh viên đi chung nhưng điện thoại của bạn B bị hết pin nên mượn máy bạn A đăng nhập để điểm danh thì hệ thống có phạt oan không?
> **Đáp án:**  
> - **Trọng tâm:** Hệ thống **không bao giờ phạt trừ điểm uy tín tự động** khi phát hiện trùng thiết bị, mà áp dụng cơ chế **"Chặn tự quét + Chuyển hướng xác minh trực tiếp tại bàn lễ tân"**.
> - **Cơ chế kỹ thuật:** Khi sinh viên A quét thành công, `DeviceFingerprintHash` được lưu trên bảng `check_ins`. Nếu sau đó bạn B đăng nhập trên đúng máy đó và quét QR động cho cùng sự kiện, hệ thống phát hiện thiết bị đã dùng cho `StudentId != B` → từ chối tự điểm danh (`403 DEVICE_ALREADY_USED_FOR_EVENT`), ghi log `suspicious_check_in_logs (DeviceSharedAttempt)` kèm hướng dẫn rõ ràng: *"Thiết bị này đã được dùng để điểm danh cho sinh viên khác. Nếu bạn mượn máy do hết pin, vui lòng đến Trạm Soát Vé xuất trình thẻ sinh viên để Người Soát Vé xác nhận trực tiếp."*
> - **Kết quả:** Chặn được 100% hành vi ngồi ở ghế quét hộ cho nhiều người bạn vắng mặt, nhưng bạn B thực sự có mặt vẫn được **Người Soát Vé (`TicketScanner`)** đối chiếu khuôn mặt/thẻ sinh viên qua `InspectTicket` và xác nhận qua `ConfirmScan` tại `/scanner`.

#### Câu 19: Lỗ hổng IDOR (Broken Object Level Authorization — OWASP API1:2023) dễ xảy ra nhất ở đâu trong hệ thống quản lý sự kiện và DNU UniEvent đã chặn như thế nào?
> **Đáp án:**  
> - **Các điểm nhạy cảm IDOR đã được khóa chặt & kiểm thử tự động (`SEC-02`, `SEC-03` — 17/17 assertions PASS):**
>   1. *Chủ nhiệm Sự kiện A (`EventManager 1`) thao tác lên sự kiện của Chủ nhiệm Sự kiện B (`EventManager 2`)* (sửa, hủy, lấy QR động, xem danh sách đăng ký, gán Soát vé, xem khảo sát, xuất Excel ĐRL): Mọi Service đều gọi `EventOwnershipHelper.EnsureCanManageEventAsync`, chỉ cho phép `Admin` hoặc đúng `Event.ManagerUserId == actorUserId`; sai phạm ném `403 FORBIDDEN_EVENT`.
>   2. *Sinh viên A đoán GUID chứng nhận của Sinh viên B để tải PDF (`GET /api/certificates/{id}/download`):* `CertificateService` kiểm tra trực tiếp `cert.Registration.StudentId == actorUserId`.
>   3. *Người Soát Vé (`TicketScanner`) sự kiện X cố tình gọi `inspect-ticket`, `confirm-scan` hoặc `attendance` cho sự kiện Y:* Kiểm tra bản ghi trong bảng `event_scanner_assignments (EventId, ScannerUserId)`; nếu chưa được phân công lập tức chặn `403 FORBIDDEN_SCANNER_EVENT`.
>   4. *Khách/Sinh viên/Scanner dò ID sự kiện chưa duyệt (`Draft`/`Pending`/`Rejected`):* `EventService.GetEventByIdAsync` trả `404 NotFound` thay vì `403` để chống dò sự tồn tại tài nguyên (Anti-Enumeration) và luôn ẩn `RejectionReason`.

#### Câu 20: Tại sao trên Frontend em cần cơ chế `isRefreshing` + `failedQueue` và tạo một `refreshClient` riêng trong `axiosClient.ts`? Lưu JWT ở `localStorage` so với `HttpOnly Cookie` có ưu nhược điểm gì?
> **Đáp án:**  
> - **Về `isRefreshing` + `failedQueue`:** Khi vào trang tổng quan, React thường gọi đồng thời 3–4 API. Nếu `AccessToken` vừa hết hạn, cả 4 API cùng nhận `401`. Do Backend dùng **Refresh Token Rotation (một lần dùng)**, nếu cả 4 request đều tự gọi `/api/auth/refresh` thì request 1 thành công và thu hồi token cũ, khiến 3 request sau thất bại và đăng xuất oan người dùng. Cờ `isRefreshing` khóa để chỉ gọi `/refresh` **đúng 1 lần**, 3 request kia chờ trong `failedQueue` rồi cùng retry với token mới. Dùng `refreshClient` tách biệt để bản thân lời gọi `/refresh` không rơi vào vòng lặp vô tận của Interceptor khi chính nó trả `401`.
> - **Về `localStorage` vs `HttpOnly Cookie`:** `localStorage` kết hợp Bearer Header đơn giản cho SPA tách domain và chống được CSRF mặc định, nhưng nhạy cảm với XSS nếu chèn script độc (React tự escape JSX giúp giảm rủi ro). Hướng cứng hóa an ninh (Production Hardening) tốt nhất là chuyển **`RefreshToken` sang `HttpOnly; Secure; SameSite=Strict` Cookie** và giữ `AccessToken` ngắn hạn (15 phút) hoàn toàn trong bộ nhớ RAM (Zustand in-memory, không lưu `localStorage`).

#### Câu 21: Nếu kẻ tấn công đổi đuôi một file shell `.php` hoặc `.exe` thành `poster.png` rồi tải lên API `upload-poster` hoặc minh chứng khiếu nại thì hệ thống có chặn được không?
> **Đáp án:**  
> - **Trọng tâm:** **Chặn hoàn toàn ở 3 tầng phòng thủ!**
>   1. **Kiểm tra chữ ký nhị phân (Magic Bytes):** Trong `EventsController.UploadPoster`, ngoài kiểm tra dung lượng `<= 5MB` và đuôi file whitelist, hệ thống gọi `ImageSignatureValidator.IsValidPosterSignature` đọc trực tiếp 12 byte đầu của luồng tệp để đối chiếu chữ ký thật (JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, WEBP `RIFF....WEBP`, PDF `%PDF-`). Tệp đổi đuôi giả mạo sẽ bị từ chối ngay với `400 Bad Request`.
>   2. **Đổi tên tệp an toàn:** `LocalFileStorageService` không dùng tên gốc do người dùng đặt mà sinh tên ngẫu nhiên (GUID), ngăn tấn công Path Traversal (`../../etc/passwd`).
>   3. **Cô lập thực thi ở Web Server:** Nginx phục vụ thư mục `/uploads/` thuần tĩnh, không kích hoạt bất kỳ bộ thông dịch script nào.

---

### Nhóm 4: Nghiệp vụ ĐRL, Uy tín & Xử lý sự cố thực tế tại Hội trường (Câu 22 – Câu 28)

#### Câu 22: Thực tế hội trường đại học thường kín tường bê tông, 300 sinh viên vào cùng lúc bị yếu sóng GPS (nhảy lệch 200–300m) hoặc hết pin điện thoại, không có 4G. Hệ thống có bị "tê liệt" không?
> **Đáp án:**  
> - **Trọng tâm:** Em đã thiết kế **3 cơ chế dự phòng thực chiến** ngay trong nghiệp vụ để không bao giờ gây ùn tắc hội trường:
>   1. **Cấu hình linh hoạt bán kính GPS theo địa hình:** BTC có thể thiết lập `CheckInRadiusMeters` từ `10m` đến `5000m` (ví dụ hội trường nhà kín đặt `150m–250m`, sân trường đặt `300m`), hoặc để trống tọa độ nếu sự kiện tổ chức trực tuyến (Online Webinar).
>   2. **Trạm Soát Vé (`TicketScanner`) với luồng đối chiếu chỉ đọc & xác nhận qua cổng (`GET /api/checkins/inspect-ticket` + `POST /api/checkins/confirm-scan`):** Sinh viên hết pin, mất mạng hay lệch GPS chỉ cần đọc MSSV + xuất trình thẻ sinh viên hoặc mã QR vé tại cổng hội trường; Người Soát Vé dùng máy của mình xác minh trực tiếp (bỏ qua đo GPS điện thoại sinh viên, ghi dấu `VerifiedByUserId` để hậu kiểm).
>   3. **Khung giờ ân hạn `+30 phút` cho Trạm Soát Vé:** Trong `CheckInService`, sinh viên tự quét đóng lúc `EndTime`, nhưng Trạm Soát Vé được mở rộng đến `EndTime + 30 phút` để xử lý hết các trường hợp sự cố cuối giờ.

#### Câu 23: Nếu hội trường bị mất điện hoặc mất Internet toàn khu đúng 30 phút cuối giờ Check-out, liệu `NoShowProcessorJob` có phạt oan `-15` điểm uy tín cho cả 300 sinh viên không? Quy trình khắc phục là gì?
> **Đáp án:**  
> - **Trọng tâm:** Có 2 lớp bảo vệ ngăn chặn sự cố này:
>   1. **Độ trễ an toàn của cửa sổ Check-out & Phân mức phạt:** Cổng Check-out mở rộng tới `EndTime + 60 phút`; đồng thời sinh viên đã Check-in nhưng thiếu Check-out chỉ chịu mức `-10` (thay vì `-15` như vắng hẳn) để phân biệt mức độ vi phạm.
>   2. **Kịch bản xử lý sự cố kéo dài (Operational Fallback):** Nếu mất mạng/điện toàn trường kéo dài nhiều giờ, Admin CTSV hoặc Chủ nhiệm Sự kiện (`EventManager`) có thể (a) sử dụng Trạm Soát Vé xác nhận bổ sung ngay khi có mạng lại hoặc gia hạn `EndTime`, (b) tắt tạm cờ `RequireCheckOut` để ghi nhận `Attended` cho các SV đã Check-in đầu giờ, hoặc (c) duyệt nhanh đơn giải trình `AbsenceAppeal` trong hạn **72 giờ** để hoàn đủ điểm uy tín.

#### Câu 24: Sinh viên bị sốt xuất huyết đột xuất không đến được sự kiện nên bị hệ thống trừ `-15` điểm uy tín và khóa tài khoản 14 ngày. Hệ thống có quá cứng nhắc không? Khi được duyệt `Excused`, sinh viên có được cộng ĐRL không?
> **Đáp án:**  
> - **Trọng tâm:** Hệ thống áp dụng nguyên tắc **"Nghiêm khắc với đăng ký ảo, nhưng nhân văn và minh bạch với lý do bất khả kháng"**.
> - **Quy trình công bằng (`AbsenceAppeal`):** Trong vòng **72 giờ** sau sự kiện, sinh viên chụp giấy khám bệnh/giấy xác nhận trùng lịch thi tải lên mục Giải trình vắng mặt. Khi Chủ nhiệm Sự kiện (chính chủ) hoặc Phòng CTSV (`Admin`) duyệt `Approved`: trong cùng 1 DB Transaction, vé chuyển từ `NoShow → Excused`, hệ thống ghi bút toán hoàn đúng số điểm đã trừ vào `reputation_logs` và **tự động gỡ khóa `LockedUntil = NULL`** nếu điểm phục hồi `>= 55`.
> - **Quy tắc ĐRL:** Trạng thái `Excused` **tuyệt đối KHÔNG được cộng Điểm rèn luyện** và không cấp Chứng nhận tham gia, vì ĐRL phản ánh sự tham dự thực tế — đảm bảo công bằng với các sinh viên đến dự đầy đủ.

#### Câu 25: Tại sao phải tạo thêm bảng Sổ cái `reputation_logs` thay vì chỉ lưu một cột số `users.ReputationScore`? Nếu một sinh viên lỡ bị tụt xuống 70 điểm thì làm thế nào để quay lại 100 điểm?
> **Đáp án:**  
> - **Trọng tâm về thiết kế Sổ cái (Ledger Pattern):** Nếu chỉ lưu 1 con số `ReputationScore = 70`, khi sinh viên thắc mắc *"Em bị trừ điểm ở sự kiện nào, ngày nào?"* hoặc Admin cần kiểm tra lịch sử hoàn điểm, hệ thống sẽ mù dữ liệu. Bảng `reputation_logs` thiết kế theo mô hình sổ cái kế toán bất biến (Append-only) lưu đầy đủ `Delta`, `ScoreBefore`, `ScoreAfter`, `ReasonCode`, `ReferenceEventId`, `ReferenceAppealId`, `ActorUserId` — bảo đảm minh bạch và truy vết 100%.
> - **Cơ chế phục hồi 2 chiều:** Hệ thống không chỉ phạt (`-15` khi `NoShow`) mà còn **thưởng phục hồi (`+5` điểm**, trần 100) mỗi khi sinh viên hoàn thành tham dự (`Attended`) một sự kiện mới. Chỉ cần tham gia nghiêm túc 3 sự kiện tiếp theo, sinh viên đã xóa hoàn toàn vết trừ và xây dựng thói quen tham gia có trách nhiệm.

#### Câu 26: Cách tính Điểm rèn luyện có tuân thủ quy chế áp trần theo từng nhóm tiêu chí và học kỳ không? Hệ thống làm thế nào để chống tính trùng hoặc cộng sai điểm khi khóa sổ học kỳ?
> **Đáp án:**  
> - **Trọng tâm:** Hệ thống tuân thủ chính xác cơ chế đánh giá theo Thông tư 16/2015/TT-BGDĐT trên mô hình 1 luồng tham dự minh bạch:
>   - **Áp trần tự động theo Tiêu chí & Học kỳ (`Semester`):** Trong `DrlService.GetMySummaryAsync`, chỉ lọc các bản ghi `Status == Attended` thuộc `SemesterId` đang chọn, nhóm theo `DrlCategoryId` và áp công thức `EarnedPoints = Math.Min(category.MaxPoints, rawPoints)`. Nếu sinh viên tham gia 5 sự kiện TC1 (tổng thô 25 điểm) nhưng trần TC1 là 20 điểm, hệ thống ghi nhận đúng **20/20** (vẫn liệt kê đủ 5 sự kiện minh chứng) và tự động gợi ý các sự kiện thuộc TC2, TC3, TC4 còn thiếu điểm.
>   - **Khóa sổ học kỳ (`Semester.IsLocked = true`) & Xuất Excel 2 Sheets:** Khi Phòng CTSV bấm chốt sổ học kỳ, hệ thống chặn mọi chỉnh sửa sự kiện thuộc học kỳ đó và cho phép xuất ngay báo cáo Excel 2 Sheets (`TongHopSinhVien` + `ChiTietSuKien`) chuẩn nộp hội đồng xét học bổng.

#### Câu 27: Nếu Nhà trường đột ngột hủy sự kiện do thời tiết xấu, hay nếu một Chủ nhiệm Sự kiện (`EventManager`) cố ý sửa điểm ĐRL từ 5 lên 50 sau khi Admin đã phê duyệt thì hệ thống ngăn chặn thế nào?
> **Đáp án:**  
> - **Khi hủy sự kiện hàng loạt (`EventService.CancelEventAsync`):** Bắt buộc nhập lý do `>= 10 ký tự`. Trong 1 DB Transaction khóa `FOR UPDATE`, hệ thống đặt `Event.Status = Cancelled`, reset `RegisteredCount = 0`, chuyển toàn bộ vé `Confirmed`/`Waitlisted` sang `Cancelled`, **tuyệt đối không trừ điểm uy tín**, ghi `EventApprovalLog` và gửi thông báo + email xin lỗi tới từng sinh viên.
> - **Chống gian lận hậu duyệt (`EventService.UpdateEventAsync`):** Nếu sự kiện đang `Approved` mà `EventManager` chỉnh sửa bất kỳ trường trọng yếu nào (`DrlPoints`, `DrlCategoryId`, `StartTime`, `EndTime`, `LocationName`, `RequireCheckOut`), hệ thống **tự động hạ trạng thái sự kiện về `Pending`** và ghi `EventApprovalLog (Resubmitted)` buộc Phòng CTSV thẩm định lại.

#### Câu 28: Với tính năng Khảo sát ẩn danh (`IsAnonymous = true`), làm sao hệ thống vừa giấu danh tính sinh viên với Chủ nhiệm Sự kiện, vừa đảm bảo mỗi sinh viên chỉ đánh giá được đúng 1 lần và mở khóa đúng Chứng nhận của chính họ?
> **Đáp án:**  
> - **Trọng tâm:** Hệ thống sử dụng kiến trúc **Ẩn danh tầng trình diễn có kiểm soát (Application-Level Anonymization with Relational Integrity)**:
>   - Ở tầng cơ sở dữ liệu, `feedbacks` vẫn liên kết 1–1 với `RegistrationId` (`UX_feedbacks_registration_id`) để đảm bảo 2 bất biến: (1) chỉ người đã `Attended` mới đánh giá được đúng 1 lần (chống spam sao ảo), và (2) mở khóa cấp `Certificate` đúng chủ nhân.
>   - Khi trả dữ liệu phản hồi cho màn hình **EventManager / Admin**, tầng Application kiểm tra cờ `IsAnonymous`: nếu `true`, toàn bộ thông tin định danh (`StudentName`, `StudentCode`, `StudentId`, `AvatarUrl`) bị **mask thành `null` / *"Sinh viên ẩn danh"*** trước khi rời khỏi Backend — không thể xem được cả trên giao diện lẫn Network JSON.
>   - *(Mở rộng học thuật)* Nếu yêu cầu mức ẩn danh tuyệt đối ngay cả trước DBA (Cryptographic Unlinkability), có thể tách bảng `feedbacks` không chứa `RegistrationId` và dùng **Blind Token / Một chiều Hash (`HMAC(secret, RegistrationId)`)** để đánh dấu đã nộp khảo sát.

---

### Nhóm 5: Kiểm thử, Triển khai & Hướng phát triển mở rộng (Câu 29 – Câu 35)

#### Câu 29: Em đã thực hiện những mức kiểm thử nào để đảm bảo chất lượng mã nguồn thay vì chỉ bấm tay kiểm tra?
> **Đáp án:**  
> - **Trọng tâm:** Dự án được kiểm chứng thực nghiệm nghiêm ngặt qua **4 tầng tự động hóa** (chi tiết số liệu đo đạc tại *Tài liệu 06*):
>   1. **45/45 Unit & Integration Tests (`dotnet test` — xUnit + FluentAssertions, 0 Warnings):** Phủ kín `ArchitectureTests` (cấm vi phạm Clean Architecture), `FourRoleAuthorizationAndScannerTests` (RBAC/IDOR 4 vai trò, Read-Only `InspectTicket`, Refresh Token Reuse Detection), `RegistrationServiceConcurrencyTests`, `CheckInAndAntiCheatTests`, `DrlAndSemesterTests`, `NoShowAndAbsenceAppealTests`, `PersistenceModelTests`.
>   2. **7/7 Kịch bản Kiểm thử An ninh HTTP (`62/62 assertions PASS`)** trên PostgreSQL 16 thật (`run_security_audit_tests.py`).
>   3. **Benchmark Chịu tải 100 Luồng / 10 Chỗ + 3 Hủy FIFO trên PostgreSQL 16 thật (`8/8 bất biến vàng PASS`):** `Confirmed=10`, `Waitlisted=90`, `Overbooking=0`, `HTTP 500=0`, `Throughput=52.45 req/s`, kèm kiểm định `10/10` tệp nhị phân thật (ClosedXML Excel 2 Sheets, Import Excel, QuestPDF `%PDF-1.7` + Verify công khai).
>   4. **8/8 Kiểm thử E2E Playwright (`0 flaky`, `38.2s`)** trên cả `Mobile iPhone 13` (GPS Phố Xốm) lẫn `Desktop Chromium`, kết hợp kiểm tra biên dịch `tsc -b && vite build` (0 lỗi TypeScript) và nghiệm thu trực quan 4 vai trò Sáng/Tối (`0 lỗi Console / Network`).

#### Câu 30: Cấu trúc triển khai Docker Compose của em gồm những container nào? Làm sao định tuyến cả REST API, SignalR WebSocket, Hangfire Dashboard và React SPA qua chung 1 cổng `80` mà không dính lỗi CORS?
> **Đáp án:**  
> - **Kiến trúc 4 container trên mạng nội bộ `student-event-net`:** `postgres:16-alpine` (kèm healthcheck `pg_isready`), `backend` (.NET 8 lắng nghe cổng nội bộ 8080), `frontend` (React build tĩnh phục vụ bởi Nginx nội bộ), và `nginx:1.27-alpine` đóng vai trò **Reverse Proxy thống nhất tại cổng 80**.
> - **Định tuyến Same-Origin chống CORS (`infra/nginx/default.conf`):**
>   - `/` → chuyển tới `frontend_app` (React SPA).
>   - `/api/*`, `/swagger`, `/health`, `/uploads/*` → chuyển tới `backend_api` kèm các header `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` (Backend bật `UseForwardedHeaders()` để nhận đúng IP thật của client).
>   - `/hubs/*` (SignalR) và `/hangfire` → bổ sung `proxy_http_version 1.1`, `Upgrade $http_upgrade`, `Connection "upgrade"` để duy trì kết nối **WebSocket** bền vững.
>   - Vì trình duyệt truy cập cả SPA và `/api/` trên cùng origin `http://localhost`, trình duyệt không phát sinh preflight CORS ở môi trường production.

#### Câu 31: Giả sử trường đại học có 50.000 sinh viên và cần scale ngang (Horizontal Scaling) từ 1 container Backend lên 3 container Backend sau Load Balancer. Những thành phần nào hiện tại chạy tốt ngay và thành phần nào cần nâng cấp?
> **Đáp án:**  
> - **Các thành phần ĐÃ sẵn sàng Scale ngang (Stateless / DB-backed — không cần sửa):**
>   1. **JWT Authentication & QR động HMAC-SHA256:** Hoàn toàn Stateless, bất kỳ node Backend nào cũng xác thực được ngay.
>   2. **Concurrency Registration (`FOR UPDATE` + `xmin`):** Khóa nằm trên PostgreSQL nên 3 node Backend vẫn đồng bộ tuyệt đối.
>   3. **Hangfire.PostgreSql:** Tự dùng Distributed Lock trên PostgreSQL để phân chia job giữa 3 node không chạy trùng.
> - **Hai thành phần CẦN nâng cấp khi chạy đa node:**
>   1. **File Storage (`LocalFileStorageService`):** Hiện lưu đĩa cục bộ từng container → cần chuyển sang Object Storage dùng chung (**MinIO / AWS S3**) bằng cách viết 1 lớp triển khai mới cho `IFileStorageService`.
>   2. **SignalR Hub (`AttendanceHub`):** Hiện giữ danh sách kết nối WebSocket trong RAM của từng node → cần bổ sung **SignalR Redis Backplane** (`AddStackExchangeRedis`) để node 1 nhận Check-in vẫn broadcast được tới màn chiếu đang nối WebSocket vào node 2.

#### Câu 32: Làm thế nào để tích hợp DNU UniEvent vào hệ thống tài khoản có sẵn của Nhà trường (SSO Microsoft 365 / Google Workspace `@dainam.edu.vn`) và phần mềm Quản lý Đào tạo (ERP)?
> **Đáp án:**  
> - **Tích hợp đăng nhập một lần (SSO):** Giữ nguyên cơ chế phát hành JWT nội bộ của UniEvent cho SPA/Mobile, chỉ cần bổ sung luồng **OpenID Connect (OIDC) / OAuth 2.0 Authorization Code Flow with PKCE** trong `AuthService`: sinh viên bấm *"Đăng nhập bằng Email Trường"*, Backend xác thực `id_token` từ Microsoft Entra ID / Google, khớp `email` với bảng `users` (tự động cấp tài khoản hoặc đồng bộ MSSV từ claim), rồi cấp cặp Access/Refresh Token của UniEvent.
> - **Tích hợp phần mềm Đào tạo (ERP/CTSV):** Hiện tại hệ thống đã xuất tệp Excel `.xlsx` chuẩn định dạng cột của Phòng CTSV (`ClosedXML`) và hỗ trợ Import sinh viên đầu khóa. Khi Nhà trường mở API nội bộ, có thể bổ sung một Hangfire Job cuối mỗi `Semester` (sau khi Admin bấm **Chốt sổ Học kỳ**) để đẩy dữ liệu ĐRL tổng hợp sang ERP qua REST API có ký HMAC hoặc Webhook bất đồng bộ.

#### Câu 33: Chứng nhận điện tử PDF hiện tại xác thực qua mã QR trỏ về trang công khai `/verify/{code}`. So với chữ ký số pháp lý (Digital Signature PKCS#7 / USB Token chuẩn VNPT-CA, Viettel-CA), điểm giống và khác nhau là gì?
> **Đáp án:**  
> - **Cơ chế hiện tại (Server-side Verification Registry):** Tệp PDF do `QuestPDF` render không nhúng chứng thư số CA trả phí, mà nhúng mã xác thực duy nhất `CERT-YYYY-XXXXXXXXXX` dưới dạng QR (`QRCoder`). Tính chống giả mạo đạt được nhờ **Single Source of Truth**: dù ai dùng Photoshop sửa tên trên file PDF, khi nhà tuyển dụng quét QR, hệ thống luôn trả về thông tin gốc bất biến từ PostgreSQL (`PublicCertificateVerifyPage`). Giải pháp này miễn phí, dễ kiểm tra trên mọi điện thoại không cần phần mềm Adobe Acrobat Reader.
> - **Hướng nâng cấp pháp lý cao hơn:** Với văn bản có giá trị pháp lý theo Luật Giao dịch điện tử Việt Nam, có thể tích hợp thêm bước ký số **PAdES (PDF Advanced Electronic Signatures)** sử dụng chứng thư số X.509 của Nhà trường (qua HSM / Cloud CA API) ngay sau khi `QuestPDF` tạo `byte[]`, kết hợp cả dấu kiểm tra chữ ký xanh trong Adobe Reader lẫn tra cứu nhanh qua QR.

#### Câu 34: Nếu Nhà trường muốn phát triển thêm ứng dụng Mobile Native (Flutter hoặc React Native) và gửi Push Notification (Firebase FCM / Apple APNs) trong giai đoạn 2, kiến trúc hiện tại có phải thiết kế lại Backend không?
> **Đáp án:**  
> - **Trọng tâm:** **Không cần viết lại Backend** — có thể tái sử dụng 100% REST API, JWT Refresh Rotation và SignalR Hub hiện có!
> - **Lý do & Các điểm cần bổ sung gọn nhẹ:**
>   1. Mọi API đều tuân thủ chuẩn RESTful JSON (`ApiResponse<T>`), phân trang `PagedResult<T>` và xác thực Bearer JWT độc lập với trình duyệt.
>   2. Để hỗ trợ Push Notification, chỉ cần thêm 1 bảng `user_device_tokens (UserId, FcmToken, Platform)` và triển khai thêm 1 Adapter `IFcmPushService` gọi song song ở các điểm đang tạo `Notification` (đôn Waitlist, nhắc lịch 24h/1h, duyệt khiếu nại, cấp chứng nhận).

#### Câu 35: Nếu phát triển tiếp UniEvent ở giai đoạn sau và muốn tích hợp Trí tuệ nhân tạo (AI/ML) một cách thực chất (không chỉ gắn mác AI cho đẹp), em đề xuất những bài toán nào mang lại giá trị đo lường được?
> **Đáp án:**  
> Em đề xuất **3 bài toán ứng dụng AI/ML thực chiến** khai thác trực tiếp kho dữ liệu sạch đã thu thập của UniEvent:
> 1. **Dự đoán tỷ lệ vắng mặt (No-Show Prediction — Tabular ML / XGBoost / LightGBM):** Dựa trên đặc trưng lịch sử của sự kiện (khung giờ, ngày trong tuần, Khoa/Đơn vị tổ chức, có yêu cầu Check-out hay không) và lịch sử uy tín trung bình của nhóm người đăng ký, mô hình dự báo tỷ lệ tham dự thực tế để gợi ý Phòng CTSV và Chủ nhiệm sự kiện **mức Overbooking an toàn có kiểm soát** hoặc tự động gửi nhắc lịch sớm hơn cho nhóm nguy cơ cao.
> 2. **Phân tích cảm xúc & Tóm tắt tự động phản hồi sự kiện (Vietnamese NLP / LLM):** Cuối mỗi sự kiện lớn có 300–500 dòng góp ý tự do trong `feedbacks.Comment` và `SurveyAnswers`. Hệ thống dùng mô hình ngôn ngữ (chạy qua Hangfire sau khi đóng khảo sát) để phân loại cảm xúc (Tích cực / Trung lập / Tiêu cực), trích xuất tự động Top 3 điểm khen và Top 3 điểm cần cải thiện hiển thị ngay trên Dashboard Chủ nhiệm Sự kiện (`EventManager`).
> 3. **Hệ gợi ý sự kiện cá nhân hóa kết hợp bù khuyết ĐRL (Hybrid Recommender):** Nâng cấp bộ gợi ý dựa trên luật hiện tại (ưu tiên tiêu chí ĐRL thiếu + Khoa đang theo dõi) bằng Collaborative Filtering trên lịch sử tham gia & đánh giá sao để đề xuất các hội thảo đúng chuyên ngành và định hướng nghề nghiệp của từng sinh viên DNU.
