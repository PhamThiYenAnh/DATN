using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Dashboard;

public record StatusCountDto(EventStatus Status, int Count);

public record MonthlyEventStatDto(string Month, int EventCount, int RegistrationCount, int AttendedCount);

public record TopFacultyDto(Guid FacultyId, string FacultyName, int EventCount, int TotalRegistrations);

public record NoShowWarningDto(
    Guid StudentId,
    string? StudentCode,
    string FullName,
    string? FacultyName,
    int NoShowCount,
    int ReputationScore,
    DateTimeOffset? LockedUntil);

public record AdminDashboardDto(
    int TotalEvents,
    int PendingApprovalCount,
    int TotalRegistrations,
    int TotalConfirmed,
    int TotalAttended,
    int TotalNoShow,
    double ActualAttendanceRate,
    IReadOnlyList<StatusCountDto> EventsByStatus,
    IReadOnlyList<MonthlyEventStatDto> MonthlyStats,
    IReadOnlyList<TopFacultyDto> TopFaculties,
    IReadOnlyList<NoShowWarningDto> NoShowWarnings);

public record RatingBucketDto(int Stars, int Count);

public record ManagerEventAnalyticsDto(
    Guid EventId,
    string EventTitle,
    EventStatus Status,
    DateTimeOffset StartTime,
    int MaxCapacity,
    int ConfirmedCount,
    int AttendedCount,
    double CheckInRate,
    double AverageRating,
    int FeedbackCount,
    int AssignedScannerCount,
    IReadOnlyList<RatingBucketDto> RatingDistribution);

public record ManagerDashboardDto(
    string ManagerName,
    string? FacultyName,
    int TotalEvents,
    int ApprovedEvents,
    int PendingEvents,
    int TotalAssignedScanners,
    double OverallAttendanceRate,
    double OverallAverageRating,
    IReadOnlyList<RatingBucketDto> OverallRatingDistribution,
    IReadOnlyList<ManagerEventAnalyticsDto> Events);
