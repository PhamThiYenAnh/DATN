using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Entities;

public class CheckIn : BaseEntity
{
    public Guid RegistrationId { get; set; }
    public Registration Registration { get; set; } = null!;

    public DateTimeOffset CheckInTime { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? CheckOutTime { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public double? CheckOutLatitude { get; set; }
    public double? CheckOutLongitude { get; set; }
    public CheckInMethod CheckInMethod { get; set; } = CheckInMethod.DynamicQR;
    public Guid? VerifiedByUserId { get; set; }
}
