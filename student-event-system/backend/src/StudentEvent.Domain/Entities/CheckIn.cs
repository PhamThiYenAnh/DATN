using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Entities;

public class CheckIn : BaseEntity
{
    public Guid RegistrationId { get; set; }
    public Registration Registration { get; set; } = null!;

    public Guid EventId { get; set; }
    public Event? Event { get; set; }

    public DateTimeOffset CheckInTime { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? CheckOutTime { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public double? CheckOutLatitude { get; set; }
    public double? CheckOutLongitude { get; set; }
    public CheckInMethod CheckInMethod { get; set; } = CheckInMethod.DynamicQR;
    public Guid? VerifiedByUserId { get; set; }
    public User? VerifiedByUser { get; set; }
    public string? DeviceFingerprintHash { get; set; }
    public double? GpsAccuracyMeters { get; set; }
}
