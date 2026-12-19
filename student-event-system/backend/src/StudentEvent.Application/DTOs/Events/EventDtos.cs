using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Events;

public record EventFilterRequest(
    string? Search = null,
    EventStatus? Status = null,
    Guid? DrlCategoryId = null,
    Guid? OrganizationId = null,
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
    Guid OrganizationId,
    string OrganizationName,
    Guid DrlCategoryId,
    string DrlCategoryName);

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
    Guid OrganizationId,
    string OrganizationName,
    Guid DrlCategoryId,
    string DrlCategoryName,
    Guid CreatedByUserId,
    Guid? CurrentUserRegistrationId,
    RegistrationStatus? CurrentUserRegistrationStatus,
    string? CurrentUserTicketCode);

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
    Guid? OrganizationId,
    Guid DrlCategoryId);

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
    Guid DrlCategoryId);

public record RejectEventRequest(string Reason);

public record EventApprovalResultDto(
    EventDetailDto Event,
    IReadOnlyList<string> ScheduleConflictWarnings);

public record UploadPosterResultDto(string PosterUrl);
