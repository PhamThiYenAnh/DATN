namespace StudentEvent.Domain.Entities;

public class Certificate : BaseEntity
{
    public Guid RegistrationId { get; set; }
    public Registration Registration { get; set; } = null!;

    public string VerificationCode { get; set; } = string.Empty;
    public string PdfUrl { get; set; } = string.Empty;
    public DateTimeOffset IssuedAt { get; set; } = DateTimeOffset.UtcNow;
}
