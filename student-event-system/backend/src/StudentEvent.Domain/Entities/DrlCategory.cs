namespace StudentEvent.Domain.Entities;

public class DrlCategory : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int MaxPoints { get; set; }

    public ICollection<Event> Events { get; set; } = new List<Event>();
}
