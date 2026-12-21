# TÀI LIỆU 04: SƠ ĐỒ TRẠNG THÁI VÀ SƠ ĐỒ TUẦN TỰ HỆ THỐNG DNU UNIEVENT

**Tên đề tài:** Xây dựng Hệ thống Đăng ký & Quản lý Sự kiện và Điểm rèn luyện Sinh viên Trường Đại học Đại Nam (**DNU UniEvent — Mô hình 4 Vai trò Cấp Trường**)  
**Phạm vi tài liệu:** Biểu diễn trực quan động học hệ thống bằng **9 sơ đồ chuẩn UML/Mermaid** (2 Sơ đồ Máy trạng thái `stateDiagram-v2` và 7 Sơ đồ Tuần tự `sequenceDiagram`) mô tả toàn bộ vòng đời thực thể và các luồng tương tác kỹ thuật cốt lõi (4 Vai trò: `Admin`, `EventManager`, `TicketScanner`, `Student`; Concurrency & Waitlist FIFO; JWT Rotation + Reuse Detection Mutex; Quét vé tại cổng `TicketScanner`; QR động 30s + GPS Haversine Phố Xốm + Fingerprint + SignalR; Hangfire No-Show + Khiếu nại 72h; Survey-to-PDF + Xác thực công khai; Phân công Chủ nhiệm, Kiểm duyệt trùng lịch, Tăng sức chứa & Hủy hàng loạt).  
**Phiên bản tài liệu:** 2.0 (Đồng bộ 100% Mô hình 4 Vai trò Đại học Đại Nam)

---

## Mục lục
1. [Sơ đồ 1 (State Diagram): Vòng đời Sự kiện (`EventStatus`)](#1-sơ-đồ-1-state-diagram-vòng-đời-sự-kiện-eventstatus)
2. [Sơ đồ 2 (State Diagram): Vòng đời Vé đăng ký (`RegistrationStatus`)](#2-sơ-đồ-2-state-diagram-vòng-đời-vé-đăng-ký-registrationstatus)
3. [Sơ đồ 3 (Sequence Diagram): 2 sinh viên tranh 1 suất cuối cùng & Cơ chế đôn Waitlist FIFO](#3-sơ-đồ-3-sequence-diagram-2-sinh-viên-tranh-1-suất-cuối-cùng--cơ-chế-đôn-waitlist-fifo)
4. [Sơ đồ 4 (Sequence Diagram): Xoay vòng JWT, Phát hiện Replay đánh cắp & Hàng đợi Mutex Axios](#4-sơ-đồ-4-sequence-diagram-xoay-vòng-jwt-phát-hiện-replay-đánh-cắp--hàng-đợi-mutex-axios)
5. [Sơ đồ 5 (Sequence Diagram): Kênh 1 — Người Soát Vé (`TicketScanner`) kiểm tra vé QR & xác nhận tại cổng hội trường](#5-sơ-đồ-5-sequence-diagram-kênh-1--người-soát-vé-ticketscanner-kiểm-tra-vé-qr--xác-nhận-tại-cổng-hội-trường)
6. [Sơ đồ 6 (Sequence Diagram): Kênh 2 — Quét QR động 30s + GPS Haversine Phố Xốm + Device Fingerprint + SignalR](#6-sơ-đồ-6-sequence-diagram-kênh-2--quét-qr-động-30s--gps-haversine-phố-xốm--device-fingerprint--signalr)
7. [Sơ đồ 7 (Sequence Diagram): Tác vụ nền Hangfire xử lý No-Show, Sổ cái Uy tín & Luồng Khiếu nại 72h](#7-sơ-đồ-7-sequence-diagram-tác-vụ-nền-hangfire-xử-lý-no-show-sổ-cái-uy-tín--luồng-khiếu-nại-72h)
8. [Sơ đồ 8 (Sequence Diagram): Khảo sát mở khóa Hangfire QuestPDF & Xác thực công khai `/verify/:code`](#8-sơ-đồ-8-sequence-diagram-khảo-sát-mở-khóa-hangfire-questpdf--xác-thực-công-khai-verifycode)
9. [Sơ đồ 9 (Sequence Diagram): Phân công Chủ nhiệm/Soát vé, Kiểm duyệt trùng lịch, Tăng sức chứa & Hủy sự kiện hàng loạt](#9-sơ-đồ-9-sequence-diagram-phân-công-chủ-nhiệmsoát-vé-kiểm-duyệt-trùng-lịch-tăng-sức-chứa--hủy-sự-kiện-hàng-loạt)

---

## 1. Sơ đồ 1 (State Diagram): Vòng đời Sự kiện (`EventStatus`)

Sơ đồ dưới đây mô tả đầy đủ máy trạng thái hữu hạn (Finite State Machine) của thực thể `Event` với 6 trạng thái (`Draft`, `Pending`, `Approved`, `Rejected`, `Completed`, `Cancelled`). Mỗi sự kiện gắn với một Khoa/Đơn vị (`FacultyId`), đúng 1 **Chủ nhiệm Sự kiện (`ManagerUserId`)** chịu trách nhiệm chính và danh sách **Người Soát Vé (`EventScannerAssignment`)**. Mọi chuyển đổi trạng thái đều được ghi vết bất biến vào bảng `event_approval_logs`.

```mermaid
stateDiagram-v2
    state "Bản nháp (Draft)" as Draft
    state "Chờ duyệt (Pending)" as Pending
    state "Đã duyệt & Mở đăng ký (Approved)" as Approved
    state "Bị từ chối (Rejected)" as Rejected
    state "Đã hoàn thành (Completed)" as Completed
    state "Đã hủy (Cancelled)" as Cancelled

    [*] --> Draft : Admin hoặc EventManager tạo với SaveAsDraft = true (Log CreatedDraft)
    [*] --> Pending : EventManager tạo đề xuất & gửi duyệt ngay (Log Submitted)
    [*] --> Approved : Admin tạo sự kiện cấp Trường & phân công ManagerUserId (Log Approved)

    Draft --> Pending : EventManager nhấn Gửi duyệt (Log Submitted)
    Draft --> Cancelled : EventManager (chính chủ) hoặc Admin hủy bản nháp (Log Cancelled)

    Pending --> Approved : Admin phê duyệt + kiểm tra trùng lịch (Log Approved)
    Pending --> Rejected : Admin từ chối kèm lý do bắt buộc (Log Rejected)
    Pending --> Cancelled : EventManager (chính chủ) hoặc Admin rút đề xuất (Log Cancelled)

    Rejected --> Pending : EventManager sửa nội dung & gửi duyệt lại (Log Resubmitted)
    Rejected --> Cancelled : EventManager (chính chủ) hoặc Admin hủy bỏ (Log Cancelled)

    Approved --> Pending : EventManager sửa trường trọng yếu - thời gian, địa điểm, ĐRL (Log Resubmitted)
    Approved --> Completed : Hangfire chốt sau EndTime + ân hạn Check-out
    Approved --> Cancelled : EventManager/Admin hủy hàng loạt + bảo toàn uy tín SV (Log Cancelled)

    Completed --> [*]
    Cancelled --> [*]
```

### Phân tích các chuyển trạng thái trọng yếu
- **Bảo vệ chống gian lận hậu duyệt (`Approved → Pending`):** Trong `EventService.UpdateEventAsync`, nếu một `EventManager` chỉnh sửa bất kỳ trường trọng yếu nào (`DrlPoints`, `DrlCategoryId`, `StartTime`, `EndTime`, `LocationName`, `RequireCheckOut`) của sự kiện đã duyệt, hệ thống tự động hạ trạng thái về `Pending` để Phòng CTSV (`Admin`) thẩm định lại. Ngược lại, nếu chỉ tăng `MaxCapacity` hoặc cập nhật danh sách `TicketScanner`, sự kiện giữ nguyên `Approved` và lập tức kích hoạt đôn Waitlist.
- **Hai trạng thái kết thúc bất biến (`Completed` và `Cancelled`):** Mọi lời gọi sửa/duyệt/hủy lên hai trạng thái này đều bị từ chối với mã lỗi `INVALID_EVENT_STATUS (409)` nhằm bảo toàn toàn vẹn lịch sử ĐRL theo Học kỳ (`Semester`) và kiểm toán.

---

## 2. Sơ đồ 2 (State Diagram): Vòng đời Vé đăng ký (`RegistrationStatus`)

Toàn bộ sinh viên Đại học Đại Nam đăng ký tham dự sự kiện theo **1 luồng tham dự thống nhất, minh bạch** (không còn phân mảnh luồng trung gian phức tạp), gồm 6 trạng thái nghiệp vụ (`Confirmed`, `Waitlisted`, `Attended`, `NoShow`, `Excused`, `Cancelled`).

```mermaid
stateDiagram-v2
    state "Đã xác nhận có vé (Confirmed)" as Confirmed
    state "Danh sách chờ (Waitlisted)" as Waitlisted
    state "Đã hoàn thành tham dự (Attended)" as Attended
    state "Vắng mặt không phép (NoShow)" as NoShow
    state "Vắng mặt có phép (Excused)" as Excused
    state "Đã hủy (Cancelled)" as Cancelled

    [*] --> Confirmed : SV đăng ký khi RegisteredCount < MaxCapacity (Cấp TicketCode DNU-...)
    [*] --> Waitlisted : SV đăng ký khi sự kiện đã đầy chỗ (TicketCode = null)

    Waitlisted --> Confirmed : Tự động đôn FIFO (SV khác hủy vé hoặc tăng MaxCapacity)
    Waitlisted --> Cancelled : SV tự hủy trước 2h hoặc Nhà trường hủy sự kiện

    Confirmed --> Cancelled : SV hủy trước 2h (kích hoạt đôn Waitlist) hoặc Nhà trường hủy sự kiện
    Confirmed --> Attended : Hoàn thành Check-in (và Check-out nếu RequireCheckOut = true) + Cộng +5 uy tín & ĐRL
    Confirmed --> NoShow : Hangfire NoShowPenaltyJob sau EndTime (Trừ -15/-10 uy tín, khóa 14d nếu < 55)

    NoShow --> Excused : EventManager/Admin duyệt AbsenceAppeal trong hạn 72h (Hoàn uy tín, gỡ khóa nếu >= 55, không cộng ĐRL)

    Attended --> [*]
    Excused --> [*]
    Cancelled --> [*]
```

### Phân tích các điểm nhấn chuyển trạng thái
- **Tách bạch `Attended` và `Excused`:** Chỉ `Attended` mới được cộng Điểm rèn luyện (`DrlService`) theo Học kỳ (`Semester`), cộng thưởng `+5` uy tín và mở khóa khảo sát/Chứng nhận PDF (`CertificateService`). Trạng thái `Excused` chỉ xóa vết phạt `NoShow`, hoàn điểm uy tín và gỡ khóa đăng ký mà **không cộng ĐRL ảo**.
- **Hỗ trợ đăng ký lại sau `Cancelled`:** Bảng `registrations` dùng Filtered Unique Index `WHERE "Status" <> 'Cancelled'`, cho phép sinh viên đã hủy vé (`Cancelled`) đăng ký lại hoàn toàn sạch sẽ mà không làm mất lịch sử bản ghi cũ.

---

## 3. Sơ đồ 3 (Sequence Diagram): 2 sinh viên tranh 1 suất cuối cùng & Cơ chế đôn Waitlist FIFO

Sơ đồ tuần tự minh họa 2 kịch bản liên hoàn: **(Phần 1)** Sinh viên A và Sinh viên B gửi yêu cầu đăng ký đồng thời trong cùng 1 mili-giây khi hội trường còn đúng 1 chỗ trống (`99/100`), chứng minh cơ chế khóa `SELECT ... FOR UPDATE` + `xmin` + Check Constraint chống Overbooking tuyệt đối; **(Phần 2)** Sinh viên A hủy vé trước giờ diễn ra 5 giờ, kích hoạt `WaitlistPromotionService` tự động đôn Sinh viên B lên `Confirmed` và gửi email sau khi Commit Transaction.

```mermaid
sequenceDiagram
    autonumber
    participant SVA as "Sinh viên A (Client 1)"
    participant SVB as "Sinh viên B (Client 2)"
    participant REG as "RegistrationService"
    participant WLP as "WaitlistPromotionService"
    participant PG as "PostgreSQL 16 (events & registrations)"
    participant SMTP as "MailKitEmailService"

    Note over SVA,PG: PHẦN 1 - Hai sinh viên tranh 1 suất cuối cùng (RegisteredCount = 99, MaxCapacity = 100)

    par Yêu cầu đồng thời tại t = 0ms
        SVA->>REG: POST /api/events/{id}/register
    and
        SVB->>REG: POST /api/events/{id}/register
    end

    REG->>PG: Tx1 BEGIN & SELECT * FROM events WHERE Id = id FOR UPDATE
    REG->>PG: Tx2 BEGIN & SELECT * FROM events WHERE Id = id FOR UPDATE
    Note over PG: Tx1 chiếm độc quyền Row Lock trên dòng Event — Tx2 tạm chờ (Blocked)

    PG-->>REG: Tx1 nhận Event (RegisteredCount = 99, xmin = 501)
    REG->>REG: Kiểm tra tài khoản active, không khóa uy tín, chưa đăng ký, không trùng lịch -> HasAvailableSlot = true
    REG->>PG: Tx1 UPDATE events SET RegisteredCount = 100 WHERE Id = id AND xmin = 501
    REG->>PG: Tx1 INSERT registrations (SV A, Confirmed, TicketCode = DNU-...) + Notification
    REG->>PG: Tx1 COMMIT (xmin tăng lên 502 & giải phóng Row Lock)
    REG-->>SVA: HTTP 201 Created (Status = Confirmed, Mã vé QR DNU-...)

    Note over PG: Tx2 được đánh thức ngay lập tức và đọc bản ghi mới nhất đã Commit
    PG-->>REG: Tx2 nhận Event (RegisteredCount = 100, xmin = 502)
    REG->>REG: HasAvailableSlot = false (100 == 100) -> Chuyển sang Waitlisted
    REG->>PG: Tx2 INSERT registrations (SV B, Waitlisted, TicketCode = NULL, RegisteredAt = t)
    REG->>PG: Tx2 COMMIT
    REG-->>SVB: HTTP 201 Created (Status = Waitlisted - Đã vào danh sách chờ)

    Note over SVA,SMTP: PHẦN 2 - Sinh viên A hủy vé trước 5 giờ -> Tự động đôn Sinh viên B theo FIFO

    SVA->>REG: DELETE /api/events/{id}/register
    REG->>PG: Tx3 BEGIN & SELECT * FROM events WHERE Id = id FOR UPDATE
    PG-->>REG: Event (RegisteredCount = 100, StartTime - UtcNow = 5h >= 2h)
    REG->>PG: UPDATE registrations SET Status = Cancelled, CancelledAt = UtcNow (SV A)
    REG->>REG: targetEvent.DecrementRegisteredCount() -> 99

    REG->>WLP: PromoteEligibleAsync(targetEvent)
    WLP->>PG: SELECT Waitlisted ORDER BY RegisteredAt ASC, Id ASC
    PG-->>WLP: Danh sách ứng viên FIFO [SV B, ...]
    WLP->>PG: Kiểm tra SV B (IsActive, !IsLocked, không trùng khung giờ sự kiện khác)
    PG-->>WLP: SV B đủ điều kiện hợp lệ
    WLP->>WLP: ev.IncrementRegisteredCount() -> 100 & Sinh TicketCode DNU-... mới
    WLP->>PG: UPDATE registrations SET Status = Confirmed, TicketCode = DNU-... (SV B)
    WLP->>PG: INSERT notifications (SV B, Type = WaitlistPromoted)
    WLP-->>REG: Trả danh sách PromotedRegistrationInfo [SV B]

    REG->>PG: Tx3 COMMIT (Giải phóng khóa hàng hoàn toàn trước khi gọi mạng SMTP)
    REG->>WLP: SendPromotionEmailsAsync(ev, [SV B])
    WLP->>SMTP: Gửi Email chúc mừng kèm Mã vé điện tử tới SV B
    SMTP-->>WLP: Hoàn tất gửi Email
    REG-->>SVA: HTTP 200 OK (Hủy đăng ký thành công)
```

---

## 4. Sơ đồ 4 (Sequence Diagram): Xoay vòng JWT, Phát hiện Replay đánh cắp & Hàng đợi Mutex Axios

Khi người dùng mở Dashboard hoặc trang chi tiết có **3 API chạy song song** đúng lúc `AccessToken` (60 phút) vừa hết hạn, hàng đợi khóa `isRefreshing` + `failedQueue` + `refreshClient` trong `frontend/src/api/axiosClient.ts` đảm bảo chỉ duy nhất 1 request gọi `/api/auth/refresh`. Đồng thời ở phía Backend (`AuthService.RefreshTokenAsync`), nếu phát hiện một Refresh Token **đã bị thu hồi** bị gửi lại lần nữa (dấu hiệu tấn công Replay / đánh cắp token theo OAuth 2.0 Security Best Current Practice), hệ thống lập tức **thu hồi toàn bộ Refresh Token đang hoạt động của người dùng đó** để cô lập phiên bị xâm nhập.

```mermaid
sequenceDiagram
    autonumber
    participant UI as "React Page (3 API song song)"
    participant AX as "Axios Interceptor (axiosClient.ts)"
    participant ST as "Zustand authStore"
    participant API as "AuthController & AuthService"
    participant PG as "PostgreSQL (refresh_tokens)"

    par 3 Request đồng thời gửi kèm AccessToken đã hết hạn
        UI->>AX: Req 1 - GET /api/registrations/my
        UI->>AX: Req 2 - GET /api/drl/my-summary
        UI->>AX: Req 3 - GET /api/notifications/my
    end

    AX->>API: Gửi Req 1, Req 2, Req 3 kèm Bearer expired_jwt
    API-->>AX: Cả 3 nhận HTTP 401 Unauthorized

    Note over AX: Req 1 vào Response Error Interceptor đầu tiên (isRefreshing == false)
    AX->>AX: Đặt originalRequest._retry = true & isRefreshing = true
    AX->>ST: Lấy currentRefreshToken (RT_v1)

    Note over AX: Req 2 và Req 3 vào sau khi isRefreshing == true
    AX->>AX: Đưa Promise của Req 2 & Req 3 vào failedQueue (Tạm treo chờ token mới)

    AX->>API: refreshClient.post(/api/auth/refresh, { refreshToken: RT_v1 })
    API->>PG: SELECT refresh_tokens WHERE Token = RT_v1 INCLUDE User
    PG-->>API: Trả về bản ghi RT_v1

    alt RT_v1 hợp lệ (RevokedAt = NULL, ExpiresAt > UtcNow) & User.IsActive == true
        API->>API: Sinh RT_v2 (48 bytes ngẫu nhiên) & AccessToken mới (JWT_v2)
        API->>PG: UPDATE RT_v1 SET RevokedAt = UtcNow, ReplacedByToken = RT_v2
        API->>PG: INSERT RT_v2 (ExpiresAt = UtcNow + 14 ngày) & COMMIT
        API-->>AX: HTTP 200 OK { accessToken: JWT_v2, refreshToken: RT_v2, user }

        AX->>ST: setAuth(JWT_v2, RT_v2, user)
        AX->>AX: processQueue(null, JWT_v2) -> Đánh thức Req 2 & Req 3
        AX->>AX: finally: isRefreshing = false

        par Tự động gửi lại cả 3 request với JWT_v2 (trải nghiệm liền mạch)
            AX->>API: Retry Req 1 (Bearer JWT_v2)
            AX->>API: Retry Req 2 (Bearer JWT_v2)
            AX->>API: Retry Req 3 (Bearer JWT_v2)
        end
        API-->>UI: HTTP 200 OK cho cả 3 API
    else RT_v1 đã bị thu hồi trước đó (Replay / Reuse Detection)
        API->>PG: UPDATE refresh_tokens SET RevokedAt = UtcNow WHERE UserId = user.Id AND RevokedAt IS NULL
        API->>PG: COMMIT (Vô hiệu hóa toàn bộ họ token bị nghi đánh cắp)
        API-->>AX: HTTP 401 Unauthorized (INVALID_REFRESH_TOKEN)
        AX->>AX: processQueue(error, null) -> Reject Req 2 & Req 3
        AX->>ST: logout() (Xóa phiên localStorage)
        AX->>AX: finally: isRefreshing = false
        AX-->>UI: Chuyển hướng về trang /login yêu cầu đăng nhập lại
    end
```

---

## 5. Sơ đồ 5 (Sequence Diagram): Kênh 1 — Người Soát Vé (`TicketScanner`) kiểm tra vé QR & xác nhận tại cổng hội trường

Sơ đồ mô tả quy trình tác nghiệp thực tế tại bàn kiểm soát vé của vai trò **`TicketScanner`** (Người Soát Vé) với hai bước tách biệt rõ ràng: **(1) `InspectTicket` (Chỉ đọc — Read-only)** để đối chiếu trực tiếp khuôn mặt, MSSV, Khoa, Điểm uy tín và tính hợp lệ của vé đúng sự kiện mà **không làm thay đổi trạng thái DB**, và **(2) `ConfirmScan`** ghi nhận Check-in/Check-out có lưu `VerifiedByUserId` (tên người soát vé duyệt), cộng thưởng uy tín `+5` khi hoàn tất và đẩy realtime SignalR lên màn chiếu.

```mermaid
sequenceDiagram
    autonumber
    participant SV as "Sinh viên DNU (Vé QR trên điện thoại)"
    participant SCN as "Người Soát Vé (TicketScanner — /scanner)"
    participant API as "CheckInsController & CheckInService"
    participant PG as "PostgreSQL 16"
    participant HUB as "SignalR EventRealtimeHub"

    Note over SCN,PG: BƯỚC 1 - Quét mã QR vé (DNU-...) để đối chiếu thông tin SV (Read-Only)
    SV->>SCN: Xuất trình mã QR vé điện tử (hoặc đọc MSSV 1671020001)
    SCN->>API: GET /api/checkins/inspect-ticket?eventId={E}&query={TicketCode}

    API->>PG: Kiểm tra EventScannerAssignment (EventId = E, ScannerUserId = actorId)
    alt Scanner không được phân công trực sự kiện E
        API-->>SCN: HTTP 403 Forbidden (FORBIDDEN_SCANNER_EVENT)
    else Scanner hợp lệ cho sự kiện E
        API->>PG: Tra cứu Registration (kèm Student, Faculty, Event, CheckIn) — KHÔNG ghi DB
        PG-->>API: Dữ liệu đối chiếu đầy đủ
        API->>API: Đánh giá IsAssignedEventMatch & VerificationVerdict (EligibleForCheckIn / AlreadyCheckedIn / InWaitlist / WrongEvent...)
        API-->>SCN: HTTP 200 OK (TicketInspectionDto: Avatar, Họ tên, MSSV, Khoa, Uy tín, Verdict)
    end

    Note over SCN,HUB: BƯỚC 2 - Người soát vé đối chiếu sinh viên & bấm Xác nhận Cho Qua Cổng
    SCN->>API: POST /api/checkins/confirm-scan { eventId: E, ticketCodeOrStudentCode, checkType: CheckIn }
    API->>PG: Kiểm tra quyền Scanner, tài khoản SV active, vé đúng sự kiện E, khung giờ hợp lệ
    API->>PG: INSERT check_ins (CheckInTime, Method = TicketQrScan, VerifiedByUserId = scannerId)
    opt Event.RequireCheckOut == false (hoặc đã đủ cả Check-in & Check-out)
        API->>PG: UPDATE registrations SET Status = Attended
        API->>PG: Thưởng +5 ReputationScore (nếu < 100) + INSERT reputation_logs + Notification
    end
    API->>PG: COMMIT
    API->>HUB: Broadcast AttendanceUpdated tới group event-{E}
    HUB-->>SCN: Cập nhật realtime bộ đếm cổng & lịch sử vừa soát vé
    API-->>SCN: HTTP 200 OK (Xác nhận qua cổng thành công)
```

---

## 6. Sơ đồ 6 (Sequence Diagram): Kênh 2 — Quét QR động 30s + GPS Haversine Phố Xốm + Device Fingerprint + SignalR

Song song với Kênh 1 tại cổng soát vé, sinh viên trong hội trường có thể dùng điện thoại tự quét **Mã QR Động xoay vòng 30 giây (HMAC-SHA256)** do **Chủ nhiệm Sự kiện (`EventManager`)** chiếu trên màn hình lớn, đi qua **4 lớp phòng vệ** tại Backend (`QrSecurityService`, kiểm tra độ chính xác GPS `<= 250m`, `GpsDistanceCalculator` tại tọa độ Trường ĐH Đại Nam Số 1 Phố Xốm `20.94711, 105.75925`, và khóa `DeviceFingerprintHash` chống quét hộ).

```mermaid
sequenceDiagram
    autonumber
    participant SCR as "Màn chiếu Chủ nhiệm SK (EventManager)"
    participant MOB as "Điện thoại SV (CheckInPage)"
    participant API as "CheckInsController & CheckInService"
    participant SEC as "QrSecurity & GpsHaversine"
    participant PG as "PostgreSQL 16"
    participant HUB as "SignalR EventRealtimeHub"

    Note over SCR,HUB: Thiết lập màn chiếu QR động 30 giây & kết nối kênh Real-time
    SCR->>HUB: WebSocket Connect /hubs/realtime -> JoinEventGroup(eventId)
    SCR->>API: GET /api/events/{id}/dynamic-qr?checkType=CheckIn
    API->>SEC: GenerateDynamicQrToken(eventId, HmacSecretKey, CheckIn, UtcNow)
    SEC-->>API: Token = "{id}|{W}|CheckIn|{HMAC}" & expiresInSeconds
    API-->>SCR: Hiển thị QR lớn + vòng đếm ngược SVG cam 30 giây

    Note over MOB,API: Sinh viên mở Camera (html5-qrcode), lấy GPS & DeviceFingerprintHash
    MOB->>MOB: navigator.geolocation (lat, lng, accuracyMeters) + tính DeviceFingerprintHash
    MOB->>MOB: Quét mã QR trên màn chiếu hội trường
    MOB->>API: POST /api/checkins/scan-dynamic { qrToken, lat, lng, accuracyMeters, deviceFingerprintHash }

    API->>PG: Nạp Event (HmacSecretKey, tọa độ Phố Xốm, CheckInRadiusMeters)
    PG-->>API: Thông tin Event

    API->>SEC: Lớp 1 - ValidateDynamicQrToken (Window W hoặc W-1 + FixedTimeEquals)
    alt Mã QR quá hạn (> 60s) hoặc sai chữ ký HMAC
        API->>PG: INSERT suspicious_check_in_logs (InvalidQr)
        API-->>MOB: HTTP 409 Conflict (INVALID_DYNAMIC_QR)
    else Mã QR hợp lệ
        API->>SEC: Lớp 2 - Kiểm tra accuracyMeters <= 250m & Haversine (R = 6,371,000m)
        alt Độ chính xác GPS quá thấp (> 250m) hoặc khoảng cách > CheckInRadiusMeters
            API->>PG: INSERT suspicious_check_in_logs (LowGpsAccuracy / OutOfGpsRadius, distanceMeters)
            API-->>MOB: HTTP 403 Forbidden (GPS_ACCURACY_TOO_LOW / OUT_OF_GPS_RADIUS)
        else Trong bán kính khuôn viên Đại học Đại Nam
            API->>PG: Lớp 3 - Kiểm tra DeviceFingerprintHash đã dùng cho StudentId khác trong cùng Event?
            alt Phát hiện cùng 1 thiết bị quét hộ nhiều MSSV
                API->>PG: INSERT suspicious_check_in_logs (DeviceSharedAttempt)
                API->>HUB: Push SuspiciousAlert tới Chủ nhiệm sự kiện
                HUB-->>SCR: Hiển thị cảnh báo nghi vấn quét hộ trên màn hình giám sát
                API-->>MOB: HTTP 403 Forbidden (DEVICE_ALREADY_USED_FOR_EVENT)
            else Thiết bị hợp lệ & Vé Confirmed trong khung giờ mở cổng
                API->>PG: INSERT check_ins (CheckInTime, GPS, DeviceFingerprintHash, DynamicQr)
                opt Event.RequireCheckOut == false
                    API->>PG: UPDATE registrations SET Status = Attended
                    API->>PG: Cộng thưởng uy tín (+5 nếu < 100) + INSERT reputation_logs + Notification
                end
                API->>PG: COMMIT
                API->>HUB: Broadcast AttendanceUpdated tới group event-{id}
                HUB-->>SCR: Tự động tăng bộ đếm Đã Check-in + hiện tên SV vừa quét
                API-->>MOB: HTTP 200 OK (Check-in thành công + hiển thị khoảng cách mét)
            end
        end
    end
```

---

## 7. Sơ đồ 7 (Sequence Diagram): Tác vụ nền Hangfire xử lý No-Show, Sổ cái Uy tín & Luồng Khiếu nại 72h

Sơ đồ kết nối hai nửa của vòng đời trách nhiệm sinh viên: **(Phần 1)** Tác vụ nền `NoShowProcessorJob` chạy tự động mỗi 30 phút phát hiện sinh viên vắng mặt không phép (`-15` điểm) hoặc trốn Check-out (`-10` điểm), ghi sổ cái `reputation_logs`, khóa đăng ký 14 ngày nếu điểm `< 55` và chuyển sự kiện sang `Completed`; **(Phần 2)** Sinh viên nộp minh chứng bất khả kháng (`AbsenceAppeal`) trong hạn **72 giờ** để **Chủ nhiệm Sự kiện (`EventManager`)** phụ trách sự kiện đó hoặc **`Admin` Phòng CTSV** xét duyệt chuyển `NoShow → Excused`, hoàn đúng số điểm đã trừ và tự động gỡ khóa tài khoản.

```mermaid
sequenceDiagram
    autonumber
    participant HF as "Hangfire Worker (NoShowProcessorJob)"
    participant PG as "PostgreSQL 16 (public & hangfire)"
    participant SV as "Sinh viên (Bị phạt No-Show)"
    participant API as "AppealsController & AbsenceAppealService"
    participant REV as "EventManager (chính chủ) / Admin CTSV"

    Note over HF,PG: PHẦN 1 - Tác vụ định kỳ mỗi 30 phút (Cron */30 * * * *)
    HF->>PG: SELECT Registrations WHERE Status = Confirmed AND Event.EndTime + ân hạn < UtcNow
    PG-->>HF: Danh sách vé chưa hoàn thành Check-in/Check-out (ví dụ SV X có ReputationScore = 65)

    loop Với từng bản ghi vi phạm trong danh sách
        HF->>HF: Cập nhật Registration.Status = NoShow (Không đến: -15; Thiếu Check-out: -10)
        HF->>HF: scoreBefore = 65 -> scoreAfter = Max(0, 65 - 15) = 50
        HF->>HF: Vì 50 < 55 -> Đặt LockedUntil = UtcNow + 14 ngày
        HF->>PG: INSERT reputation_logs (Delta = -15, 65 -> 50, NoShowPenalty)
        HF->>PG: INSERT notifications (Cảnh báo No-Show & hướng dẫn nộp giải trình trong 72h)
    end
    HF->>PG: UPDATE Events SET Status = Completed & COMMIT

    Note over SV,REV: PHẦN 2 - Sinh viên nộp minh chứng vắng mặt có phép (trong hạn 72 giờ)
    SV->>API: POST /api/appeals (registrationId, reason, file minh chứng JPEG/PNG/PDF <= 5MB)
    API->>API: Kiểm tra Magic Bytes tệp minh chứng
    API->>PG: Kiểm tra Status == NoShow, hạn <= 72 giờ sau EndTime, chưa có đơn trùng
    API->>PG: INSERT absence_appeals (Status = Pending, EvidenceUrl) & COMMIT
    API-->>SV: HTTP 201 Created (Đã tiếp nhận đơn giải trình)

    Note over REV,PG: PHẦN 3 - Chủ nhiệm Sự kiện (chính chủ) hoặc Admin CTSV xét duyệt hoàn điểm
    REV->>API: GET /api/appeals?status=Pending
    API-->>REV: Danh sách đơn thuộc phạm vi phụ trách kèm minh chứng
    REV->>API: PATCH /api/appeals/{appealId}/review { decision: Approved, reviewNote }

    API->>PG: BEGIN TRANSACTION & Kiểm tra quyền EventManager (ManagerUserId == actorId) hoặc Admin
    alt Phê duyệt (Approved)
        API->>PG: UPDATE absence_appeals SET Status = Approved, ReviewedByUserId = actorId
        API->>PG: UPDATE registrations SET Status = Excused (Không cộng ĐRL)
        API->>API: Hoàn đúng số điểm đã trừ (scoreBefore = 50 -> scoreAfter = 65)
        API->>API: Vì 65 >= 55 -> Tự động gỡ khóa LockedUntil = NULL
        API->>PG: UPDATE users SET ReputationScore = 65, LockedUntil = NULL
        API->>PG: INSERT reputation_logs (Delta = +15, 50 -> 65, AppealApprovedRefund)
        API->>PG: INSERT notifications (Đã duyệt giải trình, hoàn điểm & mở khóa đăng ký)
    else Từ chối (Rejected)
        API->>PG: UPDATE absence_appeals SET Status = Rejected, ReviewNote = lý do
        API->>PG: INSERT notifications (Minh chứng chưa hợp lệ, giữ nguyên NoShow)
    end
    API->>PG: COMMIT
    API-->>REV: HTTP 200 OK (Xử lý giải trình thành công)
```

---

## 8. Sơ đồ 8 (Sequence Diagram): Khảo sát mở khóa Hangfire QuestPDF & Xác thực công khai `/verify/:code`

Sơ đồ minh họa kiến trúc xử lý bất đồng bộ giúp API nộp khảo sát (hỗ trợ chế độ Ẩn danh `isAnonymous`) phản hồi tức thì (`< 200ms`) trong khi đẩy việc render tài liệu PDF A4 ngang + ảnh QR sang Hangfire Worker, kèm cơ chế tự động fallback nếu sinh viên bấm tải ngay lập tức, và luồng xác thực công khai không cần đăng nhập cho bên thứ ba.

```mermaid
sequenceDiagram
    autonumber
    participant SV as "Sinh viên (FeedbackModal)"
    participant API as "CertificatesController & CertificateService"
    participant PG as "PostgreSQL 16"
    participant HF as "Hangfire (CertificateGenerationJob)"
    participant PDF as "QuestPDF + QRCoder + Storage"
    participant EMP as "Nhà tuyển dụng / Phòng CTSV (Public Verify)"

    Note over SV,API: BƯỚC 1 - Sinh viên gửi khảo sát sau khi sự kiện kết thúc
    SV->>API: POST /api/events/{eventId}/feedback { rating, comment, isAnonymous, surveyAnswers }
    API->>PG: Kiểm tra Registration.Status == Attended & UtcNow >= Event.EndTime & chưa Feedback
    PG-->>API: Hợp lệ
    API->>PG: INSERT feedbacks (SurveyAnswers lưu kiểu jsonb, IsAnonymous)
    API->>API: Sinh VerificationCode = DNU-CERT-2026-A9F3E10B2C
    API->>PG: INSERT certificates (VerificationCode, PdfUrl = rỗng, IssuedAt) + Notification
    API->>PG: COMMIT
    API->>HF: EnqueueCertificateGeneration(registrationId) -> Ghi hàng đợi schema hangfire
    API-->>SV: HTTP 201 Created (< 200ms - Mở khóa Chứng nhận thành công)

    Note over HF,PDF: BƯỚC 2 - Hangfire chạy nền render PDF A4 ngang chuẩn thương hiệu DNU
    HF->>PG: Nạp chi tiết Certificate, Student, Faculty, Event (Khoa phụ trách & Chủ nhiệm)
    HF->>PDF: Tạo ảnh QR (ECCLevel.Q) chứa URL /verify/DNU-CERT-2026-A9F3E10B2C
    HF->>PDF: QuestPDF render layout A4 Landscape & lưu file /uploads/certificates/{code}.pdf
    PDF-->>HF: Trả relativeUrl
    HF->>PG: UPDATE certificates SET PdfUrl = relativeUrl

    Note over SV,PDF: BƯỚC 3 - Sinh viên tải PDF Chứng nhận (Có chống IDOR & Fallback)
    SV->>API: GET /api/certificates/{certId}/download (Bearer JWT)
    API->>PG: Nạp Certificate & kiểm tra cert.Registration.StudentId == currentUserId
    alt File PDF đã sẵn sàng trên đĩa (Cache Hit)
        API->>PDF: Đọc byte[] từ PdfUrl
        PDF-->>API: Trả nội dung PDF
    else Hangfire chưa render xong (Fallback On-Demand)
        API->>PDF: Gọi trực tiếp QuestPdfCertificateService.GenerateAndSaveAsync
        PDF-->>API: Trả relativeUrl + byte[]
        API->>PG: Cập nhật PdfUrl
    end
    API-->>SV: HTTP 200 OK (application/pdf - Certificate_DNU-CERT-2026-A9F3E10B2C.pdf)

    Note over EMP,PG: BƯỚC 4 - Bên thứ ba quét mã QR trên PDF xác thực công khai
    EMP->>API: GET /api/public/certificates/verify/DNU-CERT-2026-A9F3E10B2C (AllowAnonymous)
    API->>PG: SELECT certificates WHERE VerificationCode = code (Dùng UX_certificates_verification_code)
    alt Tìm thấy bản ghi hợp lệ
        PG-->>API: Thông tin SV, MSSV, Tên sự kiện, Khoa/Đơn vị, Ngày cấp
        API-->>EMP: HTTP 200 OK { isValid: true, ... } -> Hiển thị huy hiệu CHỨNG NHẬN HỢP LỆ
    else Mã giả mạo hoặc không tồn tại
        PG-->>API: NULL
        API-->>EMP: HTTP 404 Not Found (CERTIFICATE_INVALID) -> Hiển thị cảnh báo không hợp lệ
    end
```

---

## 9. Sơ đồ 9 (Sequence Diagram): Phân công Chủ nhiệm/Soát vé, Kiểm duyệt trùng lịch, Tăng sức chứa & Hủy sự kiện hàng loạt

Sơ đồ thứ 9 hoàn thiện bức tranh quản trị vòng đời sự kiện theo mô hình 4 Vai trò của Đại học Đại Nam, làm nổi bật 4 luồng cốt lõi trong `EventService`: (1) Admin phân công/thay đổi `ManagerUserId` & gán danh sách `TicketScanner` (`EventScannerAssignment`); (2) Phát hiện xung đột địa điểm & khung giờ khi Admin phê duyệt kèm thông báo tới sinh viên theo dõi Khoa (`faculty_followers`); (3) Tự động đôn sinh viên từ danh sách chờ khi tăng `MaxCapacity`; (4) Hủy sự kiện hàng loạt trong một giao dịch nguyên tử bảo toàn 100% điểm uy tín sinh viên.

```mermaid
sequenceDiagram
    autonumber
    participant MGR as "Chủ nhiệm Sự kiện (EventManager)"
    participant ADM as "Phòng CTSV (Admin)"
    participant SVC as "EventService"
    participant WLP as "WaitlistPromotionService"
    participant PG as "PostgreSQL 16"
    participant SMTP as "MailKitEmailService"

    Note over ADM,PG: LUỒNG A - Admin phê duyệt đề xuất, kiểm tra trùng lịch & phân công Soát vé
    ADM->>SVC: PATCH /api/events/{id}/approve
    SVC->>PG: SELECT Event & FindApprovedConflictsAsync(LocationName, StartTime, EndTime)
    PG-->>SVC: Danh sách sự kiện Approved bị trùng hội trường + khung giờ (nếu có)
    SVC->>PG: UPDATE events SET Status = Approved
    SVC->>PG: INSERT event_approval_logs (Action = Approved, Note = cảnh báo trùng lịch)
    SVC->>PG: INSERT notifications gửi EventManager + sinh viên theo dõi Khoa (faculty_followers)
    SVC->>PG: COMMIT
    SVC-->>ADM: HTTP 200 OK { EventDetailDto, ScheduleConflictWarnings }

    MGR->>SVC: PUT /api/events/{id}/scanners { scannerUserIds: [scanner01, scanner02] }
    SVC->>SVC: EnsureCanManageEventAsync (Event.ManagerUserId == actorId hoặc Admin)
    SVC->>PG: Đồng bộ bảng event_scanner_assignments + INSERT notifications gửi từng TicketScanner
    SVC-->>MGR: HTTP 200 OK (Cập nhật đội ngũ Người Soát Vé thành công)

    Note over MGR,SMTP: LUỒNG B - Tăng MaxCapacity (100 -> 120) -> Tự động đôn 20 SV Waitlist
    MGR->>SVC: PUT /api/events/{id} (MaxCapacity = 120, giữ nguyên trường trọng yếu)
    SVC->>PG: BEGIN TX & SELECT * FROM events WHERE Id = id FOR UPDATE
    SVC->>SVC: EnsureCanManageEventAsync (Chống IDOR) & kiểm tra 120 >= RegisteredCount
    SVC->>PG: UPDATE events SET MaxCapacity = 120
    SVC->>WLP: PromoteEligibleAsync(ev) (Đôn tối đa 20 ứng viên FIFO đủ điều kiện)
    WLP->>PG: UPDATE registrations -> Confirmed + TicketCode DNU-... & INSERT notifications
    SVC->>PG: COMMIT
    SVC->>WLP: SendPromotionEmailsAsync (Gửi Email hàng loạt ngoài Transaction)
    WLP->>SMTP: Gửi Email báo có suất chính thức
    SVC-->>MGR: HTTP 200 OK (Cập nhật thành công & đã đôn Waitlist)

    Note over MGR,SMTP: LUỒNG C - Hủy sự kiện khẩn cấp hàng loạt (Bảo toàn điểm uy tín sinh viên)
    MGR->>SVC: POST /api/events/{id}/cancel { reason: "Thời tiết xấu, nhà trường tạm hoãn" }
    SVC->>PG: BEGIN TX & SELECT * FROM events WHERE Id = id FOR UPDATE
    SVC->>PG: UPDATE events SET Status = Cancelled, RegisteredCount = 0
    SVC->>PG: INSERT event_approval_logs (Action = Cancelled, Note = reason)
    SVC->>PG: SELECT tất cả vé Confirmed, Waitlisted của sự kiện
    loop Với từng sinh viên đã đăng ký
        SVC->>PG: UPDATE registration SET Status = Cancelled (KHÔNG trừ ReputationScore)
        SVC->>PG: INSERT notifications (Thông báo lý do hủy & khẳng định bảo toàn uy tín)
    end
    SVC->>PG: COMMIT
    loop Gửi Email thông báo ngoài Transaction
        SVC->>SMTP: Gửi Email thông báo hủy sự kiện tới từng sinh viên
    end
    SVC-->>MGR: HTTP 200 OK (Đã hủy sự kiện và thông báo toàn bộ sinh viên)
```
