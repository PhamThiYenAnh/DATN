using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Entities;

public class AbsenceAppeal : BaseEntity
{
    public Guid RegistrationId { get; set; }
    public Registration Registration { get; set; } = null!;

    public Guid StudentId { get; set; }
    public User Student { get; set; } = null!;

    public string Reason { get; set; } = string.Empty;
    public string EvidenceUrl { get; set; } = string.Empty;
    public AppealStatus Status { get; set; } = AppealStatus.Pending;
    public int DeductedPointsToRefund { get; set; } = 15;

    public Guid? ReviewedByUserId { get; set; }
    public User? ReviewedByUser { get; set; }

    public string? ReviewNote { get; set; }
    public DateTimeOffset? ReviewedAt { get; set; }
}
