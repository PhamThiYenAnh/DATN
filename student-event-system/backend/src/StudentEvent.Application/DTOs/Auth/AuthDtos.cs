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

public record UserSummaryDto(
    Guid Id,
    string? StudentCode,
    string Email,
    string FullName,
    UserRole Role,
    Guid? FacultyId,
    string? FacultyName,
    Guid? OrganizationId,
    string? OrganizationName,
    int ReputationScore,
    DateTimeOffset? LockedUntil);

public record AuthResponse(
    string AccessToken,
    DateTimeOffset ExpiresAt,
    string RefreshToken,
    DateTimeOffset RefreshTokenExpiresAt,
    UserSummaryDto User);
