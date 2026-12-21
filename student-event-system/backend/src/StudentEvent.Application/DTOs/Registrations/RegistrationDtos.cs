using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Registrations;

public record RegisterEventRequest(Guid EventId);

public record RegistrationDto(
    Guid Id,
    Guid EventId,
    string EventTitle,
    string EventLocation,
    DateTimeOffset EventStartTime,
    DateTimeOffset EventEndTime,
    int DrlPoints,
    bool RequireCheckOut,
    Guid StudentId,
    RegistrationStatus Status,
    string? TicketCode,
    DateTimeOffset RegisteredAt,
    DateTimeOffset? CancelledAt,
    DateTimeOffset? CheckInTime,
    DateTimeOffset? CheckOutTime,
    bool HasFeedback,
    Guid? CertificateId,
    string? CertificateVerificationCode,
    DateTimeOffset? UpdatedAt = null,
    Guid? AppealId = null,
    AppealStatus? AppealStatus = null,
    string? AppealReviewNote = null,
    TicketTier Tier = TicketTier.Standard,
    string? SeatLabel = null);

public record EventParticipantDto(
    Guid RegistrationId,
    Guid StudentId,
    string? StudentCode,
    string FullName,
    string Email,
    string? FacultyName,
    RegistrationStatus Status,
    string? TicketCode,
    DateTimeOffset RegisteredAt,
    DateTimeOffset? CheckInTime,
    DateTimeOffset? CheckOutTime,
    TicketTier Tier = TicketTier.Standard,
    string? SeatLabel = null);

public record EventRegistrationsSummaryDto(
    Guid EventId,
    string EventTitle,
    int MaxCapacity,
    int ConfirmedCount,
    int WaitlistedCount,
    int AttendedCount,
    int NoShowCount,
    int CancelledCount,
    IReadOnlyList<EventParticipantDto> Participants,
    int VipCapacity = 0,
    int VipOccupiedCount = 0);
