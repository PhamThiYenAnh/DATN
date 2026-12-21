using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Auth;

public record LoginRequest(string EmailOrStudentCode, string Password);

public record RegisterRequest(
    string StudentCode,
    string Email,
    string Password,
    string FullName,
    Guid? FacultyId);

public record RefreshTokenRequest(string RefreshToken);

public record UpdateProfileRequest(
    string FullName,
    string? PhoneNumber,
    Guid? FacultyId);

public record ChangePasswordRequest(
    string CurrentPassword,
    string NewPassword);

public record ForgotPasswordRequest(string Email);

public record ResetPasswordRequest(
    string Email,
    string ResetCode,
    string NewPassword);

public record UserSummaryDto(
    Guid Id,
    string? StudentCode,
    string Email,
    string FullName,
    string? PhoneNumber,
    string? AvatarUrl,
    bool IsActive,
    UserRole Role,
    Guid? FacultyId,
    string? FacultyName,
    int ReputationScore,
    DateTimeOffset? LockedUntil);

public record AuthResponse(
    string AccessToken,
    DateTimeOffset ExpiresAt,
    string RefreshToken,
    DateTimeOffset RefreshTokenExpiresAt,
    UserSummaryDto User);

public record ReputationLogDto(
    Guid Id,
    Guid UserId,
    Guid? EventId,
    string? EventTitle,
    Guid? RegistrationId,
    int Delta,
    int ScoreAfter,
    ReputationReasonType ReasonType,
    string Note,
    DateTimeOffset CreatedAt);
