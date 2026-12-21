using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Entities;

public class EventVipGuest : BaseEntity
{
    public Guid EventId { get; set; }
    public Event Event { get; set; } = null!;

    public string FullName { get; set; } = string.Empty;
    public string TitleOrOrganization { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? PhoneNumber { get; set; }
    public string SeatLabel { get; set; } = string.Empty;
    public string? ReceptionNote { get; set; }

    public string TicketCode { get; set; } = string.Empty;
    public VipGuestStatus Status { get; set; } = VipGuestStatus.Invited;
    public DateTimeOffset? CheckInTime { get; set; }
    public DateTimeOffset? CheckOutTime { get; set; }

    public Guid? VerifiedByUserId { get; set; }
    public User? VerifiedByUser { get; set; }

    public Guid CreatedByUserId { get; set; }
    public User CreatedByUser { get; set; } = null!;
}
