using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Registrations;

public record RegisterEventBody(RegistrationRoleType RoleType = RegistrationRoleType.Participant);

public record RegisterEventRequest(
    Guid EventId,
    RegistrationRoleType RoleType = RegistrationRoleType.Participant);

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
    RegistrationRoleType RoleType,
    RegistrationStatus Status,
    string? TicketCode,
    DateTimeOffset RegisteredAt,
    DateTimeOffset? CancelledAt,
    DateTimeOffset? CheckInTime,
    DateTimeOffset? CheckOutTime,
    bool HasFeedback,
    Guid? CertificateId,
    string? CertificateVerificationCode);

public record EventParticipantDto(
    Guid RegistrationId,
    Guid StudentId,
    string? StudentCode,
    string FullName,
    string Email,
    string? FacultyName,
    RegistrationRoleType RoleType,
    RegistrationStatus Status,
    string? TicketCode,
    DateTimeOffset RegisteredAt,
    DateTimeOffset? CheckInTime,
    DateTimeOffset? CheckOutTime);

public record EventRegistrationsSummaryDto(
    Guid EventId,
    string EventTitle,
    int MaxCapacity,
    int ConfirmedCount,
    int WaitlistedCount,
    int AttendedCount,
    int NoShowCount,
    int CancelledCount,
    IReadOnlyList<EventParticipantDto> Participants);
