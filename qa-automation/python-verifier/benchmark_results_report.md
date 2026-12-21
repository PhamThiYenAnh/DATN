# Báo cáo Thực nghiệm Kiểm thử Chịu tải Đồng thời & Chống Vượt Chỗ (UniEvent)

> **Kết quả tổng hợp:** **PASS (ĐẠT TOÀN BỘ BẤT BIẾN)**  
> **Thời điểm chạy (UTC):** `2026-12-21 05:09:25 UTC`  
> **Môi trường đích:** `http://localhost:5055`  
> **Sự kiện kiểm thử:** `[BENCHMARK 20261221-050925] Stress Test Chống Vượt Chỗ (100 Threads / 10 Slots)` (`e17e332f-2f11-4e2b-90f2-91cdce8b7c04`)

## 1. Cấu hình kịch bản thực nghiệm

| Tham số | Giá trị |
| :--- | :--- |
| Sức chứa tối đa (`maxCapacity`) | **10** chỗ |
| Số luồng sinh viên đồng thời (`N`) | **100** luồng (`ThreadPoolExecutor` + `threading.Barrier`) |
| Endpoint đăng ký đồng thời | `POST /api/events/{eventId}/register` |
| Số vé `Confirmed` hủy đồng thời (Phase 2) | **3** vé (`DELETE /api/events/{eventId}/register`) |
| Cơ chế kiểm soát đồng thời phía Backend | PostgreSQL `SELECT ... FOR UPDATE` + Optimistic Concurrency (`xmin`) + Transaction |

## 2. Kết quả kiểm chứng các Bất biến Vàng (Golden Invariants)

| STT | Bất biến kiểm chứng | Kỳ vọng | Thực tế | Trạng thái |
| :---: | :--- | :---: | :---: | :---: |
| 1 | Phase 1 — Số suất Confirmed bằng đúng maxCapacity | `10` | `DB=10, HTTP=10` | **PASS** |
| 2 | Phase 1 — Số suất Waitlisted bằng đúng N - maxCapacity | `90` | `DB=90, HTTP=90` | **PASS** |
| 3 | Phase 1 — Không xảy ra vượt chỗ (Overbooking == 0 & RegisteredCount == maxCapacity) | `Overbooking=0, RegisteredCount=10` | `Overbooking=0, RegisteredCount=10` | **PASS** |
| 4 | Phase 1 — Không phát sinh lỗi 500 Server Error / Network Drop | `0` | `0` | **PASS** |
| 5 | Phase 1 — Toàn bộ vé Confirmed có TicketCode duy nhất; Waitlisted không có TicketCode | `Unique TicketCodes & Waitlist=null` | `ConfirmedUnique=True, WaitlistNull=True` | **PASS** |
| 6 | Phase 2 — Hủy đồng thời 3 vé Confirmed không lỗi 500 | `Cancelled=3, 500=0` | `Cancelled=3, 500=0` | **PASS** |
| 7 | Phase 2 — Đôn chính xác 3 người đầu Waitlist (FIFO) lên Confirmed & cấp TicketCode | `SV_BENCH_088, SV_BENCH_001, SV_BENCH_076` | `SV_BENCH_088(Confirmed:DNU-261221-F481C9533C), SV_BENCH_001(Confirmed:DNU-261221-732372BCBB), SV_BENCH_076(Confirmed:DNU-261221-F25FC6946F)` | **PASS** |
| 8 | Phase 2 — Tổng Confirmed & Event.RegisteredCount giữ nguyên maxCapacity sau đôn hàng chờ | `Confirmed=10, Waitlisted=87` | `Confirmed=10 (Event=10), Waitlisted=87` | **PASS** |

## 3. Thống kê Độ trễ & Thông lượng (Phase 1 — Đăng ký đồng thời)

| Chỉ số hiệu năng | Giá trị |
| :--- | ---: |
| Tổng số request đồng thời | **100** |
| Thời gian tổng (Wall-clock Time) | **1.907 s** |
| Thông lượng (Throughput) | **52.45 req/s** |
| Độ trễ nhỏ nhất (Min) | **52.72 ms** |
| Độ trễ trung bình (Avg) | **1108.00 ms** |
| Độ trễ trung vị (Median / P50) | **1118.66 ms** |
| Phân vị 95 (P95) | **1823.91 ms** |
| Phân vị 99 (P99) | **1873.26 ms** |
| Độ trễ lớn nhất (Max) | **1888.09 ms** |
| Độ lệch chuẩn (StdDev) | **473.56 ms** |

### Phân bổ mã trạng thái HTTP & Kết quả đăng ký (Phase 1)

| Phân loại | Số lượng | Tỷ lệ |
| :--- | ---: | ---: |
| Registration `Confirmed` | 10 | 10.0% |
| Registration `Waitlisted` | 90 | 90.0% |
| HTTP `201` | 100 | 100.0% |

## 4. Kiểm chứng Hủy vé đồng thời & Đôn hàng chờ FIFO (Phase 2)

- **Số luồng hủy vé đồng thời:** `3` (Wall time: `0.097 s`, Avg: `78.51 ms`, P95: `94.44 ms`).
- **Trạng thái DB sau hủy đồng thời:** `Confirmed = 10`, `Waitlisted = 87`, `Cancelled = 3`, `Event.RegisteredCount = 10/10`.

### Danh sách vé `Confirmed` thực hiện hủy đồng thời

| MSSV | Mã vé ban đầu | HTTP | Trạng thái sau hủy | Độ trễ (ms) |
| :--- | :--- | :---: | :---: | ---: |
| `SV_BENCH_010` | `DNU-261221-CBD54A2BE2` | `200` | `Cancelled` | 62.93 |
| `SV_BENCH_016` | `DNU-261221-BC75630024` | `200` | `Cancelled` | 76.14 |
| `SV_BENCH_094` | `DNU-261221-C63105812E` | `200` | `Cancelled` | 96.47 |

### Đối chiếu danh sách sinh viên Waitlist được đôn lên `Confirmed` theo đúng thứ tự FIFO

| Thứ tự FIFO | MSSV kỳ vọng | Thời điểm vào Waitlist (`registeredAt`) | Trạng thái sau Phase 2 | Mã vé mới cấp (`ticketCode`) | Khớp FIFO |
| :---: | :--- | :--- | :---: | :--- | :---: |
| #1 | `SV_BENCH_088` | `2026-12-21T05:09:27.552724+00:00` | `Confirmed` | `DNU-261221-F481C9533C` | **PASS** |
| #2 | `SV_BENCH_001` | `2026-12-21T05:09:27.57535+00:00` | `Confirmed` | `DNU-261221-732372BCBB` | **PASS** |
| #3 | `SV_BENCH_076` | `2026-12-21T05:09:27.593163+00:00` | `Confirmed` | `DNU-261221-F25FC6946F` | **PASS** |

## 5. Nhận xét thực nghiệm (phục vụ Chương Kiểm thử & Đánh giá ĐATN)

Trong kịch bản mô phỏng **100 sinh viên cùng bấm đăng ký tại đúng một thời điểm** (đồng bộ bằng `threading.Barrier`) vào sự kiện chỉ có **10 chỗ**, cơ chế khóa mức dòng `SELECT ... FOR UPDATE` kết hợp mã phiên bản đồng thời lạc quan `xmin` của PostgreSQL 16 đã đảm bảo tuyệt đối **0 trường hợp vượt chỗ (`Overbooking = 0`)** và **0 lỗi máy chủ (`HTTP 500 = 0`)**. Đúng `10` sinh viên nhận vé `Confirmed` kèm `TicketCode` duy nhất và `90` sinh viên còn lại được đưa vào hàng chờ `Waitlisted`. Khi `3` sinh viên `Confirmed` hủy vé đồng thời, hệ thống tự động đôn chính xác `3` sinh viên đầu tiên trong danh sách chờ theo thứ tự **FIFO** lên `Confirmed` và cấp mã vé điện tử hợp lệ, giữ nguyên bất biến `RegisteredCount == MaxCapacity`.
