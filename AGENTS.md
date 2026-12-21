# Project Rules: Student Event Management System

See [student-event-system/AGENTS.md](./student-event-system/AGENTS.md) for the canonical rules governing the `student-event-system` codebase.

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

## Mandatory Brand Identity & Workspace Skills (`.agents/skills/`)
- **4 Canonical Business Roles (DNU University Event Model — No Club/Volunteer Clutter):**
  1. `Admin` (Quản trị viên Nhà trường / Phòng CTSV): Manages all school events, master data (Semesters, Faculties/Units, DRL Categories, Users), and assigns **1 `EventManager` (Chủ nhiệm sự kiện)** per event.
  2. `EventManager` (Chủ nhiệm sự kiện): Manages assigned events (`ManagerUserId`), assigns `TicketScanner` staff to their events, projects 30s Live Dynamic QR, reviews absence appeals, and exports event DRL reports.
  3. `TicketScanner` (Người soát vé): Assigned to events to scan student ticket QR codes (`TicketCode`), inspect student & ticket validity on the spot, and confirm Check-in / Check-out at the hall entrance.
  4. `Student` (Sinh viên DNU): Discovers school/faculty events, registers for participant seats (or FIFO Waitlist), checks in via QR, submits feedback for PDF certificates, and tracks Semester DRL & Reputation score.
- **DNU Visual Identity (Trường Đại học Đại Nam — "Học để thay đổi"):**
  - Always use **DNU Signature Orange (`#F36F21`) & Pure White (`#FFFFFF`)** as the primary brand palette (`Be Vietnam Pro` typography for crisp Vietnamese diacritics). Never revert to generic purple/indigo templates.
  - Entry flow is **Login-First (`/login`)** for unauthenticated users (except public certificate verification `/verify/:code`).
- **Mandatory Skill Activation on UI, Frontend & Presentation Tasks:**
  - Before designing, building, styling, or reviewing any UI/UX, banner, or slide deck, ALWAYS read and apply the relevant workspace skills in `.agents/skills/`: `ui-ux-pro-max` (run `scripts/search.py` when choosing palettes/UX rules), `frontend-design`, `ui-styling`, `design-system`, `brand`, `design`, `banner-design`, `vercel-react-best-practices`, `web-design-guidelines`, and `slides` (use `image-generator` / Nano Banana when vivid custom visuals are needed).
- **Mandatory Skill Activation on Backend, Audit, Testing & Data Tasks:**
  - Apply `.agents/skills/` workflows for backend/QA tasks: `aspnet-core`, `ponytail-audit`, `ponytail-review`, `security-best-practices`, `webapp-testing`, `playwright-cli`, `xlsx`, and `graphify`.
