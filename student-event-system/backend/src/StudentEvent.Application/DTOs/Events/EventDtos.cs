using StudentEvent.Application.DTOs.Catalog;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Events;

public record AssignableStaffDto(
    Guid Id,
    string FullName,
    string Email,
    string? StaffCode,
    UserRole Role,
    Guid? FacultyId,
    string? FacultyName);

public record EventScannerDto(
    Guid ScannerUserId,
    string FullName,
    string Email,
    string? StaffCode,
    DateTimeOffset AssignedAt);

public record AssignEventManagerRequest(Guid ManagerUserId);

public record AssignEventScannersRequest(IReadOnlyList<Guid> ScannerUserIds);

public record EventFilterRequest(
    string? Search = null,
    EventStatus? Status = null,
    Guid? DrlCategoryId = null,
    Guid? FacultyId = null,
    DateTimeOffset? FromDate = null,
    DateTimeOffset? ToDate = null,
    int Page = 1,
    int PageSize = 12);

public record EventSummaryDto(
    Guid Id,
    string Title,
    string? PosterUrl,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    DateTimeOffset RegistrationDeadline,
    string LocationName,
    int MaxCapacity,
    int RegisteredCount,
    int AvailableSlots,
    int DrlPoints,
    EventStatus Status,
    bool RequireCheckOut,
    string? RejectionReason,
    Guid FacultyId,
    string FacultyName,
    Guid DrlCategoryId,
    string DrlCategoryName,
    Guid ManagerUserId,
    string ManagerName,
    int AssignedScannerCount = 0,
    Guid? SemesterId = null,
    string? SemesterCode = null,
    string? SemesterName = null,
    int VipCapacity = 0,
    int VipOccupiedCount = 0,
    IReadOnlyList<string>? MyEffectivePermissions = null);

public record EventApprovalLogDto(
    Guid Id,
    Guid ActorUserId,
    string ActorName,
    EventApprovalAction Action,
    string? Note,
    DateTimeOffset CreatedAt);

public record EventDetailDto(
    Guid Id,
    string Title,
    string Description,
    string? PosterUrl,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    DateTimeOffset RegistrationDeadline,
    string LocationName,
    double? Latitude,
    double? Longitude,
    int CheckInRadiusMeters,
    int MaxCapacity,
    int RegisteredCount,
    int AvailableSlots,
    int DrlPoints,
    EventStatus Status,
    bool RequireCheckOut,
    string? RejectionReason,
    Guid FacultyId,
    string FacultyName,
    Guid DrlCategoryId,
    string DrlCategoryName,
    Guid CreatedByUserId,
    Guid ManagerUserId,
    string ManagerName,
    string? ManagerEmail,
    IReadOnlyList<EventScannerDto> AssignedScanners,
    Guid? CurrentUserRegistrationId,
    RegistrationStatus? CurrentUserRegistrationStatus,
    string? CurrentUserTicketCode,
    IReadOnlyList<EventApprovalLogDto>? ApprovalLogs = null,
    IReadOnlyList<string>? ScheduleConflictWarnings = null,
    Guid? SemesterId = null,
    string? SemesterCode = null,
    string? SemesterName = null,
    int VipCapacity = 0,
    int VipOccupiedCount = 0,
    TicketTier? CurrentUserTicketTier = null,
    string? CurrentUserSeatLabel = null,
    IReadOnlyList<string>? ManagerPermissions = null,
    IReadOnlyList<string>? MyEffectivePermissions = null);

public record CreateEventRequest(
    string Title,
    string Description,
    string? PosterUrl,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    DateTimeOffset RegistrationDeadline,
    string LocationName,
    double? Latitude,
    double? Longitude,
    int CheckInRadiusMeters,
    int MaxCapacity,
    int DrlPoints,
    bool RequireCheckOut,
    Guid? FacultyId,
    Guid DrlCategoryId,
    bool SaveAsDraft = false,
    Guid? SemesterId = null,
    Guid? ManagerUserId = null,
    IReadOnlyList<Guid>? ScannerUserIds = null,
    int VipCapacity = 0);

public record UpdateEventRequest(
    string Title,
    string Description,
    string? PosterUrl,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    DateTimeOffset RegistrationDeadline,
    string LocationName,
    double? Latitude,
    double? Longitude,
    int CheckInRadiusMeters,
    int MaxCapacity,
    int DrlPoints,
    bool RequireCheckOut,
    Guid DrlCategoryId,
    Guid? SemesterId = null,
    Guid? FacultyId = null,
    Guid? ManagerUserId = null,
    IReadOnlyList<Guid>? ScannerUserIds = null,
    int VipCapacity = 0);

public record RejectEventRequest(string Reason);

public record CancelEventRequest(string Reason);

public record EventApprovalResultDto(
    EventDetailDto Event,
    IReadOnlyList<string> ScheduleConflictWarnings);

public record UploadPosterResultDto(string PosterUrl);

public record RecommendedEventDto(
    EventSummaryDto Event,
    double RecommendationScore,
    int EffectiveDrlGain,
    int CategoryGapBefore,
    int CategoryEarnedBefore,
    int CategoryMaxPoints,
    IReadOnlyList<string> ReasonBadges);

public record EventRecommendationsResponseDto(
    SemesterDto? CurrentSemester,
    int TotalEarnedPoints,
    IReadOnlyList<RecommendedEventDto> Recommendations);
