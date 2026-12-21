using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Admin;

// --- Master Data DTOs ---

public record CreateFacultyRequest(
    string Code,
    string Name,
    string? Description,
    string? ContactEmail = null);

public record UpdateFacultyRequest(
    string Code,
    string Name,
    string? Description,
    string? ContactEmail = null,
    bool IsActive = true);

public record ToggleFacultyStatusRequest(bool IsActive);

public record CreateDrlCategoryRequest(
    string Code,
    string Name,
    string? Description,
    int MaxPoints);

public record UpdateDrlCategoryRequest(
    string Code,
    string Name,
    string? Description,
    int MaxPoints);

public record CreateSemesterRequest(
    string Code,
    string Name,
    DateTimeOffset StartDate,
    DateTimeOffset EndDate,
    bool IsCurrent = false);

public record UpdateSemesterRequest(
    string Code,
    string Name,
    DateTimeOffset StartDate,
    DateTimeOffset EndDate);

public record ToggleSemesterLockRequest(bool IsLocked);

// --- Admin Users & Import DTOs ---

public record AdminUserFilterRequest(
    string? Search = null,
    UserRole? Role = null,
    Guid? FacultyId = null,
    bool? IsActive = null,
    int Page = 1,
    int PageSize = 20);

public record AdminUserDto(
    Guid Id,
    string? StudentCode,
    string Email,
    string FullName,
    string? PhoneNumber,
    string? AvatarUrl,
    UserRole Role,
    Guid? FacultyId,
    string? FacultyName,
    int ReputationScore,
    DateTimeOffset? LockedUntil,
    bool IsActive,
    DateTimeOffset CreatedAt);

public record AdminCreateUserRequest(
    string? StudentCode,
    string Email,
    string Password,
    string FullName,
    string? PhoneNumber,
    UserRole Role,
    Guid? FacultyId);

public record AdminUpdateUserRequest(
    string? StudentCode,
    string FullName,
    string? PhoneNumber,
    UserRole Role,
    Guid? FacultyId,
    bool IsActive);

public record UpdateUserStatusRequest(bool IsActive);

public record AdjustReputationRequest(
    int Delta,
    string Reason,
    bool UnlockAccount = false);

public record StudentImportRowDto(
    int RowNumber,
    string StudentCode,
    string FullName,
    string Email,
    string? FacultyCode,
    string? PhoneNumber,
    string? InitialPassword);

public record StudentImportRowErrorDto(
    int RowNumber,
    string? StudentCode,
    string? Email,
    string Reason);

public record StudentImportResultDto(
    int TotalRows,
    int SuccessCount,
    int FailureCount,
    IReadOnlyList<StudentImportRowErrorDto> Errors);
