namespace StudentEvent.Domain.Entities;

public class Feedback : BaseEntity
{
    public Guid RegistrationId { get; set; }
    public Registration Registration { get; set; } = null!;

    public int Rating { get; set; }
    public string? Comment { get; set; }
    public bool IsAnonymous { get; set; }

    /// <summary>
    /// JSON payload stored in PostgreSQL as jsonb for flexible survey responses.
    /// </summary>
    public string? SurveyAnswers { get; set; }
}
