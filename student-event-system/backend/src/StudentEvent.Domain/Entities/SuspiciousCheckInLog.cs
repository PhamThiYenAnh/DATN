using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Entities;

public class SuspiciousCheckInLog : BaseEntity
{
    public Guid EventId { get; set; }
    public Event Event { get; set; } = null!;

    public Guid StudentId { get; set; }
    public User Student { get; set; } = null!;

    public SuspiciousCheckInAttemptType AttemptType { get; set; }
    public string? DeviceFingerprintHash { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public double? DistanceMeters { get; set; }
    public double? AccuracyMeters { get; set; }
    public string DetailMessage { get; set; } = string.Empty;
}
