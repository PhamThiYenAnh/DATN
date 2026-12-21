# TÀI LIỆU 06: BÁO CÁO KIỂM THỬ, KIỂM TOÁN AN NINH VÀ ĐÁNH GIÁ THỰC NGHIỆM (DNU UNIEVENT)

**Tên đề tài:** Xây dựng Hệ thống Đăng ký & Quản lý Sự kiện và Điểm rèn luyện Sinh viên Trường Đại học Đại Nam (**DNU UniEvent — Mô hình 4 Vai trò Cấp Trường**)  
**Đơn vị áp dụng:** Trường Đại học Đại Nam — Số 1 Phố Xốm, Phú Lãm, Hà Đông, Hà Nội (`20.94711, 105.75925`)  
**Phạm vi kiểm chứng:** Tổng kiểm toán mã nguồn & kiến trúc (Tầng 1), Kiểm thử Đơn vị & Tích hợp Backend xUnit (Tầng 2), Kiểm thử An ninh HTTP 4 Vai trò, Chịu tải 100 luồng Đồng thời & Kiểm định tệp nhị phân PDF/Excel trên PostgreSQL 16 thật (Tầng 3), Kiểm thử E2E Playwright tự động & Nghiệm thu giao diện 4 cổng Sáng/Tối/Mobile (Tầng 4).  
**Ngày nghiệm thu thực nghiệm:** `21/12/2026`  
**Trạng thái tổng thể:** **ĐẠT 100% (PASS ALL SUITES — 0 LỖI CHƯA KHẮC PHỤC)**

---

## Mục lục
1. [Tổng quan Chiến lược Kiểm thử Đa tầng & Môi trường Thực nghiệm](#1-tổng-quan-chiến-lược-kiểm-thử-đa-tầng--môi-trường-thực-nghiệm)
2. [Tầng 1: Kiểm toán Mã nguồn, Kiến trúc & Danh sách Lỗi Đã Khắc phục](#2-tầng-1-kiểm-toán-mã-nguồn-kiến-trúc--danh-sách-lỗi-đã-khắc-phục)
3. [Tầng 2: Kiểm thử Đơn vị & Tích hợp Backend (xUnit — 45/45 PASS)](#3-tầng-2-kiểm-thử-đơn-vị--tích-hợp-backend-xunit--4545-pass)
4. [Tầng 3A: Kiểm thử An ninh & Ma trận Phân quyền 4 Vai trò qua HTTP (7/7 — 62/62 PASS)](#4-tầng-3a-kiểm-thử-an-ninh--ma-trận-phân-quyền-4-vai-trò-qua-http-77--6262-pass)
5. [Tầng 3B: Benchmark Chịu tải Đồng thời 100 Luồng & Đôn Hàng chờ FIFO trên PostgreSQL 16](#5-tầng-3b-benchmark-chịu-tải-đồng-thời-100-luồng--đôn-hàng-chờ-fifo-trên-postgresql-16)
6. [Tầng 3C: Kiểm định Tệp Nhị phân Thật (ClosedXML Excel ĐRL 2 Sheets, Import Excel & QuestPDF)](#6-tầng-3c-kiểm-định-tệp-nhị-phân-thật-closedxml-excel-đrl-2-sheets-import-excel--questpdf)
7. [Tầng 4: Kiểm thử E2E Playwright (8/8 PASS) & Nghiệm thu Trình duyệt 4 Cổng Sáng/Tối/Mobile](#7-tầng-4-kiểm-thử-e2e-playwright-88-pass--nghiệm-thu-trình-duyệt-4-cổng-sángtốimobile)
8. [Kết luận Đánh giá Chất lượng & Mức độ Sẵn sàng Triển khai](#8-kết-luận-đánh-giá-chất-lượng--mức-độ-sẵn-sàng-triển-khai)

---

## 1. Tổng quan Chiến lược Kiểm thử Đa tầng & Môi trường Thực nghiệm

### 1.1. Mô hình Kiểm chứng 4 Tầng Độc lập
Nhằm chứng minh tính đúng đắn tuyệt đối của hệ thống **DNU UniEvent** theo mô hình **4 Vai trò Cấp Trường** (`Admin`, `EventManager`, `TicketScanner`, `Student`), chiến dịch nghiệm thu được thiết kế theo 4 tầng từ trong ra ngoài:

| Tầng | Phạm vi kiểm chứng | Công cụ thực thi | Môi trường DB / Runtime | Kết quả thực đo |
| :---: | :--- | :--- | :--- | :---: |
| **Tầng 1** | Kiểm toán mã nguồn, Clean Architecture, chuẩn hóa thuật ngữ 4 vai trò & bảng màu DNU | Static Audit + Regex Scan + Security Review | Toàn bộ `backend/` & `frontend/` | **0 tàn dư cũ · 5 bản vá** |
| **Tầng 2** | Unit & Integration Tests (Kiến trúc, RBAC/IDOR, TicketScanner, Concurrency, QR+GPS, No-Show, ĐRL) | `dotnet test` (xUnit + FluentAssertions + NetArchTest) | .NET 8 SDK + EF Core Test Harness | **45/45 PASS (0 Warnings, 8.86s)** |
| **Tầng 3** | An ninh HTTP (7 nhóm), Chịu tải 100 luồng/10 chỗ + FIFO, Xuất Excel/PDF thật | `qa-automation/python-verifier/` + `openpyxl` | API `:5055` + **PostgreSQL 16 thật** (`student_event_qa_test`) | **7/7 SEC (62/62) · 8/8 Bench · 10/10 Binary** |
| **Tầng 4** | Production Build Frontend, E2E tự động Mobile/Desktop & Nghiệm thu hành trình 4 cổng trực quan | `tsc` + `vite build` + **Playwright** + **Antigravity Browser** | Docker API `:5000` + PostgreSQL 16 + Vite `:5173` | **0 lỗi TS · 8/8 E2E (38.2s) · 0 lỗi Console/HTTP** |

### 1.2. Môi trường Phần cứng & Phần mềm Thực nghiệm
- **Hệ điều hành:** Windows (Host) kết hợp Docker Engine chạy cụm container `postgres:16-alpine` (`:5432`) và `mcr.microsoft.com/dotnet/aspnet:8.0` (`:5000`).
- **Cô lập dữ liệu kiểm thử tải:** Toàn bộ stress test 100 luồng và kiểm thử an ninh Tầng 3 chạy trên thực thể API cô lập `http://localhost:5055` nối tới cơ sở dữ liệu tạm `student_event_qa_test` trên cùng cụm PostgreSQL 16, sau khi hoàn tất đã xóa sạch DB tạm để bảo toàn nguyên trạng dữ liệu trình diễn (`student_event_db` với 8 sự kiện thật của Đại học Đại Nam).
- **Tài khoản thực nghiệm 4 Vai trò DNU:**
  - `Admin`: `admin@dainam.edu.vn` (Phòng Công tác Sinh viên)
  - `EventManager 1`: `manager.cntt@dainam.edu.vn` (ThS. Nguyễn Minh Quân — Khoa CNTT)
  - `EventManager 2`: `manager.ctsv@dainam.edu.vn` (ThS. Lê Thu Hà — Phòng CTSV)
  - `TicketScanner 1`: `scanner01@dainam.edu.vn` / `NV202601` (Phạm Quốc Bảo — Tổ Kiểm soát Vé)
  - `TicketScanner 2`: `scanner02@dainam.edu.vn` / `NV202602` (Đỗ Khánh Linh — Tổ Kiểm soát Vé)
  - `Student 1`: `sv01@dainam.edu.vn` / `1671020001` (Trần Hoàng Anh — Khoa CNTT)
  - `Student 2`: `sv02@dainam.edu.vn` / `1671020002` (Nguyễn Mai Phương — Khoa QTKD)

---

## 2. Tầng 1: Kiểm toán Mã nguồn, Kiến trúc & Danh sách Lỗi Đã Khắc phục

### 2.1. Kiểm tra Sạch Thuật ngữ & Nhận diện Thương hiệu DNU
- Quét toàn bộ mã nguồn `student-event-system/backend/` và `student-event-system/frontend/`:
  - **0%** tàn dư thuật ngữ mô hình cũ (`"Tuyển CTV"`, `"Cộng tác viên"`, `"Chủ nhiệm CLB"`, `"CLB IT"`, `RegistrationRoleType`, `VolunteerCapacity`) trên giao diện, DTO và thông báo lỗi tiếng Việt.
  - **0%** lớp màu lạnh/lệch tông thương hiệu (`indigo-*`, `violet-*`, `slate-800/900`) — toàn bộ Light Mode (`#FAF7F4` / `#FFFFFF` / `#F36F21`) và Dark Mode (`#11100E` / `#1B1917` / `#FF944D`) đạt độ tương phản WCAG AA.
  - **100%** truy vấn EF Core trong `EventRepository`, `RegistrationRepository`, `DrlRepository`, `DashboardService` đã được xác minh dịch sạch sang SQL của PostgreSQL 16 thật (không sử dụng hàm phía client gây lỗi dịch Npgsql).

### 2.2. Bảng Tổng hợp 5 Vấn đề Phát hiện & Đã Khắc phục Triệt để Trong Chiến dịch Kiểm toán

| STT | Mức độ | Thành phần / Tệp nguồn | Vấn đề phát hiện trong quá trình kiểm toán & kiểm thử | Giải pháp khắc phục & Bằng chứng xác minh |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Cao (Bảo mật)** | `AuthService.cs` (`RefreshTokenAsync`) | Khi một Refresh Token đã thu hồi bị gửi lại (Replay / đánh cắp token), hệ thống chỉ từ chối `401` mà chưa vô hiệu hóa chuỗi token con đang hoạt động của người dùng đó. | Bổ sung cơ chế **OAuth 2.0 Refresh Token Reuse Detection**: phát hiện replay lập tức thu hồi toàn bộ refresh token active của `UserId` trước khi trả `401 INVALID_REFRESH_TOKEN`. Xác minh bằng xUnit (`RefreshToken_ReplayOfRevokedToken_ShouldRevokeEntireTokenFamily`) & `SEC-07`. |
| **2** | **Cao (Nghiệp vụ)** | `CheckInService.cs` (`ScanTicketOrManualAsync`) | Luồng `ConfirmScanAsync` và `ScanDynamicQrAsync` đã chặn sinh viên bị khóa (`!participant.IsActive`), nhưng nhánh quét thủ công cũ chưa kiểm tra điều kiện này. | Bổ sung tường chắn `if (!participant.IsActive) throw new ForbiddenException(..., "ACCOUNT_INACTIVE")` và viết test `ScanTicketOrManual_AndConfirmScan_ShouldRejectDeactivatedStudent`. |
| **3** | **Trung bình (UX/UI)** | `DevQuickDemoDock.tsx` (`z-50` -> `z-30`) | **Phát hiện bởi Playwright E2E:** Thanh chuyển nhanh 4 vai trò (`fixed bottom-4 right-4 z-50`) đè lên nút **Phê duyệt sự kiện** ở góc dưới phải của Drawer chi tiết (`z-40`) trong `AdminApprovalsPage.tsx`, làm chặn sự kiện click. | Chuẩn hóa phân tầng `z-index`: hạ `DevQuickDemoDock` xuống `z-30` (luôn nằm dưới Drawer `z-40` và Modal `z-50`). Xác minh lại Playwright E2E **8/8 PASS**. |
| **4** | **Thấp (Tương thích)** | `DrlService.cs` (`ExportEventDrlExcelAsync`) | Tiêu đề file tải xuống (`Content-Disposition`) chứa ký tự tiếng Việt có dấu có thể gây lỗi mã hóa tên file trên một số trình duyệt/proxy cũ. | Chuẩn hóa slug tên file chỉ giữ ký tự ASCII an toàn (`ch <= 127`) kèm tên dự phòng `"Event"`. Xác minh qua API tải Excel thật `run_binary_artifacts_audit.py`. |
| **5** | **Thấp (Nhất quán giờ)** | `CheckInService.cs` & `RegistrationService.cs` | Một số thông báo lỗi tiếng Việt (`ALREADY_CHECKED_IN`, `STUDENT_LOCKED`) hiển thị mốc thời gian UTC thay vì giờ Việt Nam (GMT+7). | Chuyển toàn bộ chuỗi thời gian hiển thị sang `ToOffset(TimeSpan.FromHours(7))` đồng bộ với giao diện người dùng. |

---

## 3. Tầng 2: Kiểm thử Đơn vị & Tích hợp Backend (xUnit — 45/45 PASS)

Thực thi lệnh `dotnet test StudentEvent.sln --verbosity normal` tại `d:\DATN\student-event-system\backend`:

- **Tổng số test:** `45`
- **Đạt (Passed):** **`45/45 (100%)`**
- **Thất bại (Failed):** `0` · **Bỏ qua (Skipped):** `0` · **Cảnh báo biên dịch (Warnings):** `0`
- **Tổng thời gian chạy:** `8.86 giây`

### Phân bổ các bộ kiểm thử xUnit theo phân hệ

| Tệp kiểm thử (`StudentEvent.Tests`) | Phạm vi kiểm chứng trọng tâm | Trạng thái |
| :--- | :--- | :---: |
| `ArchitectureTests.cs` | Kiểm tra nghiêm ngặt Clean Architecture: `Domain` và `Application` tuyệt đối không tham chiếu EF Core, Npgsql, Hangfire, MailKit, SignalR, ClosedXML, QuestPDF. | **PASS** |
| `FourRoleAuthorizationAndScannerTests.cs` | Phân công & đổi `ManagerUserId` gửi thông báo đúng người; cô lập IDOR giữa `EventManager 1` và `EventManager 2` (`403 FORBIDDEN_EVENT`); `TicketScanner` kiểm tra `InspectTicket` **chỉ đọc (`CheckIns.Count == 0`)**, cảnh báo vé sai sự kiện, `ConfirmScan` thành công trên sự kiện được giao & bị chặn `403` trên sự kiện không được giao; chặn SV bị khóa `IsActive=false`; kiểm chứng **Refresh Token Reuse Detection**. | **PASS** |
| `RegistrationServiceConcurrencyTests.cs` | Kiểm chứng giới hạn sức chứa (`RegisteredCount <= MaxCapacity`), chống đăng ký trùng lịch, hủy vé trước 2 giờ tự động đôn `Waitlist` FIFO bỏ qua tài khoản bị khóa/trùng lịch, hủy hàng loạt bảo toàn uy tín. | **PASS** |
| `CheckInAndAntiCheatTests.cs` | Kiểm chứng sinh & xác thực chữ ký HMAC-SHA256 QR động 30s (cửa sổ `W` & `W-1`), tính khoảng cách GPS Haversine (`R = 6,371,000m`), chặn sai số GPS `> 250m`, chặn Check-out sớm trước 50% thời lượng, khóa `DeviceFingerprintHash` chống quét hộ và lưu `SuspiciousCheckInLog`. | **PASS** |
| `DrlAndSemesterTests.cs` | Cộng ĐRL và cắt trần `MaxPoints` tách biệt theo từng `Semester`, chặn thao tác khi học kỳ đã khóa sổ (`IsLocked = true`), xuất Excel 2 Sheets ClosedXML. | **PASS** |
| `NoShowAndAbsenceAppealTests.cs` | Tác vụ `NoShowProcessorJob` trừ `-15` (không đến) / `-10` (thiếu Check-out), khóa 14 ngày khi `< 55`, đóng sự kiện `Completed`; luồng nộp giải trình `AbsenceAppeal` trong hạn 72h & duyệt hoàn điểm gỡ khóa `LockedUntil`. | **PASS** |
| `PersistenceModelTests.cs` | Xác minh cấu hình EF Core Model, Filtered Unique Index (`registrations`), Check Constraints và bộ dữ liệu Seed chuẩn 4 vai trò Đại học Đại Nam. | **PASS** |

---

## 4. Tầng 3A: Kiểm thử An ninh & Ma trận Phân quyền 4 Vai trò qua HTTP (7/7 — 62/62 PASS)

Thực thi trực tiếp kịch bản `qa-automation/python-verifier/run_security_audit_tests.py --base-url http://localhost:5055` qua HTTP thật tới API + PostgreSQL 16 (báo cáo chi tiết tại `qa-automation/python-verifier/security_audit_report.md`):

- **Kết quả tổng hợp:** **7/7 Kịch bản PASS — 62/62 Assertions đạt 100%**

| Mã TC | Nhóm bảo mật | Nội dung kiểm chứng thực tế qua HTTP | Assertions | Kết quả |
| :---: | :--- | :--- | :---: | :---: |
| **`SEC-01`** | Authentication & 4-Role RBAC | Chặn Anonymous (`401`), JWT giả mạo chữ ký (`401`), chặn `Student`, `TicketScanner` và `EventManager` leo thang vào các endpoint đặc quyền cao hơn (`403`). | **24/24** | **PASS** |
| **`SEC-02`** | BOLA / IDOR giữa 2 `EventManager` | `EventManager 1` (Khoa CNTT) gọi 9 thao tác quản trị (xem đăng ký, lấy QR động 30s, xem điểm danh, xuất Excel ĐRL, xem khảo sát, xem cảnh báo gian lận, gán Soát vé, sửa, hủy) lên sự kiện của `EventManager 2` (Phòng CTSV) đều bị chặn `403 FORBIDDEN_EVENT`. | **10/10** | **PASS** |
| **`SEC-03`** | Cô lập `TicketScanner` & Read-Only `InspectTicket` | `Scanner 1` (được gán) inspect vé hợp lệ trả `EligibleForCheckIn` và **không tạo bản ghi `CheckIn` (`completed=0, checkedInOnly=0`)**; phát hiện ngay vé sai sự kiện (`isAssignedEventMatch=false`); `Scanner 2` (chưa gán) gọi `inspect-ticket`, `confirm-scan`, `attendance` bị chặn `403 FORBIDDEN_SCANNER_EVENT`; `Scanner 1` xác nhận Check-in thành công (`Attended`). | **7/7** | **PASS** |
| **`SEC-04`** | Visibility Control | Chặn Anonymous, `Student` và `TicketScanner` xem chi tiết hoặc liệt kê sự kiện ở trạng thái `Draft`, `Pending`, `Rejected` (`404 EVENT_NOT_FOUND` hoặc danh sách rỗng). | **8/8** | **PASS** |
| **`SEC-05`** | Dynamic QR HMAC & GPS Spoofing | Chặn chữ ký HMAC sửa 1 ký tự (`409 INVALID_DYNAMIC_QR`), replay mã quá cửa sổ 30s (`409`), GPS độ chính xác thấp `±420m > 250m` (`403 GPS_ACCURACY_TOO_LOW`), GPS ngoài bán kính Phố Xốm ~880m (`403 OUT_OF_GPS_RADIUS`), và thiếu tọa độ GPS (`400 VALIDATION_ERROR`). | **5/5** | **PASS** |
| **`SEC-06`** | Anti-Proxy Device Binding | SV 1 điểm danh hợp lệ tại Phố Xốm với `deviceFingerprintHash`; SV 2 mượn cùng thiết bị quét hộ cùng sự kiện bị chặn `403 DEVICE_ALREADY_USED_FOR_EVENT`; kiểm chứng bảng `suspicious_check_in_logs` ghi đủ 3 loại cảnh báo (`DeviceSharedAttempt`, `LowGpsAccuracy`, `OutOfGpsRadius`). | **3/3** | **PASS** |
| **`SEC-07`** | Refresh Token Rotation & Reuse Detection | Refresh lần 1 xoay vòng cấp `rt2 != rt1`; replay `rt1` bị chặn `401` **và tự động thu hồi luôn `rt2`** (gửi `rt2` sau đó bị chặn `401 INVALID_REFRESH_TOKEN`); `POST /api/auth/logout` thu hồi `rt3` và chặn dùng lại `401`. | **5/5** | **PASS** |

---

## 5. Tầng 3B: Benchmark Chịu tải Đồng thời 100 Luồng & Đôn Hàng chờ FIFO trên PostgreSQL 16

Thực thi trực tiếp `qa-automation/python-verifier/run_concurrency_benchmark.py --base-url http://localhost:5055 --capacity 10 --threads 100 --cancel-count 3` trên **PostgreSQL 16 thật** (đồng bộ 100 luồng mở cổng đúng 1 thời điểm bằng `threading.Barrier`, báo cáo gốc tại `qa-automation/python-verifier/benchmark_results_report.md`):

### 5.1. Kiểm chứng 8 Bất biến Vàng (Golden Invariants)

| STT | Bất biến kiểm chứng | Kỳ vọng | Thực tế đo trên PostgreSQL 16 | Trạng thái |
| :---: | :--- | :---: | :---: | :---: |
| **1** | Phase 1 — Số suất `Confirmed` bằng đúng `maxCapacity` | `10` | `DB = 10, HTTP = 10` | **PASS** |
| **2** | Phase 1 — Số suất `Waitlisted` bằng đúng `N - maxCapacity` | `90` | `DB = 90, HTTP = 90` | **PASS** |
| **3** | Phase 1 — Không xảy ra vượt chỗ (`Overbooking == 0` & `RegisteredCount == 10`) | `Overbooking = 0, Count = 10` | `Overbooking = 0, Count = 10` | **PASS** |
| **4** | Phase 1 — Không phát sinh lỗi `HTTP 500` hay rớt kết nối | `0` | `0` | **PASS** |
| **5** | Phase 1 — Mọi vé `Confirmed` có `TicketCode` duy nhất; `Waitlisted` có `TicketCode = null` | `Unique & Null` | `ConfirmedUnique = True, WaitlistNull = True` | **PASS** |
| **6** | Phase 2 — Hủy đồng thời 3 vé `Confirmed` không lỗi 500 | `Cancelled = 3, 500 = 0` | `Cancelled = 3, 500 = 0` | **PASS** |
| **7** | Phase 2 — Đôn chính xác 3 người đầu `Waitlist` theo thứ tự FIFO & cấp `TicketCode` mới | `SV_BENCH_088`, `SV_BENCH_001`, `SV_BENCH_076` | Khớp 3/3 (`DNU-261221-F481C9533C`, `DNU-261221-732372BCBB`, `DNU-261221-F25FC6946F`) | **PASS** |
| **8** | Phase 2 — Bảo toàn sức chứa sau đôn hàng chờ (`Confirmed = 10`, `Waitlisted = 87`) | `10 / 87` | `Confirmed = 10 (Event = 10), Waitlisted = 87` | **PASS** |

### 5.2. Số liệu Độ trễ & Thông lượng Thực đo (100 Luồng Đồng thời)

| Chỉ số hiệu năng | Phase 1: Đăng ký đồng thời (100 threads / 10 slots) | Phase 2: Hủy vé & Đôn FIFO đồng thời (3 threads) |
| :--- | ---: | ---: |
| Tổng số request | **100** (100% HTTP `201`) | **3** (100% HTTP `200`) |
| Thời gian tổng (Wall-clock Time) | **1.907 s** | **0.097 s** |
| Thông lượng (Throughput) | **52.45 req/s** | **30.93 req/s** |
| Độ trễ nhỏ nhất (`Min`) | **52.72 ms** | **62.93 ms** |
| Độ trễ trung bình (`Avg`) | **1,108.00 ms** | **78.51 ms** |
| Độ trễ trung vị (`Median / P50`) | **1,118.66 ms** | **76.14 ms** |
| Phân vị 95 (`P95`) | **1,823.91 ms** | **94.44 ms** |
| Phân vị 99 (`P99`) | **1,873.26 ms** | **96.47 ms** |
| Độ trễ lớn nhất (`Max`) | **1,888.09 ms** | **96.47 ms** |
| Độ lệch chuẩn (`StdDev`) | **473.56 ms** | — |

**Phân tích kỹ thuật:** Toàn bộ 100 luồng cạnh tranh cùng một bản ghi `Event` duy nhất (điểm nóng cực đoan — worst-case hot row contention) được tuần tự hóa an toàn bởi khóa hàng `SELECT ... FOR UPDATE` kết hợp Optimistic Concurrency `xmin` và ràng buộc mức CSDL `RegisteredCount <= MaxCapacity`. Hệ thống xử lý trọn vẹn 100 giao dịch tranh chấp trong dưới **2 giây** với **0 trường hợp vượt chỗ**, **0 deadlock**, và **0 lỗi máy chủ**.

---

## 6. Tầng 3C: Kiểm định Tệp Nhị phân Thật (ClosedXML Excel ĐRL 2 Sheets, Import Excel & QuestPDF)

Thực thi trực tiếp `qa-automation/python-verifier/run_binary_artifacts_audit.py --base-url http://localhost:5055` kiểm tra từng byte đầu ra bằng thư viện `openpyxl` và kiểm định header chuẩn PDF:

| STT | Hạng mục kiểm định thực tế | Kết quả thực đo | Trạng thái |
| :---: | :--- | :--- | :---: |
| **1** | `GET /api/dashboard/admin` trên PostgreSQL 16 thật | `HTTP 200`, tổng hợp KPI, biểu đồ trạng thái & Top Khoa không lỗi dịch LINQ | **PASS** |
| **2** | `GET /api/dashboard/manager` trên PostgreSQL 16 thật | `HTTP 200`, tổng hợp riêng sự kiện do `EventManager` phụ trách | **PASS** |
| **3** | Tải & đọc cấu trúc file mẫu Import SV (`GET /api/admin/users/import-template`) | `HTTP 200`, `6,824 bytes`, Sheet `['ImportSinhVien']`, đủ 6 cột `StudentCode`, `FullName`, `Email`, `FacultyCode`, `PhoneNumber`, `InitialPassword` | **PASS** |
| **4** | Upload `.xlsx` thật Import 4 dòng SV (`POST /api/admin/users/import-students`) | `HTTP 200`, `totalRows=4`, nạp thành công `2` SV hợp lệ, từ chối đúng `2` dòng lỗi (trùng MSSV `1671020001` & email sai định dạng) kèm báo lỗi chi tiết theo từng dòng (`errors=2`) | **PASS** |
| **5** | SV mới import đăng nhập, đăng ký & được `TicketScanner` quét xác nhận `ConfirmScan` | `HTTP 200`, cấp vé `DNU-261221-23F7B2A265`, chuyển trạng thái `Attended` | **PASS** |
| **6** | Nộp khảo sát sau sự kiện -> mở khóa Chứng nhận điện tử | `HTTP 201`, sinh mã xác thực chuẩn DNU `DNU-CERT-2026-E1B31B0013` | **PASS** |
| **7** | Tải tệp PDF QuestPDF (`GET /api/certificates/{id}/download`) | `HTTP 200`, `Content-Type: application/pdf`, kích thước `86,124 bytes`, magic header chuẩn `b'%PDF-1.7'` | **PASS** |
| **8** | Tra cứu xác thực công khai không cần JWT (`GET /api/public/certificates/verify/{code}`) | `HTTP 200`, `isValid = True`, khớp họ tên `Nguyễn Minh Khôi` & MSSV | **PASS** |
| **9** | Xuất Báo cáo ĐRL Học kỳ toàn trường 2 Sheets (`GET /api/drl/export-all`) | `HTTP 200`, `8,546 bytes`, đủ 2 Sheets `['TongHopSinhVien', 'ChiTietSuKien']` (9 cột + 9 cột), khớp điểm `+8 ĐRL` cho SV vừa import | **PASS** |
| **10** | Xuất Báo cáo ĐRL riêng sự kiện bởi `EventManager` (`GET /api/events/{id}/export-drl`) | `HTTP 200`, `7,039 bytes`, Sheet `['BangDiemRenLuyen']`, khớp MSSV & `+8đ` | **PASS** |

---

## 7. Tầng 4: Kiểm thử E2E Playwright (8/8 PASS) & Nghiệm thu Trình duyệt 4 Cổng Sáng/Tối/Mobile

### 7.1. Kiểm tra Build Production Frontend
- Lệnh: `npx tsc -b --force` và `npx vite build` tại `student-event-system/frontend`.
- Kết quả: **0 lỗi TypeScript**, chuyển đổi `2,430` module trong `12.61s` (`index.css: 85.72 kB / gzip 18.57 kB`, `index.js: 1,718.22 kB / gzip 485.06 kB`).

### 7.2. Bộ Kiểm thử E2E Tự động Playwright (`qa-automation/e2e-playwright`)
Thực thi `npx playwright test --reporter=list` trên **2 cấu hình trình duyệt song song** (`Mobile iPhone 13` kèm Geolocation giả lập tại Trường ĐH Đại Nam `20.94711, 105.75925` và `Desktop Chromium 1280x800`):

- **Tổng kết:** **`8/8 PASSED` (`0 failed`, `0 flaky`, tổng thời gian `38.2s`)**

| Kịch bản E2E Playwright | Mobile iPhone 13 (GPS Phố Xốm) | Desktop Chromium |
| :--- | :---: | :---: |
| 1. Login-First `/` → `/login` → Sinh viên vào `/events` & chặn `RoleGuard` tới `/admin`, `/manager`, `/scanner` | **PASS (`2.5s`)** | **PASS (`2.2s`)** |
| 2. Người Soát Vé đăng nhập vào thẳng `/scanner` & bị chặn truy cập `/admin/users` | **PASS (`1.4s`)** | **PASS (`1.3s`)** |
| 3. Vòng đời đề xuất: `EventManager` tạo đề xuất → `Admin` xem Drawer & duyệt → hiển thị & mở chi tiết trên cổng `Student` | **PASS (`5.7s`)** | **PASS (`4.9s`)** |
| 4. Hành trình khép kín 4 vai trò: `Student` đăng ký lấy vé `DNU-...` → `TicketScanner` inspect & xác nhận Check-in → Khảo sát → Tải PDF → Xác thực công khai `/verify/:code` | **PASS (`9.6s`)** | **PASS (`9.2s`)** |

### 7.3. Nghiệm thu Hành trình Liên hoàn 4 Vai trò, Sáng/Tối & Mobile `390x844` Trên Trình duyệt Thực
Kiểm chứng trực tiếp trên giao diện sống `http://localhost:5173` kết nối Docker API `:5000` (dữ liệu seed 8 sự kiện thật của Đại học Đại Nam):

| Chặng nghiệm thu | Nội dung thực hiện & Kết quả quan sát thực tế | Trạng thái |
| :--- | :--- | :---: |
| **Chặng 1 (`/login` → `Admin`)** | Truy cập `/` tự động điều hướng `/login`; ảnh khuôn viên Số 1 Phố Xốm hiển thị sắc nét, đủ 4 thẻ vai trò DNU; đăng nhập `Admin` xem Dashboard toàn trường, mở Modal sửa sự kiện xác minh ô chọn **Phân công Chủ nhiệm Sự kiện**, **Bố trí Người Soát Vé** và **Bản đồ Leaflet** ghim chính xác tọa độ `20.94745, 105.75895` (Số 1 Phố Xốm, Hà Đông). Kiểm tra **Dark Mode** nền tối ấm `#11100E/#1B1917` tương phản tốt. | **PASS** |
| **Chặng 2 (`Student`)** | Đăng nhập `Trần Hoàng Anh` (`1671020001`), xác minh Trang chủ `/events` (Hero cam đào + ảnh sinh viên DNU thật, 4 thẻ KPI pastel không còn chữ `CLB/Tuyển CTV`, khối `Gợi ý dành cho bạn`, lưới 3 cột 8 sự kiện thật và chế độ xem **Lịch tháng**). Bấm đăng ký *Ngày hội Hiến máu tình nguyện "Giọt hồng Đại Nam"* thành công, mở popup **Vé QR** hiển thị mã thật **`DNU-261221-9CA5E5F167`**. Kiểm tra **Dark Mode** & **Mobile `390x844`**: không tràn ngang (`scrollWidth <= clientWidth`), thanh Bottom Nav hiển thị gọn. | **PASS** |
| **Chặng 3 (`TicketScanner`)** | Đăng nhập `Phạm Quốc Bảo` (`/scanner`), chọn *Hội thảo Khoa CNTT* (đang mở cổng Check-in), nhập mã vé **`DNU-26AI-0001`** → hiển thị **Thẻ Đối Chiếu Sinh Viên cỡ lớn** (`VÉ HỢP LỆ — SẴN SÀNG CHO QUA CỔNG`, `Trần Hoàng Anh`, `1671020001`, `100/100 Uy tín`) → bấm **Xác nhận Cho Qua Cổng (Check-in)** thành công (`12:24 21/12/2026`, tiến độ cổng nhảy `0% → 50%`). Kiểm tra **Dark Mode** & **Mobile `390x844`**: 0 tràn ngang. | **PASS** |
| **Chặng 4 (`EventManager`)** | Đăng nhập `ThS. Nguyễn Minh Quân` (`/manager`), mở **Chiếu QR động 30s** cho *Hội thảo Khoa CNTT*: xác nhận mã QR, vòng đếm ngược 30 giây và bảng thống kê realtime đã cập nhật ngay lượt Check-in của `Trần Hoàng Anh` (`Check-in: 1/2`, `Tỷ lệ: 50%`). Kiểm tra **Dark Mode** hiển thị khung QR trắng nổi bật trên nền tối. | **PASS** |
| **Audit Console & Media** | **0 lỗi Console**, **0 lỗi mạng HTTP 4xx/5xx**, **100% hình ảnh thật DNU tải thành công (`naturalWidth > 0`, 0 ảnh vỡ)**. | **PASS** |

---

## 8. Kết luận Đánh giá Chất lượng & Mức độ Sẵn sàng Triển khai

Qua chiến dịch kiểm toán và kiểm thử thực nghiệm toàn diện trên cả 4 tầng, hệ thống **DNU UniEvent** (Mô hình 4 Vai trò Trường Đại học Đại Nam) đã đáp ứng đầy đủ và vượt chuẩn các yêu cầu học thuật lẫn vận hành thực tế:

1. **Kiến trúc & Bảo mật vững chắc:** Tuân thủ tuyệt đối Clean Architecture (.NET 8), cô lập chặt chẽ phân quyền 4 vai trò (`Admin`, `EventManager`, `TicketScanner`, `Student`) với **62/62** điểm kiểm tra an ninh HTTP đều đạt, bổ sung cơ chế chống đánh cắp phiên **Refresh Token Reuse Detection** và điểm danh 2 kênh song song chống gian lận 4 lớp.
2. **Độ tin cậy dữ liệu dưới tải tranh chấp cao:** Thực nghiệm 100 luồng đăng ký đồng thời trên **PostgreSQL 16 thật** xác nhận **0 Overbooking**, **0 HTTP 500** và đôn chính xác 100% danh sách chờ theo thứ tự FIFO.
3. **Tính hoàn thiện nghiệp vụ & trải nghiệm thực tế:** Tự động hóa khép kín từ đề xuất/phân công sự kiện, quét vé QR tại cổng hội trường, chấm điểm uy tín & giải trình 72h, xuất bảng điểm rèn luyện Học kỳ 2 Sheets chuẩn Phòng CTSV đến cấp chứng nhận PDF QuestPDF có mã QR tra cứu công khai; giao diện nhận diện cam-trắng Đại học Đại Nam đạt chuẩn Responsive trên cả Desktop lẫn Mobile ở cả hai chế độ Sáng và Tối.
