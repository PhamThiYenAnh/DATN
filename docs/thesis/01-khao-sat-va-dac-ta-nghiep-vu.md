# TÀI LIỆU 01: KHẢO SÁT HIỆN TRẠNG, ĐẶT VẤN ĐỀ VÀ ĐẶC TẢ NGHIỆP VỤ HỆ THỐNG DNU UNIEVENT

**Tên đề tài:** Xây dựng Hệ thống Đăng ký & Quản lý Sự kiện và Điểm rèn luyện Sinh viên Trường Đại học Đại Nam (**DNU UniEvent — Mô hình 4 Vai trò Cấp Trường**)  
**Đơn vị ứng dụng:** Trường Đại học Đại Nam — Số 1 Phố Xốm, Phú Lãm, Hà Đông, Hà Nội  
**Phạm vi tài liệu:** Khảo sát nghiệp vụ thực tiễn, phân tích bài toán, so sánh đối chiếu giải pháp, đặc tả tác nhân (4 vai trò nghiệp vụ + Khách vãng lai + Hệ thống Hangfire), ma trận phân quyền (RBAC & Scope-based Permission Matrix) và các quy tắc nghiệp vụ cốt lõi.  
**Phiên bản tài liệu:** 2.0 (Đồng bộ 100% Mô hình 4 Vai trò Đại học Đại Nam)

---

## Mục lục
1. [Đặt vấn đề thực tiễn tại các trường Đại học Việt Nam](#1-đặt-vấn-đề-thực-tiễn-tại-các-trường-đại-học-việt-nam)
2. [Mục tiêu và Phạm vi giải pháp DNU UniEvent](#2-mục-tiêu-và-phạm-vi-giải-pháp-dnu-unievent)
3. [Bảng so sánh Hệ thống Truyền thống và Hệ thống DNU UniEvent (10 tiêu chí)](#3-bảng-so-sánh-hệ-thống-truyền-thống-và-hệ-thống-dnu-unievent-10-tiêu-chí)
4. [Phân tích chi tiết các Tác nhân (Actors)](#4-phân-tích-chi-tiết-các-tác-nhân-actors)
5. [Ma trận phân quyền chi tiết (RBAC & Scope-based Permission Matrix)](#5-ma-trận-phân-quyền-chi-tiết-rbac--scope-based-permission-matrix)
6. [Tổng hợp Quy tắc Nghiệp vụ Cốt lõi (Business Rules)](#6-tổng-hợp-quy-tắc-nghiệp-vụ-cốt-lõi-business-rules)
7. [Yêu cầu Phi chức năng (Non-Functional Requirements)](#7-yêu-cầu-phi-chức-năng-non-functional-requirements)

---

## 1. Đặt vấn đề thực tiễn tại các trường Đại học Việt Nam

Tại các cơ sở giáo dục đại học ở Việt Nam hiện nay — tiêu biểu như **Trường Đại học Đại Nam (DNU)** — hoạt động sinh viên bao gồm hội thảo chuyên đề công nghệ/AI, ngày hội việc làm (`DNU Job Fair`), đại nhạc hội chào tân sinh viên, hội nghị nghiên cứu khoa học, hội thao truyền thống (`DaiNam Games`), và các chương trình thiện nguyện cộng đồng (*Giọt hồng Đại Nam*, *Tấm bánh nghĩa tình*) không chỉ mang ý nghĩa rèn luyện kỹ năng mềm mà còn gắn trực tiếp với **Điểm rèn luyện (ĐRL)** theo **Thông tư số 16/2015/TT-BGDĐT** của Bộ Giáo dục và Đào tạo. Điểm rèn luyện là căn cứ bắt buộc để xét học bổng khuyến khích học tập, xét danh hiệu *"Sinh viên 5 tốt"*, ưu tiên ký túc xá và phân loại tốt nghiệp.

Mỗi học kỳ, một trường đại học quy mô lớn (10.000 – 25.000 sinh viên) tổ chức từ **150 đến hơn 400 sự kiện** ở cấp Trường (Phòng Công tác Sinh viên — CTSV, Đoàn Trường) và cấp Khoa/Viện chuyên môn (*Khoa Công nghệ Thông tin, Khoa Quản trị Kinh doanh, Khoa Y – Dược...*). Tuy nhiên, quy trình quản lý truyền thống kết hợp bài đăng mạng xã hội + Google Forms + Google Sheets + danh sách ký giấy làm phát sinh **4 nhóm bất cập nghiêm trọng**:

### 1.1. Bất cập trong khâu đăng ký: Vượt sức chứa (Overbooking) và lãng phí suất dự bị
- **Không kiểm soát đồng thời (Race Condition):** Các sự kiện lớn (hội thảo doanh nghiệp công nghệ, tọa đàm cộng ĐRL cao) thường hết chỗ chỉ trong vài phút sau khi mở cổng. Google Forms không hỗ trợ khóa sức chứa nguyên tử (atomic capacity limit), dẫn tới tình trạng **150 – 200 sinh viên đăng ký thành công cho hội trường 100 ghế**.
- **Không có hàng chờ tự động (Waitlist):** Khi sinh viên bận đột xuất muốn hủy chỗ, cán bộ phụ trách phải dò tìm thủ công trên bảng tính và nhắn tin riêng cho từng người dự bị, gây lãng phí ghế trống.
- **Trùng lịch tham gia và trùng địa điểm:** Sinh viên vô tình đăng ký hai sự kiện trùng khung giờ; hai Khoa/Đơn vị cùng xin sử dụng Hội trường Lớn Tòa GD1 cùng buổi sáng nhưng Phòng CTSV khó phát hiện xung đột tức thời khi duyệt hồ sơ giấy.

### 1.2. Hiện tượng "đăng ký ảo" giữ chỗ không đi (Ghost Registration / No-Show)
- Vì việc đăng ký hoàn toàn miễn phí và **không có cơ chế ràng buộc trách nhiệm**, tỷ lệ **vắng mặt không phép (No-Show) thường dao động từ 30% đến 50%**, gây lãng phí ngân sách hậu cần (tài liệu, teabreak, quà tặng doanh nghiệp) và tước suất của sinh viên thực sự muốn tham gia.
- Thiếu hệ thống đo lường uy tín hai chiều cũng như thiếu quy trình **giải trình vắng mặt có phép (`AbsenceAppeal`)** minh bạch cho các trường hợp bất khả kháng (ốm đau có giấy khám bệnh, trùng lịch thi đột xuất).

### 1.3. Gian lận điểm danh bằng giấy và mã QR tĩnh
- **Điểm danh giấy ký tên:** Gây ùn tắc kéo dài 20–40 phút tại cửa hội trường, dễ xảy ra tình trạng "ký hộ", mất nhiều giờ nhập liệu lại MSSV lên máy tính và sai lệch chính tả.
- **Mã QR tĩnh (Google Form QR):** Chỉ cần một sinh viên có mặt chụp ảnh QR hoặc sao chép link gửi vào nhóm chat Zalo/Messenger là hàng chục sinh viên ở nhà vẫn điểm danh thành công.
- **Điểm danh hộ trên cùng thiết bị & "Check-in xong bỏ về":** Sinh viên dùng một điện thoại đăng nhập lần lượt nhiều tài khoản để quét hộ, hoặc chỉ check-in đầu giờ rồi bỏ về ngay nhưng cuối kỳ vẫn hưởng đủ điểm rèn luyện.

### 1.4. Sai sót tổng hợp Điểm rèn luyện và cấp Chứng nhận thủ công
- **Tổng hợp ĐRL phân mảnh:** Cuối học kỳ, Phòng CTSV phải thu thập hàng trăm file Excel từ các Khoa/Phòng ban với định dạng cột khác nhau, ghép nối thủ công bằng `VLOOKUP` theo MSSV — chỉ một lỗi chính tả hoặc sai mã tiêu chí cũng làm mất điểm sinh viên.
- **Không tự động áp trần điểm theo tiêu chí (`MaxPoints`):** Quy chế ĐRL giới hạn trần điểm theo từng nhóm tiêu chí (`TC1..TC4`) trong mỗi Học kỳ (`Semester`). Sinh viên khó biết mình đang thiếu điểm ở tiêu chí nào để ưu tiên tham gia sự kiện phù hợp.
- **Chứng nhận dễ làm giả:** Chứng nhận bản cứng tốn chi phí in ấn; bản ảnh gửi qua email không có mã xác thực công khai nên nhà tuyển dụng/hội đồng xét học bổng không thể kiểm chứng thật/giả.

---

## 2. Mục tiêu và Phạm vi giải pháp DNU UniEvent

Hệ thống **DNU UniEvent** được thiết kế tinh gọn theo **Mô hình 4 Vai trò Cấp Trường Đại học** (`Admin`, `EventManager`, `TicketScanner`, `Student`), số hóa khép kín toàn bộ vòng đời sự kiện đại học:

```mermaid
flowchart LR
    subgraph OLD["Quy trình truyền thống (Rời rạc & Thủ công)"]
        O1["Đăng bài mạng xã hội\n+ Google Forms"] --> O2["Vỡ sức chứa /\nĐăng ký ảo 40%"]
        O2 --> O3["Ký giấy hoặc\nQR tĩnh chụp gửi nhóm"]
        O3 --> O4["Ghép Excel thủ công\ncuối kỳ dễ sai sót"]
    end

    subgraph NEW["Quy trình số hóa khép kín DNU UniEvent (4 Vai trò)"]
        N1["Admin phân công Chủ nhiệm SK\n& Người Soát Vé\nCảnh báo trùng địa điểm"] --> N2["Đăng ký khóa hàng\nFOR UPDATE + xmin\n& Smart Waitlist FIFO"]
        N2 --> N3["2 kênh điểm danh:\nTrạm Soát Vé QR (TicketScanner)\n+ QR động 30s & GPS Phố Xốm"]
        N3 --> N4["Hangfire xử lý No-Show\nSổ cái uy tín 2 chiều\n& Giải trình 72h"]
        N4 --> N5["Khảo sát JSONB\nPDF Chứng nhận QR\n& Xuất Excel ĐRL 2 Sheets"]
    end

    OLD -. "Chuyển đổi số toàn diện" .-> NEW
```

Các mục tiêu cốt lõi của hệ thống bao gồm:
1. **Phân vai rạch ròi theo mô hình quản trị đại học 4 vai trò:** `Admin` (Phòng CTSV) quản trị toàn trường và phân công `EventManager` (Chủ nhiệm Sự kiện); `EventManager` điều hành sự kiện phụ trách và bố trí `TicketScanner` (Người Soát Vé) trực tại cổng hội trường; `Student` (Sinh viên DNU) đăng ký tham dự thống nhất, minh bạch.
2. **Đảm bảo toàn vẹn dữ liệu tuyệt đối khi tải đồng thời cao:** Tuyệt đối không để `RegisteredCount > MaxCapacity` ngay cả khi 100+ sinh viên bấm đăng ký cùng một thời điểm.
3. **Tự động hóa cơ chế xếp hàng chờ thông minh (Smart Waitlist Promotion):** Đôn sinh viên kế tiếp theo thứ tự FIFO có kiểm tra trạng thái tài khoản, khóa uy tín và trùng khung giờ.
4. **Điểm danh 2 kênh song song & Chống gian lận 4 lớp:** (Kênh 1) Người Soát Vé (`TicketScanner`) quét mã QR vé điện tử đối chiếu thông tin SV (Read-Only `InspectTicket`) rồi xác nhận qua cổng (`ConfirmScan`); (Kênh 2) Sinh viên tự quét QR động 30 giây HMAC-SHA256 + GPS Haversine tại Số 1 Phố Xốm + Khóa `DeviceFingerprintHash` chống quét hộ + Check-in/Check-out 2 chiều.
5. **Tự động hóa minh bạch đầu ra:** Tính toán tiến độ ĐRL theo từng Học kỳ (`Semester`) và từng Tiêu chí có áp trần (`MaxPoints`), gợi ý sự kiện bù khuyết ĐRL, xuất Excel 2 Sheets chuẩn Phòng CTSV (`ClosedXML`), và cấp Chứng nhận PDF (`QuestPDF`) tích hợp QR xác thực công khai không cần đăng nhập.

---

## 3. Bảng so sánh Hệ thống Truyền thống và Hệ thống DNU UniEvent (10 tiêu chí)

| STT | Tiêu chí kỹ thuật & nghiệp vụ | Hệ thống Truyền thống (Google Forms / Excel / Ký giấy) | Hệ thống DNU UniEvent (Fullstack .NET 8 + React + PostgreSQL 16) | Giá trị cải thiện định lượng |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Kiểm soát sức chứa khi đăng ký đồng thời (Concurrency)** | Không có khóa giao dịch; thường xuyên xảy ra vượt chỗ (Overbooking). | Kết hợp **3 lớp bảo vệ**: `SELECT ... FOR UPDATE` (Pessimistic Lock), PostgreSQL `xmin` (Optimistic Token) và `CHECK ("RegisteredCount" <= "MaxCapacity")`. | **0% vượt chỗ** (kiểm chứng thực nghiệm 100 luồng tranh 10 suất trên PG16 thật). |
| **2** | **Quản lý danh sách chờ (Waitlist) & Hủy đăng ký** | Hủy qua tin nhắn thủ công; tự dò Excel tìm người thay thế; thường bỏ phí ghế trống. | Hủy trước 2 giờ tự động giảm suất và kích hoạt `WaitlistPromotionService` đôn FIFO thông minh (bỏ qua SV bị khóa hoặc trùng lịch) + gửi email & thông báo tức thì. | Giảm thời gian điều phối từ **vài giờ xuống < 1 giây**; lấp đầy ghế tối đa. |
| **3** | **Phân công Chủ nhiệm, Kiểm duyệt & Chống trùng lịch** | Duyệt hồ sơ giấy rời rạc; khó phát hiện hai Khoa đặt trùng hội trường; không rõ cá nhân chịu trách nhiệm chính. | Mỗi sự kiện gắn đúng 1 **Chủ nhiệm (`ManagerUserId`)**, quy trình `Draft → Pending → Approved/Rejected → Completed/Cancelled`, tự động cảnh báo trùng địa điểm + khung giờ và lưu vết `event_approval_logs`. | Phát hiện trùng lịch **100% tức thì** ngay khi duyệt; truy vết kiểm toán rõ người chịu trách nhiệm. |
| **4** | **Chống gian lận điểm danh chụp ảnh QR gửi nhóm chat** | QR tĩnh dẫn tới Google Form cố định; chụp ảnh gửi qua Zalo là cả nhóm điểm danh từ xa thành công. | **Mã QR động Stateless HMAC-SHA256** xoay vòng mỗi **30 giây** (chỉ chấp nhận cửa sổ `W` và `W-1`), so sánh chữ ký constant-time (`FixedTimeEquals`). | Triệt tiêu gian lận chia sẻ ảnh QR quá 30–60 giây; **không cần Redis**. |
| **5** | **Xác thực hiện diện vật lý tại khuôn viên trường (GPS + Device)** | Không kiểm tra vị trí; một điện thoại có thể đăng nhập nhiều tài khoản để điểm danh hộ. | Định vị **GPS Haversine** tại tọa độ Đại học Đại Nam (`20.94711, 105.75925`), chặn sai số `> 250m` + khóa `DeviceFingerprintHash` chống 1 máy quét hộ nhiều MSSV và ghi `suspicious_check_in_logs`. | Ngăn chặn điểm danh từ xa và phát hiện tức thời hành vi quét hộ. |
| **6** | **Kiểm soát thời lượng tham dự thực tế (Anti-Drop-out)** | Chỉ ký tên hoặc quét QR một lần đầu giờ; sinh viên dễ bỏ về sau 10 phút nhưng vẫn hưởng đủ ĐRL. | Hỗ trợ chế độ **Check-in & Check-out 2 chiều** (`RequireCheckOut = true`): chỉ cho Check-out khi đạt **≥ 50% thời lượng sự kiện** hoặc trong **30 phút cuối**, đóng cổng sau 60 phút kể từ `EndTime`. | Đảm bảo sinh viên thực sự tham dự nội dung chương trình trước khi ghi nhận `Attended`. |
| **7** | **Xử lý đăng ký ảo (No-Show) & Giải trình 72h công bằng** | Không có công cụ theo dõi lịch sử bùng kèo; sinh viên đăng ký ảo không chịu chế tài. | **Hangfire Recurring Job** (`NoShowProcessorJob`, chu kỳ 30 phút) tự động chuyển `NoShow`, trừ `-15` (vắng hẳn) / `-10` (thiếu Check-out), khóa 14 ngày nếu `< 55`; hỗ trợ **Giải trình 72h (`AbsenceAppeal`)** chuyển `Excused` & hoàn điểm. | Giảm tỷ lệ đăng ký ảo ước tính **60% – 75%**, đồng thời bảo vệ quyền lợi khi có lý do chính đáng. |
| **8** | **Vận hành Trạm Soát Vé chuyên biệt (`TicketScanner`)** | Giao tài khoản quản trị dùng chung cho người trực cổng → rủi ro lộ quyền sửa/xóa sự kiện. | Vai trò **`TicketScanner`** tách biệt, chỉ thao tác được trên các sự kiện được gán trong `event_scanner_assignments`; tách 2 bước **Kiểm tra vé chỉ đọc (`InspectTicket`)** và **Xác nhận qua cổng (`ConfirmScan`)**. | Tuân thủ tuyệt đối nguyên tắc **đặc quyền tối thiểu (Least Privilege)**; soát vé trực quan theo thời gian thực. |
| **9** | **Tổng hợp Điểm rèn luyện (ĐRL) theo Học kỳ & Xuất báo cáo** | Tổng hợp thủ công hàng trăm sheet Excel cuối kỳ; sinh viên không biết tiến độ theo từng tiêu chí. | Tự động cộng ĐRL khi `Attended`, áp trần `MaxPoints` theo từng tiêu chí & `Semester`, gợi ý sự kiện bù khuyết ĐRL; xuất **Excel 2 Sheets (`ClosedXML`)** chuẩn Phòng CTSV bằng 1 cú nhấp. | Giảm thời gian tổng hợp ĐRL cuối kỳ từ **1–2 tuần xuống < 2 giây**; sai số **0%**. |
| **10** | **Khảo sát chất lượng & Chứng nhận điện tử có xác thực** | Tỷ lệ sinh viên điền khảo sát rất thấp (< 15%); chứng nhận ảnh dễ bị làm giả. | Cơ chế **"Survey-to-Unlock"**: hoàn thành khảo sát (lưu `jsonb`, hỗ trợ ẩn danh `IsAnonymous`) mở khóa Hangfire sinh PDF (`QuestPDF`) nhúng mã QR xác thực công khai tại `/verify/{VerificationCode}`. | Tăng tỷ lệ phản hồi khảo sát lên **> 85%**; xác thực chứng nhận thật/giả trong **3 giây**. |

---

## 4. Phân tích chi tiết các Tác nhân (Actors)

Hệ thống DNU UniEvent xoay quanh **4 Vai trò Nghiệp vụ Cấp Trường** (`UserRole`: `Admin`, `EventManager`, `TicketScanner`, `Student`), kết hợp với **Khách vãng lai (Xác thực chứng nhận công khai)** và **Hệ thống Tác vụ nền (Hangfire.PostgreSql)**.

### 4.1. Sơ đồ ngữ cảnh tác nhân (System Context Diagram)

```mermaid
flowchart TD
    GUEST["Khách / Nhà tuyển dụng\n(AllowAnonymous)"]
    ADMIN["1. Quản trị viên Nhà trường\n(Admin — Phòng CTSV)"]
    MANAGER["2. Chủ nhiệm Sự kiện\n(EventManager — Cán bộ / GV)"]
    SCANNER["3. Người Soát Vé\n(TicketScanner — Tổ Soát vé)"]
    STUDENT["4. Sinh viên Đại học Đại Nam\n(Student)"]
    SCHEDULER["Hệ thống Tác vụ nền\n(Hangfire.PostgreSql)"]

    SYS[["HỆ THỐNG DNU UNIEVENT\n(.NET 8 Clean Architecture + SignalR + PostgreSQL 16)"]]

    SMTP["Dịch vụ Email\n(SMTP / MailKit)"]
    MOBILE["Thiết bị di động\n(Camera QR + GPS Phố Xốm + Fingerprint)"]

    GUEST -->|"Xác thực Chứng nhận QR\n(/verify/:code), Đăng nhập"| SYS
    ADMIN -->|"Quản trị toàn trường, Duyệt SK,\nPhân công Chủ nhiệm & Soát vé,\nMaster Data, Import SV, Xuất ĐRL"| SYS
    MANAGER -->|"Đề xuất/Quản lý SK phụ trách,\nGán Người Soát Vé, Chiếu QR 30s,\nDuyệt giải trình, Xuất ĐRL SK"| SYS
    SCANNER -->|"Quét QR vé kiểm tra thông tin SV,\nXác nhận Check-in / Check-out\ntại cổng hội trường"| SYS
    STUDENT -->|"Khám phá SK, Theo dõi Khoa,\nĐăng ký/Waitlist, Quét QR+GPS,\nKhảo sát, Tải PDF, Giải trình 72h"| SYS
    SCHEDULER -->|"Nhắc lịch 24h/1h, Xử lý No-Show,\nSinh PDF Chứng nhận bất đồng bộ"| SYS

    MOBILE -. "Camera & GPS" .-> STUDENT
    MOBILE -. "Camera Trạm Soát Vé" .-> SCANNER
    SYS -->|"Email nhắc lịch, Waitlist,\nHủy sự kiện"| SMTP
```

### 4.2. Đặc tả chi tiết 4 Vai trò Nghiệp vụ Cốt lõi & 2 Tác nhân Phụ trợ

#### 1. Quản trị viên Nhà trường — Phòng Công tác Sinh viên (`Admin` — `UserRole.Admin = 1`)
- **Định danh hệ thống:** Tài khoản quản trị cao nhất (ví dụ: `admin@dainam.edu.vn`), quyền truy cập toàn bộ cổng `/admin/*` và Hangfire Dashboard.
- **Nhiệm vụ nghiệp vụ:**
  - Khởi tạo sự kiện cấp Trường/Khoa, **phân công hoặc chuyển giao đúng 1 `EventManager` (`ManagerUserId`)** phụ trách mỗi sự kiện và gán đội ngũ `TicketScanner`.
  - **Kiểm duyệt đề xuất sự kiện (`Pending`):** Xem chi tiết đề xuất của các Chủ nhiệm Sự kiện, kiểm tra cảnh báo trùng địa điểm & khung giờ (`FindApprovedConflictsAsync`), thực hiện Phê duyệt (`Approve`) hoặc Từ chối kèm lý do (`Reject`).
  - **Xét duyệt giải trình vắng mặt (`AbsenceAppeal`):** Xem minh chứng sinh viên nộp trong hạn 72h, duyệt hoàn điểm uy tín (`NoShow → Excused`) & gỡ khóa tài khoản hoặc từ chối.
  - **Quản trị Học kỳ & Chốt sổ ĐRL:** Quản lý danh mục `Semester`, khóa sổ học kỳ (`IsLocked = true`), xuất báo cáo Excel 2 Sheets tổng hợp ĐRL toàn trường (`ExportAllDrlExcelAsync`).
  - **Quản trị Master Data & Người dùng:** CRUD danh mục **Khoa / Đơn vị (`Faculty`)**, Tiêu chí ĐRL (`DrlCategory`), tài khoản đủ 4 vai trò và **Import danh sách sinh viên hàng loạt từ Excel `.xlsx`**.

#### 2. Chủ nhiệm Sự kiện (`EventManager` — `UserRole.EventManager = 2`)
- **Định danh hệ thống:** Giảng viên/Cán bộ trực thuộc Khoa/Đơn vị (ví dụ: `manager.cntt@dainam.edu.vn`, `manager.ctsv@dainam.edu.vn`). Mọi thao tác đều qua kiểm tra `EventOwnershipHelper.EnsureCanManageEventAsync` (`Event.ManagerUserId == actorUserId`) để chặn tuyệt đối IDOR sang sự kiện của Chủ nhiệm khác.
- **Nhiệm vụ nghiệp vụ:**
  - Quản lý trọn vẹn các sự kiện được Admin phân công (`ManagerUserId == chính mình`) hoặc tạo đề xuất sự kiện mới (`Draft` / `Pending`) trình Admin phê duyệt.
  - **Phân công Người Soát Vé (`PUT /api/events/{id}/scanners`):** Chọn/gỡ danh sách `TicketScanner` trực tại cổng hội trường cho sự kiện mình phụ trách.
  - Vận hành điểm danh tại hội trường: mở màn chiếu **Live Dynamic QR 30 giây** kết nối SignalR, giám sát tiến độ tham dự và cảnh báo gian lận `suspicious_check_in_logs`.
  - Xét duyệt đơn giải trình vắng mặt (`AbsenceAppeal`) thuộc các sự kiện mình phụ trách.
  - Xem Dashboard phân tích hiệu quả sự kiện của mình (`/manager`), thống kê khảo sát (ẩn danh nếu SV bật `IsAnonymous`) và xuất báo cáo Excel ĐRL theo sự kiện.

#### 3. Người Soát Vé (`TicketScanner` — `UserRole.TicketScanner = 3`)
- **Định danh hệ thống:** Nhân sự Tổ Kiểm soát Vé (ví dụ: `scanner01@dainam.edu.vn` / `NV202601`, `scanner02@dainam.edu.vn` / `NV202602`). Chỉ được thao tác trên những sự kiện có bản ghi phân công hợp lệ trong bảng **`event_scanner_assignments`**; mọi nỗ lực gọi API lên sự kiện chưa được gán đều bị chặn `403 FORBIDDEN_SCANNER_EVENT`.
- **Nhiệm vụ nghiệp vụ:**
  - Xem danh sách các sự kiện được phân công trực (`/scanner/events`).
  - Vận hành **Trạm Soát Vé QR (`/scanner`)** với hai thao tác chuẩn hóa:
    1. **Kiểm tra vé chỉ đọc (`GET /api/checkins/inspect-ticket`):** Quét mã QR vé (`DNU-...`) hoặc nhập MSSV để hiển thị Thẻ Đối Chiếu Sinh Viên cỡ lớn (Avatar, Họ tên, MSSV, Khoa, Điểm uy tín, Trạng thái vé, cảnh báo đỏ nếu đưa nhầm vé của sự kiện khác) mà **không tự ghi nhận điểm danh**.
    2. **Xác nhận qua cổng (`POST /api/checkins/confirm-scan`):** Xác nhận Check-in hoặc Check-out sau khi đối chiếu thực tế, lưu vết `VerifiedByUserId` và đẩy SignalR cập nhật màn chiếu hội trường theo thời gian thực.

#### 4. Sinh viên Trường Đại học Đại Nam (`Student` — `UserRole.Student = 4`)
- **Định danh hệ thống:** Tài khoản gắn `StudentCode` duy nhất (ví dụ: `1671020001`), thuộc một Khoa (`FacultyId`), sở hữu điểm uy tín `ReputationScore` (`0..100`, mặc định `100`) và trạng thái khóa tạm thời `LockedUntil`.
- **Nhiệm vụ nghiệp vụ:**
  - Khám phá sự kiện cấp Trường/Khoa, theo dõi Khoa/Đơn vị yêu thích (`faculty_followers`), nhận **gợi ý sự kiện bù khuyết ĐRL** theo tiêu chí còn thiếu trong Học kỳ hiện tại.
  - Đăng ký tham dự thống nhất nhận vé QR (`DNU-yyMMdd-XXXXXXXXXX`) hoặc tự động vào danh sách chờ (`Waitlisted`); hủy vé trước 2 giờ không bị trừ uy tín.
  - Xuất trình vé QR tại cổng cho `TicketScanner` hoặc tự quét QR động 30s + GPS tại khuôn viên Số 1 Phố Xốm.
  - Nộp **Đơn giải trình vắng mặt (`AbsenceAppeal`)** kèm minh chứng trong vòng **72 giờ** nếu bị `NoShow` do lý do bất khả kháng.
  - Gửi khảo sát chất lượng sau sự kiện (hỗ trợ ẩn danh) để mở khóa **Chứng nhận điện tử PDF (`DNU-CERT-...`)**, theo dõi ĐRL Học kỳ và Sổ cái uy tín cá nhân.

#### 5. Khách vãng lai (`Guest` — `[AllowAnonymous]`) & Hệ thống Tác vụ nền (`Hangfire.PostgreSql`)
- **Khách vãng lai / Nhà tuyển dụng:** Truy cập trang đăng nhập `/login` (Login-First), đăng ký tài khoản sinh viên mới `/register`, hoặc tra cứu xác thực công khai chứng nhận điện tử tại `/verify/{VerificationCode}` không cần đăng nhập.
- **Hệ thống Tác vụ nền (`Hangfire.PostgreSql` — lưu trên schema `hangfire` của PostgreSQL 16):** Thực thi 3 nhóm job tự động: `EventReminderJob` (nhắc lịch 24h & 1h, mỗi 15 phút), `NoShowProcessorJob` (chốt `NoShow`, trừ `-15`/`-10` điểm uy tín, khóa 14 ngày nếu `< 55` & đóng sự kiện `Completed`, mỗi 30 phút), và `CertificateGenerationJob` (render QuestPDF + QRCoder bất đồng bộ ngay khi SV nộp khảo sát).

---

## 5. Ma trận phân quyền chi tiết (RBAC & Scope-based Permission Matrix)

**Quy ước ký hiệu:**
- `✓` : Toàn quyền cấp hệ thống (Global Access).
- `✓ (S)` : **Self-scoped** — Chỉ thao tác trên dữ liệu của chính bản thân.
- `✓ (M)` : **Manager-scoped** — Chỉ thao tác trên sự kiện có `Event.ManagerUserId == actorUserId`.
- `✓ (A)` : **Assigned-Scanner-scoped** — Chỉ thao tác trên sự kiện được gán trong `event_scanner_assignments`.
- `✓ (P)` : **Public-only** — Chỉ xem dữ liệu đã công khai (`Approved` / `Completed`, ẩn trường nội bộ).
- `✗` : Không có quyền (`401` / `403` từ Backend; `RoleGuard` trên Frontend).

| Nhóm chức năng | Mã hành động / Endpoint tiêu biểu | Khách (Guest) | Sinh viên (Student) | Người Soát Vé (TicketScanner) | Chủ nhiệm SK (EventManager) | Admin CTSV (Admin) | Hangfire (System) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Xác thực & Hồ sơ** | Đăng nhập, Đăng ký SV, Làm mới JWT, Đăng xuất (`/api/auth/*`) | ✓ | ✓ (S) | ✓ (S) | ✓ (S) | ✓ (S) | ✗ |
| | Xem hồ sơ, điểm uy tín & lịch sử `reputation_logs` cá nhân | ✗ | ✓ (S) | ✓ (S) | ✓ (S) | ✓ | ✗ |
| **2. Khám phá & Gợi ý** | Xem danh sách/chi tiết sự kiện công khai (`GET /api/events`) | ✓ (P) | ✓ (P) | ✓ (P) | ✓ (P+M) | ✓ | ✗ |
| | Theo dõi / Bỏ theo dõi Khoa (`faculty_followers`) & Gợi ý bù ĐRL | ✗ | ✓ (S) | ✗ | ✗ | ✗ | ✗ |
| **3. Vòng đời & Phân công** | Tạo sự kiện cấp Trường & Chỉ định/Đổi Chủ nhiệm (`ManagerUserId`) | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| | Đề xuất sự kiện (`Draft`/`Pending`), Sửa, Gửi duyệt, Hủy sự kiện | ✗ | ✗ | ✗ | ✓ (M) | ✓ | ✗ |
| | Phê duyệt (`approve`), Từ chối (`reject`), Xem hàng đợi `pending` | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| | Phân công / Gỡ danh sách Người Soát Vé (`PUT /events/{id}/scanners`) | ✗ | ✗ | ✗ | ✓ (M) | ✓ | ✗ |
| **4. Đăng ký & Hàng chờ** | Đăng ký tham dự & Hủy vé trước 2h (`POST/DELETE /events/{id}/register`) | ✗ | ✓ (S) | ✗ | ✗ | ✗ | ✗ |
| | Xem danh sách vé & mã QR cá nhân (`GET /api/registrations/my`) | ✗ | ✓ (S) | ✗ | ✗ | ✗ | ✗ |
| | Xem danh sách đăng ký của sự kiện (`GET /events/{id}/registrations`) | ✗ | ✗ | ✗ | ✓ (M) | ✓ | ✗ |
| | Tự động đôn Waitlist FIFO & gửi Email thông báo | ✗ | ✗ | ✗ | *(Khi tăng chỗ)* | *(Khi tăng chỗ)* | ✓ |
| **5. Điểm danh 2 kênh** | Chiếu mã QR động 30s (`GET /events/{id}/dynamic-qr`) & nhận SignalR | ✗ | ✗ | ✗ | ✓ (M) | ✓ | ✗ |
| | Tự quét QR động + GPS + Fingerprint (`POST /checkins/scan-dynamic`) | ✗ | ✓ (S) | ✗ | ✗ | ✗ | ✗ |
| | Kiểm tra vé chỉ đọc (`GET /checkins/inspect-ticket`) & Xác nhận (`POST /checkins/confirm-scan`) | ✗ | ✗ | ✓ (A) | ✓ (M) | ✓ | ✗ |
| | Xem tiến độ điểm danh (`GET /events/{id}/attendance`) | ✗ | ✗ | ✓ (A) | ✓ (M) | ✓ | ✗ |
| | Xem cảnh báo gian lận (`GET /events/{id}/suspicious-checkins`) | ✗ | ✗ | ✗ | ✓ (M) | ✓ | ✗ |
| **6. Uy tín & Giải trình** | Quét sự kiện kết thúc, chốt `NoShow`, trừ `-15`/`-10` & khóa 14 ngày | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ |
| | Nộp đơn giải trình vắng mặt trong hạn 72h (`POST /api/appeals`) | ✗ | ✓ (S) | ✗ | ✗ | ✗ | ✗ |
| | Xét duyệt / Từ chối giải trình (`PATCH /api/appeals/{id}/review`) | ✗ | ✗ | ✗ | ✓ (M) | ✓ | ✗ |
| **7. Khảo sát & Chứng nhận** | Gửi khảo sát chất lượng (JSONB, ẩn danh) mở khóa Chứng nhận | ✗ | ✓ (S) | ✗ | ✗ | ✗ | ✗ |
| | Render file PDF Chứng nhận + nhúng mã QR xác thực | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ |
| | Tải Chứng nhận PDF (`GET /api/certificates/{id}/download`) | ✗ | ✓ (S) | ✗ | ✓ (M) | ✓ | ✗ |
| | Xác thực công khai Chứng nhận (`GET /api/public/certificates/verify/{code}`) | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| **8. Học kỳ & Điểm rèn luyện** | Xem tiến độ ĐRL cá nhân theo Học kỳ (`GET /api/drl/my-summary`) | ✗ | ✓ (S) | ✗ | ✗ | ✗ | ✗ |
| | Xuất Excel ĐRL của sự kiện (`GET /api/events/{id}/export-drl`) | ✗ | ✗ | ✗ | ✓ (M) | ✓ | ✗ |
| | Quản lý Học kỳ (`Semester`), Khóa sổ kỳ & Xuất Excel ĐRL toàn trường 2 Sheets | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| **9. Master Data & Import** | Xem danh mục Khoa, Học kỳ, Tiêu chí ĐRL | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| | CRUD Khoa, Học kỳ, Tiêu chí ĐRL, Quản lý người dùng & Import SV `.xlsx` | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| **10. Thống kê & Giám sát** | Xem Dashboard Chủ nhiệm (`/api/dashboard/manager`) | ✗ | ✗ | ✗ | ✓ (M) | ✓ | ✗ |
| | Xem Admin Dashboard toàn trường & Hangfire Dashboard | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |

### Nguyên tắc bảo vệ phân quyền hai lớp (Defense-in-Depth Authorization)
1. **Lớp giao diện (Frontend `RoleGuard`):** Định tuyến Login-First (`/login`), tách rõ 4 cổng `/admin/*`, `/manager/*`, `/scanner/*`, `/events` & `/student/*`, chặn điều hướng chéo vai trò.
2. **Lớp API & Nghiệp vụ (Backend Enforcement):** Mọi endpoint được bảo vệ bởi JWT Bearer Validation + `[Authorize(Roles = ...)]`, kết hợp kiểm tra **Resource Ownership** (`EventOwnershipHelper` theo `ManagerUserId` và `EventScannerAssignment`) ở tầng `Application`, triệt tiêu hoàn toàn lỗ hổng **BOLA/IDOR (OWASP API1:2023)**.

---

## 6. Tổng hợp Quy tắc Nghiệp vụ Cốt lõi (Business Rules)

| Mã quy tắc | Nhóm nghiệp vụ | Nội dung quy tắc chuẩn hóa |
| :--- | :--- | :--- |
| **BR-01** | Thời gian & Hậu duyệt sự kiện | Mọi sự kiện phải thỏa `StartTime > CreatedAt`, `EndTime > StartTime`, và `RegistrationDeadline <= StartTime`. Nếu sự kiện đã `Approved` bị `EventManager` sửa trường trọng yếu (`StartTime`, `EndTime`, `LocationName`, `DrlPoints`, `DrlCategoryId`, `RequireCheckOut`), trạng thái tự động quay về `Pending` để `Admin` phê duyệt lại. |
| **BR-02** | Chống Overbooking | Tại mọi thời điểm, `0 <= RegisteredCount <= MaxCapacity`. Quy tắc được bảo đảm ở cả 3 tầng: Domain Method (`IncrementRegisteredCount`), Transaction Lock (`FOR UPDATE` + `xmin`), và PostgreSQL `CHECK` Constraint. |
| **BR-03** | Chống đăng ký trùng & trùng giờ | Mỗi sinh viên chỉ được có tối đa **1 lượt đăng ký đang hoạt động (`Status <> 'Cancelled'`)** cho cùng một sự kiện (Filtered Unique Index `UX_registrations_event_student_active`), và không được đăng ký sự kiện có khung giờ chồng lấn với một sự kiện khác đang ở trạng thái `Confirmed`. |
| **BR-04** | Chính sách hủy vé | Sinh viên chỉ được hủy đăng ký trước thời điểm `StartTime` tối thiểu **2 giờ** (`MinimumCancelLeadTime = 2h`). Hủy trong hạn không bị trừ điểm uy tín và lập tức kích hoạt đôn Waitlist. Nếu Nhà trường/Chủ nhiệm hủy sự kiện, toàn bộ vé được hủy tự động và **không trừ điểm uy tín**. |
| **BR-05** | Đôn hàng chờ thông minh | Khi phát sinh suất trống (do sinh viên hủy hoặc tăng `MaxCapacity`), hệ thống duyệt danh sách `Waitlisted` theo thứ tự FIFO (`RegisteredAt ASC, Id ASC`), tự động **bỏ qua** sinh viên đang bị khóa/vô hiệu hóa hoặc đã có sự kiện `Confirmed` trùng giờ. |
| **BR-06** | Cửa sổ điểm danh Check-in | Cổng Check-in mở trước `StartTime` **60 phút**. Sinh viên tự quét QR động được phép đến `EndTime`; Trạm Soát Vé (`TicketScanner` / `EventManager` / `Admin`) được ân hạn thêm **30 phút sau `EndTime`** để xử lý sự cố kỹ thuật. |
| **BR-07** | Kiểm soát thời lượng Check-out | Với sự kiện bật `RequireCheckOut = true`, sinh viên phải Check-in trước, sau đó chỉ được Check-out khi đã tham dự **≥ 50% thời lượng sự kiện** (tính từ `max(CheckInTime, StartTime)`) **HOẶC** đang ở trong **30 phút cuối** trước `EndTime`. Cổng Check-out đóng sau `EndTime + 60 phút`. |
| **BR-08** | Xác thực QR động & GPS Phố Xốm | Mã QR động định dạng `{EventId:N}\|{TimeWindow}\|{CheckType}\|{HMAC}` có chu kỳ **30 giây**, chỉ hợp lệ ở cửa sổ `W` hoặc `W-1`. Khoảng cách Haversine giữa sinh viên và tọa độ sự kiện tại Đại học Đại Nam (`20.94711, 105.75925`) phải `<= CheckInRadiusMeters` và sai số GPS `accuracyMeters <= 250m`. |
| **BR-09** | Chống điểm danh hộ thiết bị | Mỗi yêu cầu quét QR động gửi kèm `DeviceFingerprintHash`. Nếu cùng một thiết bị thực hiện quét cho từ **2 tài khoản sinh viên khác nhau trong cùng một sự kiện**, hệ thống chặn (`403 DEVICE_ALREADY_USED_FOR_EVENT`) và ghi nhật ký `suspicious_check_in_logs` để Chủ nhiệm sự kiện kiểm tra. |
| **BR-10** | Sổ cái Điểm uy tín 2 chiều | Mọi tài khoản khởi điểm **100 điểm** (`0..100`). Vắng hẳn không phép (`NoShow`) trừ **`-15` điểm**; đã Check-in nhưng trốn Check-out trừ **`-10` điểm**; nếu điểm giảm xuống **`< 55`**, tài khoản bị khóa đăng ký **14 ngày** (`LockedUntil`). Hoàn thành tham dự (`Attended`) được cộng phục hồi **`+5` điểm** (tối đa 100). Mọi biến động ghi vào sổ cái bất biến `reputation_logs`. |
| **BR-11** | Giải trình vắng mặt có phép (72h) | Sinh viên bị `NoShow` có quyền nộp 01 đơn `AbsenceAppeal` kèm minh chứng trong vòng **72 giờ** kể từ khi sự kiện kết thúc. Khi `EventManager` (chính chủ) hoặc `Admin` duyệt `Approved`: trạng thái vé chuyển `NoShow → Excused`, hoàn đúng số điểm uy tín đã trừ vào `reputation_logs`, và tự động gỡ `LockedUntil` nếu điểm sau hoàn đạt `>= 55`. |
| **BR-12** | Tính Điểm rèn luyện & Áp trần | Chỉ lượt đăng ký đạt trạng thái `Attended` mới được cộng ĐRL (`Event.DrlPoints`). Tổng điểm mỗi tiêu chí trong một `Semester` được áp trần `min(sum_raw, DrlCategory.MaxPoints)`. Khi `Semester.IsLocked = true`, số liệu ĐRL kỳ đó được khóa bất biến để quyết toán. |
| **BR-13** | Mở khóa Chứng nhận điện tử | Sinh viên chỉ được gửi khảo sát khi đạt `Attended` và thời điểm hiện tại `>= Event.EndTime` (mỗi đăng ký chỉ gửi 1 lần). Hoàn tất khảo sát tự động tạo `Certificate` với mã duy nhất `DNU-CERT-YYYY-XXXXXXXXXX` và đẩy tác vụ render PDF vào Hangfire. Nếu `IsAnonymous = true`, báo cáo khảo sát ẩn hoàn toàn danh tính sinh viên. |
| **BR-14** | An toàn tệp tải lên | Ảnh poster sự kiện và minh chứng giải trình bắt buộc kiểm tra giới hạn dung lượng (≤ 5MB), phần mở rộng hợp lệ và **xác thực Magic Bytes nhị phân** (`ImageSignatureValidator`: JPEG, PNG, WEBP, PDF) để chống tải lên mã độc giả mạo đuôi file. |

---

## 7. Yêu cầu Phi chức năng (Non-Functional Requirements)

| Nhóm yêu cầu | Chỉ tiêu kỹ thuật cụ thể | Cách thức đáp ứng trong DNU UniEvent |
| :--- | :--- | :--- |
| **Hiệu năng (Performance)** | API đọc/ghi chuẩn phản hồi mượt; luồng nộp khảo sát không bị nghẽn do sinh PDF; quét QR chịu tải cao điểm đầu giờ hội trường. | Tách tác vụ nặng (PDF QuestPDF, Email MailKit, No-Show) sang **Hangfire**; đánh chỉ mục B-Tree và Filtered Index; dùng `AsNoTracking()` cho truy vấn chỉ đọc; kiểm chứng QR động hoàn toàn **Stateless** (`O(1)` CPU). |
| **Tính đồng thời (Concurrency)** | Chịu tải đồng thời 100+ sinh viên tranh suất đăng ký và 300+ sinh viên quét QR mà không deadlock hay vượt chỗ. | `SELECT ... FOR UPDATE` trên 1 bản ghi duy nhất (`events.Id`) giữ khóa cực ngắn, kết hợp `xmin` Optimistic Token và cơ chế retry tối đa 3 lần khi xảy ra `CONCURRENCY_CONFLICT`. |
| **Bảo mật (Security)** | Tuân thủ OWASP Top 10 & OWASP API Security: chống SQL Injection, XSS, IDOR, Brute-force, Replay Attack, đánh cắp Refresh Token. | EF Core Parameterized Query; BCrypt băm mật khẩu; JWT ngắn hạn + Refresh Token Rotation kèm **Reuse Detection** (phát hiện replay thu hồi toàn bộ họ token); HMAC-SHA256 `FixedTimeEquals` chống Timing Attack; `GlobalExceptionMiddleware` ẩn stack trace nội bộ. |
| **Tính tương thích di động (Mobile-First)** | Sinh viên và Người Soát Vé thao tác mượt trên trình duyệt Safari (iOS) và Chrome (Android) không cần cài đặt ứng dụng Native. | Giao diện Tailwind CSS Responsive (đã kiểm chứng Mobile `390x844` không tràn ngang); tích hợp `html5-qrcode` truy cập Camera sau và Web Geolocation API; hỗ trợ đồng bộ cả **Light Mode** & **Dark Mode** chuẩn nhận diện cam `#F36F21` Đại học Đại Nam. |
| **Khả năng bảo trì & mở rộng (Maintainability)** | Dễ dàng nâng cấp hạ tầng (AWS S3/MinIO, Redis backplane) mà không sửa logic nghiệp vụ cốt lõi. | Tuân thủ nghiêm ngặt **Clean Architecture** với kiểm thử kiến trúc tự động (`ArchitectureTests.cs`); đóng gói toàn bộ hệ thống bằng **Docker Compose**. |
