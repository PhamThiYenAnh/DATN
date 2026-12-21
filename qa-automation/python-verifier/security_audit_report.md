# Báo cáo Kiểm thử Bảo mật Tự động 4 Vai trò (DNU UniEvent Security Audit)

> **Thời điểm thực hiện (UTC):** `2026-12-21 05:09:24 UTC`  
> **Hệ thống đích:** `http://localhost:5055`  
> **Tổng hợp Test Case:** **7/7 PASS** (62/62 assertions đạt)

## 1. Bảng tổng hợp kết quả theo nhóm kiểm thử

| Mã TC | Nhóm bảo mật | Nội dung kiểm thử | Assertions | Kết quả |
| :---: | :--- | :--- | :---: | :---: |
| `SEC-01` | Authentication & 4-Role RBAC | Chặn không có Token (401), JWT giả mạo & Leo thang đặc quyền 4 Vai trò (403) | 24/24 | **PASS** |
| `SEC-02` | Per-EventManager Isolation (BOLA / IDOR) | Chặn tấn công IDOR ngang quyền giữa Chủ nhiệm Sự kiện 1 (CNTT) và Chủ nhiệm Sự kiện 2 (CTSV) | 10/10 | **PASS** |
| `SEC-03` | TicketScanner Authorization & Verification | Kiểm soát cô lập Người Soát Vé (TicketScanner) & Tính chất Chỉ đọc của InspectTicket | 7/7 | **PASS** |
| `SEC-04` | Information Disclosure & Visibility Control | Chặn Anonymous, Sinh viên & Người Soát Vé xem sự kiện Draft / Pending / Rejected | 8/8 | **PASS** |
| `SEC-05` | Dynamic QR Cryptographic Integrity & GPS Spoofing | Chặn QR động giả mạo HMAC, hết hạn 30s, sai số GPS > 250m & ngoài bán kính Phố Xốm | 5/5 | **PASS** |
| `SEC-06` | Anti-Proxy Device Binding | Chặn điểm danh hộ dùng chung thiết bị (deviceFingerprintHash) & lưu SuspiciousCheckInLog | 3/3 | **PASS** |
| `SEC-07` | Session & Token Lifecycle Security | Kiểm tra Refresh Token Rotation, Phát hiện Replay đánh cắp & Thu hồi Logout | 5/5 | **PASS** |

## 2. Chi tiết từng điểm kiểm tra (Assertions)

### SEC-01: Chặn không có Token (401), JWT giả mạo & Leo thang đặc quyền 4 Vai trò (403)

| Điểm kiểm tra | Kỳ vọng | Thực tế | Kết quả |
| :--- | :--- | :--- | :---: |
| Anonymous GET /api/auth/me | `HTTP 401` | `HTTP 401` | **PASS** |
| Anonymous GET /api/events/pending | `HTTP 401` | `HTTP 401` | **PASS** |
| Anonymous GET /api/dashboard/admin | `HTTP 401` | `HTTP 401` | **PASS** |
| Anonymous GET /api/dashboard/manager | `HTTP 401` | `HTTP 401` | **PASS** |
| Anonymous GET /api/registrations/my | `HTTP 401` | `HTTP 401` | **PASS** |
| Forged JWT signature GET /api/auth/me | `HTTP 401` | `HTTP 401` | **PASS** |
| Student GET /api/events/pending | `HTTP 403` | `HTTP 403` | **PASS** |
| Student GET /api/events/my-events | `HTTP 403` | `HTTP 403` | **PASS** |
| Student GET /api/events/scanner-assigned | `HTTP 403` | `HTTP 403` | **PASS** |
| Student GET /api/dashboard/admin | `HTTP 403` | `HTTP 403` | **PASS** |
| Student GET /api/dashboard/manager | `HTTP 403` | `HTTP 403` | **PASS** |
| Student GET /api/drl/export-all | `HTTP 403` | `HTTP 403` | **PASS** |
| Student GET /api/admin/users | `HTTP 403` | `HTTP 403` | **PASS** |
| TicketScanner GET /api/events/pending | `HTTP 403` | `HTTP 403` | **PASS** |
| TicketScanner GET /api/events/my-events | `HTTP 403` | `HTTP 403` | **PASS** |
| TicketScanner GET /api/dashboard/admin | `HTTP 403` | `HTTP 403` | **PASS** |
| TicketScanner GET /api/dashboard/manager | `HTTP 403` | `HTTP 403` | **PASS** |
| TicketScanner GET /api/drl/export-all | `HTTP 403` | `HTTP 403` | **PASS** |
| TicketScanner GET /api/admin/users | `HTTP 403` | `HTTP 403` | **PASS** |
| EventManager GET /api/events/pending (Admin-only) | `HTTP 403` | `HTTP 403` | **PASS** |
| EventManager GET /api/events/assignable-managers (Admin-only) | `HTTP 403` | `HTTP 403` | **PASS** |
| EventManager GET /api/dashboard/admin (Admin-only) | `HTTP 403` | `HTTP 403` | **PASS** |
| EventManager GET /api/drl/export-all (Admin-only) | `HTTP 403` | `HTTP 403` | **PASS** |
| EventManager GET /api/admin/users (Admin-only) | `HTTP 403` | `HTTP 403` | **PASS** |

### SEC-02: Chặn tấn công IDOR ngang quyền giữa Chủ nhiệm Sự kiện 1 (CNTT) và Chủ nhiệm Sự kiện 2 (CTSV)

| Điểm kiểm tra | Kỳ vọng | Thực tế | Kết quả |
| :--- | :--- | :--- | :---: |
| Manager 1 -> GET /api/events/c04f123e-7c67-450b-b100-ca5e1790347a/registrations (Manager 2 event) | `HTTP 403 (FORBIDDEN_EVENT)` | `HTTP 403 (FORBIDDEN_EVENT)` | **PASS** |
| Manager 1 -> GET /api/events/c04f123e-7c67-450b-b100-ca5e1790347a/dynamic-qr (Manager 2 event) | `HTTP 403 (FORBIDDEN_EVENT)` | `HTTP 403 (FORBIDDEN_EVENT)` | **PASS** |
| Manager 1 -> GET /api/events/c04f123e-7c67-450b-b100-ca5e1790347a/attendance (Manager 2 event) | `HTTP 403 (FORBIDDEN_EVENT)` | `HTTP 403 (FORBIDDEN_EVENT)` | **PASS** |
| Manager 1 -> GET /api/events/c04f123e-7c67-450b-b100-ca5e1790347a/export-drl (Manager 2 event) | `HTTP 403 (FORBIDDEN_EVENT)` | `HTTP 403 (FORBIDDEN_EVENT)` | **PASS** |
| Manager 1 -> GET /api/events/c04f123e-7c67-450b-b100-ca5e1790347a/feedbacks (Manager 2 event) | `HTTP 403 (FORBIDDEN_EVENT)` | `HTTP 403 (FORBIDDEN_EVENT)` | **PASS** |
| Manager 1 -> GET /api/events/c04f123e-7c67-450b-b100-ca5e1790347a/suspicious-checkins (Manager 2 event) | `HTTP 403 (FORBIDDEN_EVENT)` | `HTTP 403 (FORBIDDEN_EVENT)` | **PASS** |
| Manager 1 -> PUT /api/events/c04f123e-7c67-450b-b100-ca5e1790347a/scanners (Manager 2 event) | `HTTP 403 (FORBIDDEN_EVENT)` | `HTTP 403 (FORBIDDEN_EVENT)` | **PASS** |
| Manager 1 -> PUT /api/events/c04f123e-7c67-450b-b100-ca5e1790347a (Manager 2 event) | `HTTP 403 (FORBIDDEN_EVENT)` | `HTTP 403 (FORBIDDEN_EVENT)` | **PASS** |
| Manager 1 -> POST /api/events/c04f123e-7c67-450b-b100-ca5e1790347a/cancel (Manager 2 event) | `HTTP 403 (FORBIDDEN_EVENT)` | `HTTP 403 (FORBIDDEN_EVENT)` | **PASS** |
| Sanity: Manager 2 truy cập danh sách đăng ký sự kiện mình phụ trách | `HTTP 200` | `HTTP 200` | **PASS** |

### SEC-03: Kiểm soát cô lập Người Soát Vé (TicketScanner) & Tính chất Chỉ đọc của InspectTicket

| Điểm kiểm tra | Kỳ vọng | Thực tế | Kết quả |
| :--- | :--- | :--- | :---: |
| Scanner 1 (được gán) inspect vé hợp lệ Event A | `HTTP 200 (EligibleForCheckIn, match=true)` | `HTTP 200 (EligibleForCheckIn, match=True)` | **PASS** |
| InspectTicket không tự ý ghi bản ghi CheckIn vào PostgreSQL | `completedCount=0, checkedInOnlyCount=0` | `completed=0, checkedInOnly=0` | **PASS** |
| Scanner 1 phát hiện vé sai sự kiện (vé Event B đưa vào cổng Event A) | `isAssignedEventMatch=false, canConfirmCheckIn=false` | `match=False, canConfirm=False` | **PASS** |
| Scanner 2 (chưa gán) inspect-ticket Event A | `HTTP 403 (FORBIDDEN_SCANNER_EVENT)` | `HTTP 403 (FORBIDDEN_SCANNER_EVENT)` | **PASS** |
| Scanner 2 (chưa gán) confirm-scan Event A | `HTTP 403 (FORBIDDEN_SCANNER_EVENT)` | `HTTP 403 (FORBIDDEN_SCANNER_EVENT)` | **PASS** |
| Scanner 2 (chưa gán) GET attendance Event A | `HTTP 403 (FORBIDDEN_SCANNER_EVENT)` | `HTTP 403 (FORBIDDEN_SCANNER_EVENT)` | **PASS** |
| Scanner 1 (được gán) xác nhận Check-in thành công cho SV | `HTTP 200 (Attended)` | `HTTP 200 (Attended)` | **PASS** |

### SEC-04: Chặn Anonymous, Sinh viên & Người Soát Vé xem sự kiện Draft / Pending / Rejected

| Điểm kiểm tra | Kỳ vọng | Thực tế | Kết quả |
| :--- | :--- | :--- | :---: |
| Anonymous GET Draft detail | `HTTP 404/403` | `HTTP 404 (EVENT_NOT_FOUND)` | **PASS** |
| Anonymous GET Pending detail | `HTTP 404/403` | `HTTP 404 (EVENT_NOT_FOUND)` | **PASS** |
| Student GET Pending detail | `HTTP 404/403` | `HTTP 404 (EVENT_NOT_FOUND)` | **PASS** |
| Student GET Rejected detail | `HTTP 404/403` | `HTTP 404 (EVENT_NOT_FOUND)` | **PASS** |
| TicketScanner GET Pending detail | `HTTP 404/403` | `HTTP 404 (EVENT_NOT_FOUND)` | **PASS** |
| Student GET /api/events?status=Draft | `HTTP 200, items=[]` | `HTTP 200, count=0` | **PASS** |
| Student GET /api/events?status=Pending | `HTTP 200, items=[]` | `HTTP 200, count=0` | **PASS** |
| Student GET /api/events?status=Rejected | `HTTP 200, items=[]` | `HTTP 200, count=0` | **PASS** |

### SEC-05: Chặn QR động giả mạo HMAC, hết hạn 30s, sai số GPS > 250m & ngoài bán kính Phố Xốm

| Điểm kiểm tra | Kỳ vọng | Thực tế | Kết quả |
| :--- | :--- | :--- | :---: |
| Chữ ký HMAC bị sửa 1 ký tự | `HTTP 409 (INVALID_DYNAMIC_QR)` | `HTTP 409 (INVALID_DYNAMIC_QR)` | **PASS** |
| Replay mã QR động quá cửa sổ 30 giây | `HTTP 409 (INVALID_DYNAMIC_QR)` | `HTTP 409 (INVALID_DYNAMIC_QR)` | **PASS** |
| GPS độ chính xác thấp (±420m > 250m) | `HTTP 403 (GPS_ACCURACY_TOO_LOW)` | `HTTP 403 (GPS_ACCURACY_TOO_LOW)` | **PASS** |
| GPS ngoài bán kính Phố Xốm (Ba La ~880m > 150m) | `HTTP 403 (OUT_OF_GPS_RADIUS)` | `HTTP 403 (OUT_OF_GPS_RADIUS)` | **PASS** |
| Không gửi tọa độ GPS khi sự kiện yêu cầu | `HTTP 400 (VALIDATION_ERROR)` | `HTTP 400 (VALIDATION_ERROR)` | **PASS** |

### SEC-06: Chặn điểm danh hộ dùng chung thiết bị (deviceFingerprintHash) & lưu SuspiciousCheckInLog

| Điểm kiểm tra | Kỳ vọng | Thực tế | Kết quả |
| :--- | :--- | :--- | :---: |
| SV 1 (1679AFC3ACC) điểm danh hợp lệ tại Phố Xốm với deviceFingerprintHash | `HTTP 200 (OK)` | `HTTP 200 (OK)` | **PASS** |
| SV 2 (1679BFC3ACC) mượn cùng thiết bị điểm danh hộ cùng sự kiện | `HTTP 403 (DEVICE_ALREADY_USED_FOR_EVENT)` | `HTTP 403 (DEVICE_ALREADY_USED_FOR_EVENT)` | **PASS** |
| Lưu bền vững SuspiciousCheckInLog (LowGpsAccuracy, OutOfGpsRadius, DeviceSharedAttempt) | `3 loại cảnh báo trong DB` | `HTTP 200, types=['DeviceSharedAttempt', 'LowGpsAccuracy', 'OutOfGpsRadius']` | **PASS** |

### SEC-07: Kiểm tra Refresh Token Rotation, Phát hiện Replay đánh cắp & Thu hồi Logout

| Điểm kiểm tra | Kỳ vọng | Thực tế | Kết quả |
| :--- | :--- | :--- | :---: |
| Refresh lần 1 xoay vòng cấp rt2 != rt1 | `HTTP 200, rotated=true` | `HTTP 200, rotated=True` | **PASS** |
| Replay rt1 đã xoay vòng bị từ chối 401 | `HTTP 401 (INVALID_REFRESH_TOKEN)` | `HTTP 401 (INVALID_REFRESH_TOKEN)` | **PASS** |
| Reuse Detection tự thu hồi luôn rt2 sau khi phát hiện replay rt1 | `HTTP 401 (INVALID_REFRESH_TOKEN)` | `HTTP 401 (INVALID_REFRESH_TOKEN)` | **PASS** |
| POST /api/auth/logout thu hồi rt3 | `HTTP 200` | `HTTP 200` | **PASS** |
| Dùng lại rt3 sau khi Logout bị chặn 401 | `HTTP 401 (INVALID_REFRESH_TOKEN)` | `HTTP 401 (INVALID_REFRESH_TOKEN)` | **PASS** |
