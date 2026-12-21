# Project Rules: Student Event Management System

## Architecture Constraints
- **Backend (.NET 8 Clean Architecture):**
  - Strictly obey dependency direction: API -> Application -> Domain. Infrastructure implements interfaces from Domain/Application.
  - NEVER reference EF Core, Npgsql, Hangfire, or MailKit inside `StudentEvent.Domain` or `StudentEvent.Application`.
  - Controllers in `StudentEvent.API` must stay thin: only validate/bind DTOs, invoke Application Services, and return standardized `ApiResponse<T>`.
  - Validate all request DTOs with FluentValidation.
  - Throw domain/business exceptions (handled by GlobalExceptionMiddleware) instead of returning raw status codes from Services.
- **PostgreSQL & Concurrency:**
  - Always wrap event registration and cancellation (Waitlist promotion) inside a database transaction with row-level locking or optimistic concurrency (`xmin`) so `RegisteredCount` never exceeds `MaxCapacity`.
- **Frontend (ReactJS + TypeScript):**
  - Keep code feature-sliced under `src/features/<feature-name>/`.
  - Never call `fetch` or raw `axios` directly inside components; always use `src/api/axiosClient.ts` and typed API modules per feature.
  - Enforce role checks via `RoleGuard` and keep UI responsive for mobile (students scan QR and check in via phone browser).

## Mandatory Brand Identity & Workspace Skills (`../.agents/skills/`)
- **4 Canonical Business Roles (DNU University Event Model):**
  - `Admin` (Quản trị toàn trường, phân công 1 `EventManager` cho mỗi sự kiện), `EventManager` (Chủ nhiệm sự kiện được phân công, gán `TicketScanner`), `TicketScanner` (Người soát vé quét QR kiểm tra thông tin SV & xác nhận Check-in/Check-out), `Student` (Sinh viên đăng ký tham dự & tích lũy ĐRL học kỳ). Không dùng mô hình "Tuyển CTV / CLB" gây lệch trọng tâm đề tài.
- **DNU Visual Identity (Trường Đại học Đại Nam — "Học để thay đổi"):**
  - Always use **DNU Signature Orange (`#F36F21`) & Pure White (`#FFFFFF`)** with `Be Vietnam Pro` typography. Never use generic purple/indigo defaults.
  - Unauthenticated entry flow defaults to `/login` (except `/register`, `/forgot-password`, and `/verify/:code`).
- **Always Activate Installed Skills:**
  - **UI / Design / React / Slides:** Read and apply `ui-ux-pro-max`, `frontend-design`, `ui-styling`, `design-system`, `brand`, `design`, `banner-design`, `vercel-react-best-practices`, `web-design-guidelines`, `slides` (plus `image-generator` Nano Banana for custom artwork).
  - **Backend / Audit / QA / Excel:** Read and apply `aspnet-core`, `ponytail-audit`, `ponytail-review`, `security-best-practices`, `webapp-testing`, `playwright-cli`, `xlsx`, `graphify`.
