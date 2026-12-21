namespace StudentEvent.Domain.Entities;

public class FacultyFollower : BaseEntity
{
    public Guid FacultyId { get; set; }
    public Faculty Faculty { get; set; } = null!;

    public Guid StudentId { get; set; }
    public User Student { get; set; } = null!;
}
