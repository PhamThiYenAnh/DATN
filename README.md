# ĐATN — Hệ thống Đăng ký & Quản lý Sự kiện Sinh viên Trường Đại học Đại Nam (DNU UniEvent)

Hệ thống Fullstack quản lý toàn diện vòng đời sự kiện & Điểm rèn luyện (ĐRL) sinh viên theo **Mô hình 4 Vai trò Cấp Trường Đại học Đại Nam (`Admin Nhà trường` · `Chủ nhiệm Sự kiện` · `Người Soát Vé` · `Sinh viên DNU`)**:

- **`student-event-system/`**: Mã nguồn chính gồm Frontend (ReactJS 18 + Vite + TypeScript + Tailwind CSS + SignalR + Leaflet GPS Map) & Backend (ASP.NET Core 8 Clean Architecture + PostgreSQL 16 + Hangfire + QuestPDF + ClosedXML). Xem hướng dẫn khởi chạy & tài khoản mẫu tại [`student-event-system/README.md`](./student-event-system/README.md).
- **`docs/thesis/`**: Trọn bộ 6 tài liệu đặc tả nghiệp vụ, Use Cases, kiến trúc CSDL, sơ đồ Sequence/State, kịch bản Demo + 35 câu hỏi phản biện & báo cáo thực nghiệm chịu tải 100 luồng.
- **`qa-automation/`**: Bộ kiểm thử chịu tải đồng thời Python, kiểm toán bảo mật HTTP 4 vai trò, k6 Load Tests, Postman Collection & Playwright E2E.
- **`ops/` & `.github/workflows/`**: Pipeline CI/CD GitHub Actions, công cụ Demo HTTPS qua mạng LAN cho điện thoại thật (Camera QR + GPS) & bộ script Backup/Restore Production.
