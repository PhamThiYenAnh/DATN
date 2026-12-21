using StudentEvent.Application.DTOs.Events;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Catalog;

public record DrlCategoryDto(Guid Id, string Code, string Name, string? Description, int MaxPoints);

public record FacultyDto(
    Guid Id,
    string Code,
    string Name,
    string? Description,
    string? ContactEmail = null,
    bool IsActive = true);

public record FacultyProfileDto(
    Guid Id,
    string Code,
    string Name,
    string? Description,
    string? ContactEmail,
    int TotalOrganizedEvents,
    int TotalAttendedStudents,
    double AverageRating,
    int TotalFeedbacks,
    int FollowerCount,
    bool IsFollowedByMe,
    IReadOnlyList<EventSummaryDto> UpcomingEvents,
    IReadOnlyList<EventSummaryDto> CompletedEvents);

public record FacultyFollowResultDto(
    Guid FacultyId,
    bool IsFollowed,
    int FollowerCount);

public record SemesterDto(
    Guid Id,
    string Code,
    string Name,
    DateTimeOffset StartDate,
    DateTimeOffset EndDate,
    bool IsCurrent,
    bool IsLocked);

public record NotificationDto(
    Guid Id,
    string Title,
    string Content,
    NotificationType Type,
    bool IsRead,
    string? ReferenceUrl,
    DateTimeOffset CreatedAt);
