namespace StudentEvent.Domain.Entities;

public class Semester : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public DateTimeOffset StartDate { get; set; }
    public DateTimeOffset EndDate { get; set; }
    public bool IsCurrent { get; set; }
    public bool IsLocked { get; set; }

    public ICollection<Event> Events { get; set; } = new List<Event>();
}
