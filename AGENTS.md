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
