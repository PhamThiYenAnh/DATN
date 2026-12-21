# DNU UniEvent — Hệ thống Kiểm thử Tự động, Chịu tải Đồng thời & Kiểm toán An ninh (`qa-automation`)

Thư mục độc lập chứa trọn bộ công cụ kiểm chứng thực nghiệm cho **Hệ thống Đăng ký & Quản lý Sự kiện Sinh viên Trường Đại học Đại Nam (DNU UniEvent — Mô hình 4 Vai trò Cấp Trường)**, phục vụ trực tiếp Chương 6 **"Kiểm thử & Đánh giá Thực nghiệm"** trong Báo cáo Đồ án Tốt nghiệp (ĐATN).

> Toàn bộ mã nguồn kiểm thử nằm tách biệt hoàn toàn tại `d:\DATN\qa-automation\`, không can thiệp vào mã nguồn ứng dụng trong `d:\DATN\student-event-system\`.

---

## 1. Cấu trúc bộ công cụ kiểm thử

```text
qa-automation/
├── python-verifier/
│   ├── run_concurrency_benchmark.py      # Stress test 100 luồng đăng ký đồng thời + FIFO Waitlist trên PG16 thật
│   ├── run_security_audit_tests.py       # 7 kịch bản kiểm thử an ninh 4 vai trò (RBAC, IDOR, TicketScanner, GPS, Reuse)
│   └── run_binary_artifacts_audit.py     # Kiểm định thực tế file nhị phân: Excel ĐRL 2 Sheets, Import Excel, QuestPDF + Verify
├── k6/
│   ├── k6-registration-spike.js          # Spike test 200 VUs mở cổng đăng ký sự kiện hot
│   └── k6-hall-checkin-burst.js          # Burst test 150 SV quét QR động + GPS trong 30 giây tại Phố Xốm
├── postman/
│   ├── UniEvent.postman_collection.json          # Collection v2.1 gồm 10 phân hệ (66 requests + Test Scripts)
│   └── UniEvent.local.postman_environment.json   # Biến môi trường local 4 vai trò DNU tự động lưu token & IDs
├── e2e-playwright/
│   ├── package.json                      # Dự án Playwright TypeScript độc lập
│   ├── tsconfig.json
│   ├── playwright.config.ts              # Cấu hình Mobile iPhone 13 + Geolocation DNU (20.94711, 105.75925)
│   └── tests/
│       ├── helpers/api-helper.ts
│       ├── auth-and-redirect.spec.ts
│       ├── event-approval-and-lifecycle.spec.ts
│       └── registration-checkin-certificate.spec.ts
└── README.md
```

---

## 2. Chuẩn bị môi trường trước khi chạy kiểm thử

Khởi chạy toàn bộ hệ thống DNU UniEvent (PostgreSQL 16, ASP.NET Core 8 API, React Frontend, Nginx Reverse Proxy) bằng Docker Compose tại thư mục `student-event-system`:

```powershell
cd d:\DATN\student-event-system
docker compose up --build -d
```

Xác nhận API đã sẵn sàng (trả về `"status": "Healthy"`):

```powershell
Invoke-RestMethod -Uri "http://localhost:5000/api/health"
```

### Tài khoản Seed 4 Vai trò Trường Đại học Đại Nam (Development)

| Vai trò (`UserRole`) | Email / Mã định danh | Mật khẩu | Phạm vi nghiệp vụ |
| :--- | :--- | :--- | :--- |
| **Admin** (Phòng CTSV) | `admin@dainam.edu.vn` | `Admin@123` | Quản trị toàn trường, phân công Chủ nhiệm SK, phê duyệt & xuất ĐRL |
| **EventManager 1** (Khoa CNTT) | `manager.cntt@dainam.edu.vn` | `Manager@123` | Chủ nhiệm sự kiện được phân công, chiếu QR 30s, gán Người soát vé |
| **EventManager 2** (Phòng CTSV) | `manager.ctsv@dainam.edu.vn` | `Manager@123` | Chủ nhiệm sự kiện cấp Trường / CTSV |
| **TicketScanner 1** (Soát vé) | `scanner01@dainam.edu.vn` / `NV202601` | `Scanner@123` | Kiểm tra vé QR & xác nhận Check-in/Check-out các sự kiện được giao |
| **TicketScanner 2** (Soát vé) | `scanner02@dainam.edu.vn` / `NV202602` | `Scanner@123` | Được giao riêng sự kiện Khoa CNTT (dùng kiểm chứng cô lập phân quyền) |
| **Student 1** (Sinh viên) | `sv01@dainam.edu.vn` / `1671020001` | `Student@123` | Trần Hoàng Anh — Khoa CNTT |
| **Student 2** (Sinh viên) | `sv02@dainam.edu.vn` / `1671020002` | `Student@123` | Nguyễn Mai Phương — Khoa QTKD |

- **Tọa độ GPS Cơ sở chính Trường Đại học Đại Nam (Số 1 Phố Xốm, Phú Lãm, Hà Đông, Hà Nội):** `Latitude = 20.94711`, `Longitude = 105.75925`, bán kính GPS mặc định = `150m`.

---

## 3. Chạy Bộ Kiểm chứng Thực nghiệm Python (`python-verifier/`)

### 3.1. Benchmark Chịu tải Đồng thời & Đôn hàng chờ FIFO

Mô phỏng **100 luồng sinh viên** kích hoạt đồng thời tại đúng 1 thời điểm bằng `threading.Barrier` vào sự kiện `maxCapacity = 10`, sau đó hủy đồng thời **3 vé `Confirmed`** để kiểm chứng đôn chính xác **3 sinh viên đầu tiên trong `Waitlist` (FIFO)**:

```powershell
cd d:\DATN\qa-automation\python-verifier
python run_concurrency_benchmark.py --base-url http://localhost:5000 --capacity 10 --threads 100 --cancel-count 3
```

Báo cáo Markdown tự động xuất ra tại: `benchmark_results_report.md`.

### 3.2. Bộ Kiểm thử An ninh 4 Vai trò (7 Kịch bản)

1. `SEC-01`: Chặn không token (`401`), JWT giả mạo (`401`) và leo thang đặc quyền giữa 4 vai trò (`Student`, `TicketScanner`, `EventManager` -> `403`).
2. `SEC-02`: Chặn IDOR ngang quyền giữa `EventManager 1` (Khoa CNTT) và `EventManager 2` (Phòng CTSV) -> `403 FORBIDDEN_EVENT`.
3. `SEC-03`: Cô lập quyền `TicketScanner` — `InspectTicket` là thao tác chỉ đọc (không tạo bản ghi `CheckIn`), `ConfirmScan` thành công trên sự kiện được giao và bị chặn `403` trên sự kiện không được giao.
4. `SEC-04`: Chặn Anonymous & Student xem sự kiện `Draft` / `Pending` / `Rejected`.
5. `SEC-05`: Chặn giả mạo chữ ký HMAC QR động (`INVALID_DYNAMIC_QR`) và vị trí GPS ngoài bán kính Haversine Phố Xốm (`OUT_OF_GPS_RADIUS`).
6. `SEC-06`: Chặn mượn chung 1 thiết bị (`deviceFingerprintHash`) quét hộ sinh viên thứ 2 trong cùng sự kiện (`DEVICE_ALREADY_USED_FOR_EVENT`).
7. `SEC-07`: Kiểm tra Refresh Token Rotation, Replay Reuse Detection (thu hồi toàn bộ họ token khi phát hiện replay) và Logout revocation (`401 INVALID_REFRESH_TOKEN`).

```powershell
python run_security_audit_tests.py --base-url http://localhost:5000
```

### 3.3. Kiểm định File Nhị phân Thật (Excel ĐRL 2 Sheets, Import Excel, QuestPDF & Public Verify)

```powershell
python run_binary_artifacts_audit.py --base-url http://localhost:5000
```

---

## 4. Kiểm thử Hiệu năng Cao với Grafana k6

```powershell
cd d:\DATN\qa-automation\k6
k6 run -e BASE_URL=http://localhost:5000 -e MAX_CAPACITY=50 -e TOTAL_VUS=200 k6-registration-spike.js
k6 run -e BASE_URL=http://localhost:5000 -e TOTAL_STUDENTS=150 k6-hall-checkin-burst.js
```

---

## 5. Bộ Postman Collection v2.1 (10 Phân hệ — 4 Vai trò)

Import `postman/UniEvent.postman_collection.json` và `postman/UniEvent.local.postman_environment.json` vào Postman, chọn Environment `UniEvent — Local Environment (DNU 4-Role)` và bấm **Run collection**.

---

## 6. Bộ Kiểm thử E2E Đầu-Cuối với Playwright

```powershell
cd d:\DATN\qa-automation\e2e-playwright
npm install
npx playwright install chromium
npm run typecheck
npm test
```

Mặc định Playwright trỏ vào Frontend `http://localhost:5173` và API `http://localhost:5000` với GPS giả lập ngay tại **Trường Đại học Đại Nam — Số 1 Phố Xốm (`20.94711, 105.75925`)**.
