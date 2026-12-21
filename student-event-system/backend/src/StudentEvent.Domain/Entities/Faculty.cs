namespace StudentEvent.Domain.Entities;

public class Faculty : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? ContactEmail { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<User> Users { get; set; } = new List<User>();
    public ICollection<Event> Events { get; set; } = new List<Event>();
    public ICollection<FacultyFollower> Followers { get; set; } = new List<FacultyFollower>();
}
