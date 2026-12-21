namespace StudentEvent.Domain.Entities;

public class EventScannerAssignment : BaseEntity
{
    public Guid EventId { get; set; }
    public Event Event { get; set; } = null!;

    public Guid ScannerUserId { get; set; }
    public User ScannerUser { get; set; } = null!;

    public Guid AssignedByUserId { get; set; }
    public User AssignedByUser { get; set; } = null!;
}
