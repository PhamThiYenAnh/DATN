using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.VipGuests;

public record EventVipGuestDto(
    Guid Id,
    Guid EventId,
    string FullName,
    string TitleOrOrganization,
    string? Email,
    string? PhoneNumber,
    string SeatLabel,
    string? ReceptionNote,
    string TicketCode,
    VipGuestStatus Status,
    DateTimeOffset? CheckInTime,
    DateTimeOffset? CheckOutTime,
    string? VerifiedByName,
    string CreatedByName,
    DateTimeOffset CreatedAt);

public record EventVipGuestListDto(
    Guid EventId,
    string EventTitle,
    int VipCapacity,
    int ExternalVipCount,
    int UpgradedStudentVipCount,
    int OccupiedVipCount,
    int RemainingVipSeats,
    IReadOnlyList<EventVipGuestDto> Guests);

public record CreateVipGuestRequest(
    string FullName,
    string TitleOrOrganization,
    string? Email,
    string? PhoneNumber,
    string? SeatLabel,
    string? ReceptionNote);

public record UpdateVipGuestRequest(
    string FullName,
    string TitleOrOrganization,
    string? Email,
    string? PhoneNumber,
    string SeatLabel,
    string? ReceptionNote);

public record UpdateRegistrationTierRequest(
    TicketTier Tier,
    string? SeatLabel = null);

public record PublicVipTicketDto(
    string TicketCode,
    string FullName,
    string TitleOrOrganization,
    string SeatLabel,
    string? ReceptionNote,
    VipGuestStatus Status,
    DateTimeOffset? CheckInTime,
    DateTimeOffset? CheckOutTime,
    Guid EventId,
    string EventTitle,
    string EventDescription,
    string FacultyName,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    string LocationName,
    double? Latitude,
    double? Longitude,
    int CheckInRadiusMeters,
    string? PosterUrl,
    EventStatus EventStatus);
