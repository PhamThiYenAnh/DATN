using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.CheckIns;

public enum DynamicQrCheckType
{
    CheckIn = 1,
    CheckOut = 2
}

public record DynamicQrResponseDto(
    Guid EventId,
    string EventTitle,
    DynamicQrCheckType CheckType,
    bool RequireCheckOut,
    string QrToken,
    int ExpiresInSeconds,
    int WindowSeconds,
    int CheckedInCount,
    int CompletedCount,
    int TotalConfirmed);

public record ScanDynamicQrRequest(
    string QrToken,
    double? Latitude,
    double? Longitude);

public record ScanTicketRequest(
    Guid? EventId,
    string? TicketCode,
    string? StudentCode,
    DynamicQrCheckType CheckType = DynamicQrCheckType.CheckIn);

public record CheckInActionResultDto(
    Guid RegistrationId,
    Guid EventId,
    string EventTitle,
    string StudentName,
    string? StudentCode,
    DynamicQrCheckType ActionPerformed,
    RegistrationStatus RegistrationStatus,
    CheckInMethod Method,
    DateTimeOffset CheckInTime,
    DateTimeOffset? CheckOutTime,
    double? DistanceMeters);

public record AttendanceItemDto(
    Guid RegistrationId,
    Guid StudentId,
    string? StudentCode,
    string FullName,
    string? FacultyName,
    string? TicketCode,
    RegistrationStatus RegistrationStatus,
    string AttendanceStage,
    DateTimeOffset? CheckInTime,
    DateTimeOffset? CheckOutTime,
    CheckInMethod? CheckInMethod);

public record EventAttendanceSummaryDto(
    Guid EventId,
    string EventTitle,
    bool RequireCheckOut,
    int TotalEligible,
    int NotArrivedCount,
    int CheckedInOnlyCount,
    int CompletedCount,
    IReadOnlyList<AttendanceItemDto> Items);
