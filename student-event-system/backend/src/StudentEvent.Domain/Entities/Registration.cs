using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Entities;

public class Registration : BaseEntity
{
    public Guid EventId { get; set; }
    public Event Event { get; set; } = null!;

    public Guid StudentId { get; set; }
    public User Student { get; set; } = null!;

    public RegistrationStatus Status { get; set; } = RegistrationStatus.Confirmed;
    public TicketTier Tier { get; set; } = TicketTier.Standard;
    public string? SeatLabel { get; set; }
    public string? TicketCode { get; set; }
    public DateTimeOffset RegisteredAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? CancelledAt { get; set; }

    public CheckIn? CheckIn { get; set; }
    public Feedback? Feedback { get; set; }
    public Certificate? Certificate { get; set; }
    public AbsenceAppeal? AbsenceAppeal { get; set; }
}
