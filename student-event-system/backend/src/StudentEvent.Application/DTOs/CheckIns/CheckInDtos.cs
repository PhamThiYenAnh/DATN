using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.CheckIns;

public enum DynamicQrCheckType
{
    CheckIn = 1,
    CheckOut = 2
}

public enum TicketVerificationVerdict
{
    EligibleForCheckIn = 1,
    EligibleForCheckOut = 2,
    AlreadyCheckedIn = 3,
    AlreadyCompleted = 4,
    InWaitlist = 5,
    CancelledOrInvalid = 6
}

public record TicketInspectionDto(
    Guid StudentId,
    string? StudentCode,
    string FullName,
    string Email,
    string? PhoneNumber,
    string? AvatarUrl,
    string? FacultyName,
    int ReputationScore,
    bool StudentIsActive,
    Guid RegistrationId,
    string? TicketCode,
    Guid EventId,
    string EventTitle,
    Guid RequestedEventId,
    bool IsAssignedEventMatch,
    RegistrationStatus RegistrationStatus,
    bool RequireCheckOut,
    DateTimeOffset? CheckInTime,
    DateTimeOffset? CheckOutTime,
    string? VerifiedByName,
    TicketVerificationVerdict Verdict,
    string VerdictMessage,
    bool CanConfirmCheckIn,
    bool CanConfirmCheckOut,
    TicketTier TicketTier = TicketTier.Standard,
    bool IsExternalVipGuest = false,
    string? VipTitleOrOrganization = null,
    string? SeatLabel = null,
    string? ReceptionNote = null);

public record ConfirmScanRequest(
    Guid EventId,
    string TicketCodeOrStudentCode,
    DynamicQrCheckType CheckType = DynamicQrCheckType.CheckIn);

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
    double? Longitude,
    string? DeviceFingerprintHash = null,
    double? GpsAccuracyMeters = null);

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
    double? DistanceMeters,
    string? VerifiedByName = null,
    TicketTier TicketTier = TicketTier.Standard,
    bool IsExternalVipGuest = false,
    string? VipTitleOrOrganization = null,
    string? SeatLabel = null,
    string? ReceptionNote = null);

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
    CheckInMethod? CheckInMethod,
    string? VerifiedByName = null,
    TicketTier TicketTier = TicketTier.Standard,
    bool IsExternalVipGuest = false,
    string? VipTitleOrOrganization = null,
    string? SeatLabel = null,
    string? ReceptionNote = null);

public record EventAttendanceSummaryDto(
    Guid EventId,
    string EventTitle,
    bool RequireCheckOut,
    int TotalEligible,
    int NotArrivedCount,
    int CheckedInOnlyCount,
    int CompletedCount,
    IReadOnlyList<AttendanceItemDto> Items);

public record SuspiciousCheckInLogDto(
    Guid Id,
    Guid EventId,
    Guid StudentId,
    string? StudentCode,
    string StudentName,
    string? FacultyName,
    SuspiciousCheckInAttemptType AttemptType,
    string? DeviceFingerprintHash,
    double? Latitude,
    double? Longitude,
    double? DistanceMeters,
    double? AccuracyMeters,
    string DetailMessage,
    DateTimeOffset CreatedAt);
