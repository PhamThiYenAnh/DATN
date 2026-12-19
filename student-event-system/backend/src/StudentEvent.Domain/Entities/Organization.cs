namespace StudentEvent.Domain.Entities;

public class Organization : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? LogoUrl { get; set; }
    public string? ContactEmail { get; set; }
    public bool IsActive { get; set; } = true;

    public Guid? FacultyId { get; set; }
    public Faculty? Faculty { get; set; }

    public ICollection<User> Organizers { get; set; } = new List<User>();
    public ICollection<Event> Events { get; set; } = new List<Event>();
}
