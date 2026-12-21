using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Entities;

public class EventStaffAssignment : BaseEntity
{
    public Guid EventId { get; set; }
    public Event Event { get; set; } = null!;

    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public string RoleLabel { get; set; } = "Nhân sự hỗ trợ";
    public EventPermission Permissions { get; set; } = EventPermission.None;

    public Guid AssignedByUserId { get; set; }
    public User AssignedByUser { get; set; } = null!;
}
