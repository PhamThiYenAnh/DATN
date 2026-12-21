using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Entities;

public class ReputationLog : BaseEntity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public Guid? EventId { get; set; }
    public Event? Event { get; set; }

    public Guid? RegistrationId { get; set; }
    public Registration? Registration { get; set; }

    public int Delta { get; set; }
    public int ScoreAfter { get; set; }
    public ReputationReasonType ReasonType { get; set; }
    public string Note { get; set; } = string.Empty;
}
