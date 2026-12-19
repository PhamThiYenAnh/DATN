using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Entities;

public class User : BaseEntity
{
    public string? StudentCode { get; set; }
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public string? AvatarUrl { get; set; }
    public UserRole Role { get; set; } = UserRole.Student;

    public Guid? FacultyId { get; set; }
    public Faculty? Faculty { get; set; }

    public Guid? OrganizationId { get; set; }
    public Organization? Organization { get; set; }

    public int ReputationScore { get; set; } = 100;
    public DateTimeOffset? LockedUntil { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<Registration> Registrations { get; set; } = new List<Registration>();
    public ICollection<Event> CreatedEvents { get; set; } = new List<Event>();
    public ICollection<Notification> Notifications { get; set; } = new List<Notification>();
    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();

    public bool IsLocked(DateTimeOffset utcNow) =>
        LockedUntil.HasValue && LockedUntil.Value > utcNow;
}
