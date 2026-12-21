using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Entities;

public class EventApprovalLog : BaseEntity
{
    public Guid EventId { get; set; }
    public Event Event { get; set; } = null!;

    public Guid ActorUserId { get; set; }
    public User ActorUser { get; set; } = null!;

    public EventApprovalAction Action { get; set; }
    public string? Note { get; set; }
}
